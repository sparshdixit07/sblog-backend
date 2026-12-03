import "dotenv/config";
import {
  Resend,
  type CreateEmailOptions,
  type CreateEmailRequestOptions,
  type CreateEmailResponse,
} from "resend";

import {
  passwordResetTemplate,
  storyPublishedTemplate,
  storyRejectedTemplate,
  type EmailTemplate,
} from "./templates.js";

export interface EmailRecipient {
  name: string;
  email: string;
  role: string;
  is_active: boolean;
}

export interface ResendTransport {
  emails: {
    send(
      payload: CreateEmailOptions,
      requestOptions?: CreateEmailRequestOptions,
    ): Promise<CreateEmailResponse>;
  };
}

export function isActiveWriterRecipient(
  recipient: EmailRecipient | null | undefined,
): recipient is EmailRecipient {
  return Boolean(
    recipient &&
      recipient.role === "writer" &&
      recipient.is_active &&
      recipient.email.length <= 255 &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient.email),
  );
}

export function createPasswordResetUrl(token: string): string {
  return `baseauthmobile://reset-password?token=${encodeURIComponent(token)}`;
}

export class TransactionalEmailService {
  constructor(
    private readonly resend: ResendTransport | null,
    private readonly fromEmail: string | null,
    private readonly frontendUrl: string,
  ) {}

  get isConfigured(): boolean {
    return Boolean(this.resend && this.fromEmail);
  }

  sendPasswordReset(
    recipient: EmailRecipient,
    resetUrl: string,
  ): Promise<boolean> {
    return this.deliver(
      recipient,
      passwordResetTemplate(recipient.name, resetUrl),
      "password_reset",
    );
  }

  sendPublishedStory(
    recipient: EmailRecipient,
    blogId: number,
    title: string,
    idempotencyKey: string,
  ): Promise<boolean> {
    try {
      const storyUrl = new URL(`/blogs/${blogId}`, this.frontendUrl).toString();
      return this.deliver(
        recipient,
        storyPublishedTemplate(recipient.name, title, storyUrl),
        "story_published",
        idempotencyKey,
      );
    } catch {
      console.error("Could not build the published-story email link");
      return Promise.resolve(false);
    }
  }

  sendRejectedStory(
    recipient: EmailRecipient,
    title: string,
    reason: string,
    idempotencyKey: string,
  ): Promise<boolean> {
    return this.deliver(
      recipient,
      storyRejectedTemplate(recipient.name, title, reason),
      "story_rejected",
      idempotencyKey,
    );
  }

  private async deliver(
    recipient: EmailRecipient,
    template: EmailTemplate,
    emailType: string,
    idempotencyKey?: string,
  ): Promise<boolean> {
    if (!isActiveWriterRecipient(recipient)) {
      console.error("Skipped transactional email to a non-active Writer", { emailType });
      return false;
    }
    if (!this.resend || !this.fromEmail) {
      console.error("Resend email delivery is not configured", { emailType });
      return false;
    }

    const payload: CreateEmailOptions = {
      from: this.fromEmail,
      to: recipient.email,
      subject: template.subject,
      html: template.html,
      text: template.text,
    };

    try {
      let result: CreateEmailResponse;
      if (idempotencyKey) {
        const requestOptions: CreateEmailRequestOptions = { idempotencyKey };
        result = await this.resend.emails.send(payload, requestOptions);
      } else {
        result = await this.resend.emails.send(payload);
      }
      if (result.error) {
        console.error("Resend rejected a transactional email", {
          emailType,
          error: result.error.name,
        });
        return false;
      }
      return true;
    } catch (error) {
      console.error("Resend transactional email request failed", {
        emailType,
        error: error instanceof Error ? error.name : "UnknownError",
      });
      return false;
    }
  }
}

const resendApiKey = process.env.RESEND_API_KEY?.trim();
const resendFromEmail = process.env.RESEND_FROM_EMAIL?.trim();

export const transactionalEmailService = new TransactionalEmailService(
  resendApiKey ? new Resend(resendApiKey) : null,
  resendFromEmail || null,
  process.env.FRONTEND_URL ?? "http://localhost:3000",
);
