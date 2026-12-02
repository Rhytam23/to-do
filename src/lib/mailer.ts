export interface OutgoingMail {
  to: string;
  subject: string;
  text: string;
}

/** Swap this for a real provider (Resend, Postmark, SES, Supabase Auth mail...) without touching callers. */
export interface Mailer {
  send(mail: OutgoingMail): Promise<void>;
}

/** Development mailer: prints the message to the server console. */
class ConsoleMailer implements Mailer {
  async send(mail: OutgoingMail): Promise<void> {
    console.info(`\n[mailer] to=${mail.to}\n[mailer] subject=${mail.subject}\n${mail.text}\n`);
  }
}

export const mailer: Mailer = new ConsoleMailer();
