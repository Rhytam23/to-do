export interface OutgoingMail {
  to: string;
  subject: string;
  text: string;
  idempotencyKey?: string;
}

/** Sends mail to a recipient. Implementations must never log the message body. */
export interface Mailer {
  send(mail: OutgoingMail): Promise<void>;
}

type Env = Record<string, string | undefined>;

/** Sends through Resend's HTTP API. No SDK, so no new dependency. */
export class ResendMailer implements Mailer {
  constructor(
    private readonly apiKey: string,
    private readonly from: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async send(mail: OutgoingMail): Promise<void> {
    const res = await this.fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
        ...(mail.idempotencyKey ? { "Idempotency-Key": mail.idempotencyKey } : {}),
      },
      body: JSON.stringify({ from: this.from, to: mail.to, subject: mail.subject, text: mail.text }),
    });
    // The response body is not read or logged: it can echo the message.
    if (!res.ok) throw new Error(`Mail provider rejected the message with status ${res.status}.`);
  }
}

/**
 * Development fallback when no provider is configured. It logs the recipient and subject only.
 * The body is never printed, because it can hold a password-reset link.
 */
export class ConsoleMailer implements Mailer {
  async send(mail: OutgoingMail): Promise<void> {
    console.info(
      `[mailer] no mail provider configured; not delivered. to=${mail.to} subject=${JSON.stringify(mail.subject)}`,
    );
  }
}

/** Refuses to send. Used in production when no provider is configured (fail closed). */
export class UnconfiguredMailer implements Mailer {
  async send(): Promise<void> {
    throw new Error("Mail is not configured. Set RESEND_API_KEY and MAIL_FROM.");
  }
}

/**
 * Picks the mailer from environment variables. Pure, so it is unit-tested.
 * Production never falls back to the console.
 */
export function selectMailer(env: Env, fetchImpl?: typeof fetch): Mailer {
  const apiKey = env.RESEND_API_KEY?.trim();
  const from = env.MAIL_FROM?.trim();
  if (apiKey && from) return new ResendMailer(apiKey, from, fetchImpl);
  if (env.NODE_ENV === "production") return new UnconfiguredMailer();
  return new ConsoleMailer();
}

/** Resolves the mailer at send time, so a missing configuration fails the send, not the import. */
export const mailer: Mailer = {
  send(mail: OutgoingMail): Promise<void> {
    return selectMailer(process.env).send(mail);
  },
};
