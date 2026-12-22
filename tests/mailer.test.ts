import { describe, expect, it, vi } from "vitest";
import { ConsoleMailer, ResendMailer, UnconfiguredMailer, selectMailer } from "@/lib/mailer";

const MAIL = {
  to: "person@example.com",
  subject: "Reset your password",
  text: "Use this link: https://app.example.com/reset-password?token=SECRET-TOKEN-123",
};

describe("selectMailer (issue #30)", () => {
  it("uses Resend when the key and sender are set", () => {
    expect(selectMailer({ RESEND_API_KEY: "re_key", MAIL_FROM: "To-do <a@example.com>" })).toBeInstanceOf(
      ResendMailer,
    );
  });

  it("never falls back to the console in production", () => {
    expect(selectMailer({ NODE_ENV: "production" })).toBeInstanceOf(UnconfiguredMailer);
    expect(selectMailer({ NODE_ENV: "production", RESEND_API_KEY: "re_key" })).toBeInstanceOf(UnconfiguredMailer);
  });

  it("uses the console mailer in development without a provider", () => {
    expect(selectMailer({ NODE_ENV: "development" })).toBeInstanceOf(ConsoleMailer);
  });
});

describe("UnconfiguredMailer", () => {
  it("fails the send in production", async () => {
    await expect(selectMailer({ NODE_ENV: "production" }).send(MAIL)).rejects.toThrow("Mail is not configured");
  });
});

describe("ConsoleMailer", () => {
  it("logs the recipient and subject, never the body or the reset token", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    try {
      await new ConsoleMailer().send(MAIL);
      const printed = info.mock.calls.map((c) => c.join(" ")).join("\n");
      expect(printed).toContain("person@example.com");
      expect(printed).not.toContain("SECRET-TOKEN-123");
      expect(printed).not.toContain("reset-password");
    } finally {
      info.mockRestore();
    }
  });
});

describe("ResendMailer", () => {
  it("posts the message to the provider with the key", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    await new ResendMailer("re_key", "To-do <a@example.com>", fetchMock as unknown as typeof fetch).send(MAIL);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer re_key");
    expect(JSON.parse(init.body as string)).toEqual({
      from: "To-do <a@example.com>",
      to: MAIL.to,
      subject: MAIL.subject,
      text: MAIL.text,
    });
  });

  it("throws on a rejected send without echoing the provider body", async () => {
    const fetchMock = vi.fn(async () => new Response("echoes SECRET-TOKEN-123", { status: 422 }));
    const err = await new ResendMailer("re_key", "a@example.com", fetchMock as unknown as typeof fetch)
      .send(MAIL)
      .catch((e: unknown) => e as Error);
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).toBe("Mail provider rejected the message with status 422.");
    expect((err as Error).message).not.toContain("SECRET-TOKEN-123");
  });
});
