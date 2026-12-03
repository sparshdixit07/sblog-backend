import type { Pool, PoolClient } from "pg";

import {
  isActiveWriterRecipient,
  transactionalEmailService,
  type EmailRecipient,
  type TransactionalEmailService,
} from "./service.js";

export type StoryEmailEventType = "story_published" | "story_rejected";

export interface EmailOutboxDatabase {
  query(
    text: string,
    values?: unknown[],
  ): Promise<{ rows: unknown[]; rowCount: number | null }>;
}

export interface StoryEmailOutboxCommand {
  text: string;
  values: [StoryEmailEventType, number, string];
}

export function buildStoryEmailOutboxCommand(input: {
  eventType: StoryEmailEventType;
  blogId: number;
}): StoryEmailOutboxCommand {
  const status = input.eventType === "story_published" ? "published" : "rejected";
  return {
    text: `INSERT INTO email_outbox (event_key, event_type, recipient_user_id, payload)
           SELECT CASE
                    WHEN $1 = 'story_published'
                      THEN 'story-published:' || b.id::text
                    ELSE 'story-rejected:' || b.id::text || ':' ||
                         to_char(b.reviewed_at, 'YYYYMMDDHH24MISSUS')
                  END,
                  $1, u.id,
                  jsonb_build_object('blogId', b.id, 'title', b.title, 'reason', b.review_note)
           FROM blogs b
           JOIN users u ON u.id = b.author_id
           WHERE b.id = $2 AND b.status = $3
             AND u.role = 'writer' AND u.is_active = TRUE
           ON CONFLICT (event_key) DO NOTHING`,
    values: [input.eventType, input.blogId, status],
  };
}

export async function enqueueStoryEmail(
  client: PoolClient,
  input: Parameters<typeof buildStoryEmailOutboxCommand>[0],
): Promise<void> {
  const command = buildStoryEmailOutboxCommand(input);
  await client.query(command.text, command.values);
}

interface OutboxRow {
  id: string;
  event_key: string;
  event_type: StoryEmailEventType;
  recipient_user_id: number;
  payload: unknown;
  attempt_count: number;
}

