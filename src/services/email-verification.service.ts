import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { errors } from "@/lib/errors";
import { ResendMailer, selectMailer } from "@/lib/mailer";
import type { CurrentUser } from "@/lib/session";
import { enforceRateLimit } from "./rate-limit.service";

const digest = (code: string) => createHash("sha256").update(code).digest("hex");

export async function verifiedEmail(user: CurrentUser) {
  const account = await prisma.user.findFirst({
    where: { id: user.id, email: user.email },
    select: { emailVerifiedAt: true },
  });
  return Boolean(account?.emailVerifiedAt);
}

export async function verifyEmail(user: CurrentUser, code?: string) {
  const where = { id: user.id, email: user.email, emailVerifiedAt: null };
  if (await verifiedEmail(user)) return;
  await enforceRateLimit([{
    key: (code ? "confirm:" : "send:") + user.id, windowMs: 15 * 60_000, limit: code ? 10 : 3,
  }]);
  if (code) {
    const saved = await prisma.user.updateMany({
      where: { ...where, verificationHash: digest(code), verificationExpiresAt: { gt: new Date() } },
      data: { emailVerifiedAt: new Date(), verificationHash: null, verificationExpiresAt: null },
    });
    if (!saved.count) throw errors.badRequest("Invalid or expired code. Check your latest email.");
    return;
  }
  const provider = selectMailer(process.env);
  if (!(provider instanceof ResendMailer)) throw errors.badRequest("Email delivery needs to be configured by the administrator.");
  const token = randomBytes(8).toString("hex");
  const saved = await prisma.user.updateMany({
    where, data: { verificationHash: digest(token), verificationExpiresAt: new Date(Date.now() + 900_000) },
  });
  if (saved.count) await provider.send({
    to: user.email, subject: "Verify your email for team invitations",
    text: "Enter this code in the To-Do invitation panel within 15 minutes. Keep it private.\n\n" + token,
  });
}
