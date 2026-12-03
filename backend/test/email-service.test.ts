import assert from "node:assert/strict";
import { test } from "node:test";
import type {
  CreateEmailOptions,
  CreateEmailRequestOptions,
} from "resend";

import {
  createPasswordResetUrl,
  TransactionalEmailService,
  type EmailRecipient,
  type ResendTransport,
} from "../src/email/service.js";

interface SentEmail {
  payload: CreateEmailOptions;
  requestOptions?: CreateEmailRequestOptions;
}

function createTransport(
  send: ResendTransport["emails"]["send"] = async () => ({
    data: { id: "email-id" },
    error: null,
    headers: null,
  }),
): { transport: ResendTransport; sent: SentEmail[] } {
  const sent: SentEmail[] = [];
  return {
    transport: {
      emails: {
        async send(payload, requestOptions) {
          sent.push({
            payload,
            ...(requestOptions ? { requestOptions } : {}),
          });
          return send(payload, requestOptions);
        },
      },
    },
    sent,
  };
}

const writer: EmailRecipient = {
  name: "Writer One",
  email: "writer@example.com",
  role: "writer",
  is_active: true,
};

test("email service only delivers to active Writer recipients", async () => {
  const { transport, sent } = createTransport();
  const service = new TransactionalEmailService(
    transport,
    "SBLOG <no-reply@example.com>",
    "https://sblog.example.com",
  );
  const recipients: EmailRecipient[] = [
    writer,
    { ...writer, role: "admin", email: "admin@example.com" },
    { ...writer, role: "reader", email: "reader@example.com" },
    { ...writer, is_active: false, email: "inactive@example.com" },
  ];

  for (const recipient of recipients) {
    assert.equal(
      await service.sendPasswordReset(recipient, createPasswordResetUrl("token")),
      recipient === writer,
    );
    assert.equal(
      await service.sendPublishedStory(recipient, 7, "Story", "publish:7"),
      recipient === writer,
    );
    assert.equal(
      await service.sendRejectedStory(recipient, "Story", "Reason", "reject:7:1"),
      recipient === writer,
    );
  }

  assert.equal(sent.length, 3);
  assert.deepEqual(sent.map((email) => email.payload.to), [
    writer.email,
    writer.email,
    writer.email,
  ]);
});

test("templates contain the mobile reset link, story URL, and escaped rejection feedback", async () => {
  const { transport, sent } = createTransport();
  const service = new TransactionalEmailService(
    transport,
    "SBLOG <no-reply@example.com>",
    "https://sblog.example.com",
  );

  assert.equal(
    await service.sendPasswordReset(writer, createPasswordResetUrl("a&b")),
    true,
  );
  assert.equal(
    await service.sendPublishedStory(writer, 42, "<A Story>", "story-published:42"),
    true,
  );
  assert.equal(
    await service.sendRejectedStory(
      writer,
      "A Story",
      "Use <strong>evidence</strong> & detail.",
      "story-rejected:42:time",
    ),
    true,
  );

  assert.match(sent[0]?.payload.text ?? "", /baseauthmobile:\/\/reset-password\?token=a%26b/);
  assert.match(sent[1]?.payload.text ?? "", /https:\/\/sblog\.example\.com\/blogs\/42/);
  assert.match(sent[2]?.payload.html ?? "", /Use &lt;strong&gt;evidence&lt;\/strong&gt; &amp; detail\./);
  assert.deepEqual(
    sent.slice(1).map((email) => email.requestOptions?.idempotencyKey),
    ["story-published:42", "story-rejected:42:time"],
  );
});

test("Resend delivery errors do not escape the service", async () => {
  const rejectedResponse = createTransport(async () => ({
    data: null,
    error: {
      name: "application_error",
      message: "provider unavailable",
      statusCode: 503,
    },
    headers: null,
  }));
  const failingService = new TransactionalEmailService(
    rejectedResponse.transport,
    "SBLOG <no-reply@example.com>",
    "https://sblog.example.com",
  );
  assert.equal(
    await failingService.sendPasswordReset(writer, createPasswordResetUrl("token")),
    false,
  );

  const throwingResponse = createTransport(async () => {
    throw new Error("network unavailable");
  });
  const throwingService = new TransactionalEmailService(
    throwingResponse.transport,
    "SBLOG <no-reply@example.com>",
    "https://sblog.example.com",
  );
  assert.equal(
    await throwingService.sendPublishedStory(writer, 7, "Story", "story-published:7"),
    false,
  );
});

test("published story links require a valid configured frontend URL", async () => {
  const { transport } = createTransport();
  const service = new TransactionalEmailService(
    transport,
    "SBLOG <no-reply@example.com>",
    "not-a-url",
  );
  assert.equal(
    await service.sendPublishedStory(writer, 7, "Story", "story-published:7"),
    false,
  );
});