interface OutboxPayload {
  blogId: number;
  title: string;
  reason?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseOutboxRow(value: unknown): OutboxRow | null {
  if (
    !isRecord(value) ||
    (typeof value.id !== "string" && typeof value.id !== "number") ||
    typeof value.event_key !== "string" ||
    (value.event_type !== "story_published" && value.event_type !== "story_rejected") ||
    typeof value.recipient_user_id !== "number" ||
    typeof value.attempt_count !== "number"
  ) {
    return null;
  }
  return {
    id: String(value.id),
    event_key: value.event_key,
    event_type: value.event_type,
    recipient_user_id: value.recipient_user_id,
    payload: value.payload,
    attempt_count: value.attempt_count,
  };
}

function parseEmailRecipient(value: unknown): EmailRecipient | null {
  if (
    !isRecord(value) ||
    typeof value.name !== "string" ||
    typeof value.email !== "string" ||
    typeof value.role !== "string" ||
    typeof value.is_active !== "boolean"
  ) {
    return null;
  }
  return {
    name: value.name,
    email: value.email,
    role: value.role,
    is_active: value.is_active,
  };
}

function parseOutboxPayload(value: unknown, eventType: StoryEmailEventType): OutboxPayload | null {
  if (!isRecord(value)) {
    return null;
  }
  if (
    typeof value.blogId !== "number" ||
    !Number.isSafeInteger(value.blogId) ||
    typeof value.title !== "string"
  ) {
    return null;
  }
  if (eventType === "story_rejected" && typeof value.reason !== "string") {
    return null;
  }
  return {
    blogId: value.blogId,
    title: value.title,
    ...(typeof value.reason === "string" ? { reason: value.reason } : {}),
  };
}

async function updateOutboxStatus(
  pool: EmailOutboxDatabase,
  id: string,
  status: "sent" | "suppressed" | "failed",
  lastError: string | null = null,
): Promise<void> {
  await pool.query(
    `UPDATE email_outbox
     SET status = $2, locked_until = NULL, last_error = $3,
         sent_at = CASE WHEN $2 = 'sent' THEN CURRENT_TIMESTAMP ELSE sent_at END
     WHERE id = $1 AND status = 'processing'`,
    [id, status, lastError],
  );
}

async function scheduleRetry(pool: EmailOutboxDatabase, row: OutboxRow): Promise<void> {
  const exhausted = row.attempt_count >= 8;
  const retryDelayMs = Math.min(60 * 60 * 1000, 2_000 * 2 ** Math.min(row.attempt_count, 10));
  await pool.query(
    `UPDATE email_outbox
     SET status = $2, locked_until = NULL, last_error = 'delivery_failed',
         next_attempt_at = CURRENT_TIMESTAMP + ($3 * INTERVAL '1 millisecond')
     WHERE id = $1 AND status = 'processing'`,
    [row.id, exhausted ? "failed" : "pending", retryDelayMs],
  );
}

async function deliverOutboxRow(
  pool: EmailOutboxDatabase,
  emailService: TransactionalEmailService,
  row: OutboxRow,
): Promise<void> {
  const payload = parseOutboxPayload(row.payload, row.event_type);
  if (!payload) {
    console.error("Email outbox row has an invalid payload", { outboxId: row.id });
    await updateOutboxStatus(pool, row.id, "failed", "invalid_payload");
    return;
  }

  const result = await pool.query(
    `SELECT name, email, role, is_active FROM users
     WHERE id = $1 AND role = 'writer' AND is_active = TRUE`,
    [row.recipient_user_id],
  );
  const recipient = parseEmailRecipient(result.rows[0]);
  if (!isActiveWriterRecipient(recipient)) {
    await updateOutboxStatus(pool, row.id, "suppressed", "recipient_not_active_writer");
    return;
  }

  const sent =
    row.event_type === "story_published"
      ? await emailService.sendPublishedStory(
          recipient,
          payload.blogId,
          payload.title,
          row.event_key,
        )
      : await emailService.sendRejectedStory(
          recipient,
          payload.title,
          payload.reason ?? "",
          row.event_key,
        );
  if (sent) {
    await updateOutboxStatus(pool, row.id, "sent");
  } else {
    await scheduleRetry(pool, row);
  }
}

const claimBatchQuery = `WITH due AS (
  SELECT id FROM email_outbox
  WHERE (status = 'pending' AND next_attempt_at <= CURRENT_TIMESTAMP)
     OR (status = 'processing' AND locked_until <= CURRENT_TIMESTAMP)
  ORDER BY created_at
  LIMIT $1
  FOR UPDATE SKIP LOCKED
)
UPDATE email_outbox e
SET status = 'processing',
    attempt_count = e.attempt_count + 1,
    locked_until = CURRENT_TIMESTAMP + INTERVAL '2 minutes'
FROM due
WHERE e.id = due.id
RETURNING e.id, e.event_key, e.event_type, e.recipient_user_id, e.payload, e.attempt_count`;

export async function processEmailOutboxBatch(
  pool: EmailOutboxDatabase,
  emailService: TransactionalEmailService = transactionalEmailService,
  batchSize = 10,
): Promise<void> {
  const claimed = await pool.query(claimBatchQuery, [batchSize]);
  for (const value of claimed.rows) {
    const row = parseOutboxRow(value);
    if (!row) {
      console.error("Email outbox returned an invalid row");
      continue;
    }
    try {
      await deliverOutboxRow(pool, emailService, row);
    } catch (error) {
      console.error("Email outbox delivery failed", {
        outboxId: row.id,
        error: error instanceof Error ? error.name : "UnknownError",
      });
      await scheduleRetry(pool, row);
    }
  }
}

export function startEmailOutboxWorker(
  pool: Pool,
  emailService: TransactionalEmailService = transactionalEmailService,
): () => void {
  if (!emailService.isConfigured) {
    console.error("Resend is not configured; story emails remain queued");
    return () => undefined;
  }

  let processing = false;
  const poll = async () => {
    if (processing) return;
    processing = true;
    try {
      await processEmailOutboxBatch(pool, emailService);
    } catch (error) {
      console.error("Could not process the email outbox", {
        error: error instanceof Error ? error.name : "UnknownError",
      });
    } finally {
      processing = false;
    }
  };

  const timer = setInterval(() => void poll(), 5_000);
  timer.unref();
  void poll();
  return () => clearInterval(timer);
}
