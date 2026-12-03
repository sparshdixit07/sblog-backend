import assert from "node:assert/strict";
import { test } from "node:test";
import type {
  CreateEmailOptions,
  CreateEmailRequestOptions,
} from "resend";

import {
  buildStoryEmailOutboxCommand,
  processEmailOutboxBatch,
  type EmailOutboxDatabase,
} from "../src/email/outbox.js";
import {
  TransactionalEmailService,
  type EmailRecipient,
  type ResendTransport,
} from "../src/email/service.js";

interface TestOutboxRow {
  id: string;
  event_key: string;
  event_type: "story_published" | "story_rejected";
  recipient_user_id: number;
  payload: unknown;
  attempt_count: number;
}

interface DatabaseUpdate {
  text: string;
  values: unknown[];
}

class FakeOutboxDatabase implements EmailOutboxDatabase {
  readonly updates: DatabaseUpdate[] = [];

  constructor(
    private readonly rows: TestOutboxRow[],
    private readonly recipients: Map<number, EmailRecipient>,
  ) {}

  async query(text: string, values: unknown[] = []): Promise<{
    rows: unknown[];
    rowCount: number | null;
  }> {
    if (text.includes("WITH due AS")) {
      return { rows: this.rows, rowCount: this.rows.length };
    }
    if (text.includes("SELECT name, email, role, is_active FROM users")) {
      const recipient = this.recipients.get(Number(values[0]));
      return {
        rows: recipient?.role === "writer" && recipient.is_active ? [recipient] : [],
        rowCount: recipient?.role === "writer" && recipient.is_active ? 1 : 0,
      };
    }
    this.updates.push({ text, values });
    return { rows: [], rowCount: 1 };
  }
}

function createRecordingTransport(
  send: ResendTransport["emails"]["send"] = async () => ({
    data: { id: "email-id" },
    error: null,
    headers: null,
  }),
): {
  transport: ResendTransport;
  sent: Array<{ payload: CreateEmailOptions; options?: CreateEmailRequestOptions }>;
} {
  const sent: Array<{ payload: CreateEmailOptions; options?: CreateEmailRequestOptions }> = [];
  return {
    transport: {
      emails: {
        async send(payload, options) {
          sent.push({ payload, ...(options ? { options } : {}) });
          return send(payload, options);
        },
      },
    },
    sent,
  };
}

test("publishing an owned story builds one Writer-only, idempotent email event", () => {
  const first = buildStoryEmailOutboxCommand({
    eventType: "story_published",
    blogId: 25,
  });
  const retried = buildStoryEmailOutboxCommand({
    eventType: "story_published",
    blogId: 25,
  });

  assert.equal(first.values[0], "story_published");
  assert.deepEqual(retried.values, first.values);
  assert.equal(first.values[1], 25);
  assert.equal(first.values[2], "published");
  assert.match(first.text, /'story-published:' \|\| b\.id::text/);
  assert.match(first.text, /u\.role = 'writer' AND u\.is_active = TRUE/);
  assert.match(first.text, /JOIN users u ON u\.id = b\.author_id/);
  assert.match(first.text, /ON CONFLICT \(event_key\) DO NOTHING/);
});

test("rejection emails use the persisted review note and distinguish review cycles", () => {
  const first = buildStoryEmailOutboxCommand({
    eventType: "story_rejected",
    blogId: 25,
  });
  const second = buildStoryEmailOutboxCommand({
    eventType: "story_rejected",
    blogId: 25,
  });

  assert.equal(first.values[0], "story_rejected");
  assert.deepEqual(second.values, first.values);
  assert.match(first.text, /'story-rejected:' \|\| b\.id::text/);
  assert.match(first.text, /to_char\(b\.reviewed_at, 'YYYYMMDDHH24MISSUS'\)/);
  assert.match(first.text, /'reason', b\.review_note/);
  assert.match(first.text, /b\.status = \$3/);
  assert.equal(first.values[2], "rejected");
});

test("outbox delivers published and rejected story messages to their database Writer owner", async () => {
  const writer: EmailRecipient = {
    name: "Writer One",
    email: "writer@example.com",
    role: "writer",
    is_active: true,
  };
  const database = new FakeOutboxDatabase(
    [
      {
        id: "1",
        event_key: "story-published:25",
        event_type: "story_published",
        recipient_user_id: 7,
        payload: { blogId: 25, title: "Published story", reason: null },
        attempt_count: 1,
      },
      {
        id: "2",
        event_key: "story-rejected:26:2026-12-02T10:00:00.000Z",
        event_type: "story_rejected",
        recipient_user_id: 7,
        payload: { blogId: 26, title: "Revised story", reason: "Add supporting detail." },
        attempt_count: 1,
      },
    ],
    new Map([[7, writer]]),
  );
  const { transport, sent } = createRecordingTransport();
  const service = new TransactionalEmailService(
    transport,
    "SBLOG <no-reply@example.com>",
    "https://sblog.example.com",
  );

  await processEmailOutboxBatch(database, service);

  assert.equal(sent.length, 2);
  assert.match(sent[0]?.payload.text ?? "", /Published story/);
  assert.match(sent[0]?.payload.text ?? "", /\/blogs\/25/);
  assert.match(sent[1]?.payload.text ?? "", /Add supporting detail\./);
  assert.ok(database.updates.every((update) => update.values[1] === "sent"));
});

test("outbox suppresses Admin and Reader recipients even if a row is queued", async () => {
  const database = new FakeOutboxDatabase(
    [
      {
        id: "1",
        event_key: "story-published:25",
        event_type: "story_published",
        recipient_user_id: 8,
        payload: { blogId: 25, title: "Story" },
        attempt_count: 1,
      },
      {
        id: "2",
        event_key: "story-rejected:26:2026-12-02T10:00:00.000Z",
        event_type: "story_rejected",
        recipient_user_id: 9,
        payload: { blogId: 26, title: "Story", reason: "Reason" },
        attempt_count: 1,
      },
    ],
    new Map([
      [8, { name: "Admin", email: "admin@example.com", role: "admin", is_active: true }],
      [9, { name: "Reader", email: "reader@example.com", role: "reader", is_active: true }],
    ]),
  );
  const { transport, sent } = createRecordingTransport();
  const service = new TransactionalEmailService(
    transport,
    "SBLOG <no-reply@example.com>",
    "https://sblog.example.com",
  );

  await processEmailOutboxBatch(database, service);

  assert.equal(sent.length, 0);
  assert.deepEqual(database.updates.map((update) => update.values[1]), [
    "suppressed",
    "suppressed",
  ]);
});

test("outbox retries Resend failures without throwing to story workflows", async () => {
  const writer: EmailRecipient = {
    name: "Writer One",
    email: "writer@example.com",
    role: "writer",
    is_active: true,
  };
  const database = new FakeOutboxDatabase(
    [
      {
        id: "1",
        event_key: "story-published:25",
        event_type: "story_published",
        recipient_user_id: 7,
        payload: { blogId: 25, title: "Story" },
        attempt_count: 1,
      },
    ],
    new Map([[7, writer]]),
  );
  const { transport } = createRecordingTransport(async () => ({
    data: null,
    error: {
      name: "application_error",
      message: "provider unavailable",
      statusCode: 503,
    },
    headers: null,
  }));
  const service = new TransactionalEmailService(
    transport,
    "SBLOG <no-reply@example.com>",
    "https://sblog.example.com",
  );

  await assert.doesNotReject(() => processEmailOutboxBatch(database, service));
  assert.equal(database.updates[0]?.values[1], "pending");
  assert.equal(database.updates[0]?.values[2], 4_000);
});
