import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { errors } from "@/lib/errors";
import { DUMMY_HASH, hashPassword, verifyPassword } from "@/lib/password";
import { hashToken, newToken } from "@/lib/session";
import { mailer } from "@/lib/mailer";
import { appUrl, googleOwnsMailbox, type GoogleProfile } from "@/lib/google";

const RESET_TTL_MS = 60 * 60 * 1000; // 1 hour

export interface AuthUser {
  id: string;
  email: string;
  name: string | null;
}

export async function signUp(input: { email: string; password: string; name?: string }): Promise<AuthUser> {
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) throw errors.conflict("An account with this email already exists. Try logging in instead.");

  try {
    const user = await prisma.user.create({
      data: {
        email: input.email,
        name: input.name || null,
        passwordHash: await hashPassword(input.password),
      },
      select: { id: true, email: true, name: true },
    });
    return user;
  } catch (err) {
    // Two signups with the same email at the same moment: the unique index wins.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw errors.conflict("An account with this email already exists. Try logging in instead.");
    }
    throw err;
  }
}

export async function login(input: { email: string; password: string }): Promise<AuthUser> {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  // Always run a bcrypt compare so response time does not reveal whether the email exists.
  const ok = await verifyPassword(input.password, user?.passwordHash ?? DUMMY_HASH);

  // Google-only accounts have no password hash. They get the same answer as a wrong password, so
  // the response does not reveal which emails belong to Google sign-in accounts.
  if (!user || !user.passwordHash || !ok) {
    throw errors.unauthorized("Email or password is incorrect.");
  }
  return { id: user.id, email: user.email, name: user.name };
}

/** Creates or links a user from a verified Google profile. */
export async function signInWithGoogle(profile: GoogleProfile): Promise<AuthUser> {
  const select = { id: true, email: true, name: true } as const;

  const byGoogle = await prisma.user.findUnique({ where: { googleId: profile.sub }, select: { id: true } });
  if (byGoogle) return storeGoogleProfile(byGoogle.id, profile, {});

  const byEmail = await prisma.user.findUnique({
    where: { email: profile.email },
    select: { id: true, passwordHash: true, googleId: true },
  });
  if (byEmail) {
    // Never attach Google to a password account: without email verification (see #30) the password
    // may belong to whoever created it, not to the Google account owner.
    if (byEmail.passwordHash || byEmail.googleId) {
      throw errors.conflict("An account with this email already exists. Sign in with your password instead.");
    }
    // Only link an existing account when Google has verified the address.
    if (!googleOwnsMailbox(profile)) {
      throw errors.conflict("Verify your Google email address, or log in with your password.");
    }
    return storeGoogleProfile(byEmail.id, profile, { googleId: profile.sub });
  }

  return prisma.user.create({
    data: {
      email: profile.email, name: profile.name, googleId: profile.sub, avatarUrl: profile.avatarUrl,
      ...(googleOwnsMailbox(profile) ? { emailVerifiedAt: new Date() } : {}),
    },
    select,
  });
}

/**
 * Keeps the Google photo current on every Google sign-in. The name is taken from Google only when
 * the account has no name yet, so a name the user typed in settings is never overwritten.
 */
async function storeGoogleProfile(
  userId: string,
  profile: GoogleProfile,
  extra: { googleId?: string },
): Promise<AuthUser> {
  const current = await prisma.user.findUnique({ where: { id: userId }, select: { name: true, email: true, emailVerifiedAt: true } });
  const verify = current && !current.emailVerifiedAt && current.email === profile.email && googleOwnsMailbox(profile)
    ? { emailVerifiedAt: new Date(), verificationHash: null, verificationExpiresAt: null }
    : {};
  const fillName = !current?.name?.trim() && profile.name ? { name: profile.name } : {};
  return prisma.user.update({
    where: { id: userId },
    data: { ...extra, ...verify, ...fillName, avatarUrl: profile.avatarUrl },
    select: { id: true, email: true, name: true },
  });
}

/**
 * Starts a password reset. Always resolves the same way, whether or not the email exists,
 * so the form cannot be used to discover accounts.
 */
export async function requestPasswordReset(email: string): Promise<void> {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, email: true } });
  if (!user) return;

  const token = newToken();
  await prisma.passwordResetToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + RESET_TTL_MS),
    },
  });
  const link = `${appUrl()}/reset-password?token=${encodeURIComponent(token)}`;
  await mailer.send({
    to: user.email,
    subject: "Reset your password",
    text: `Use this link to choose a new password. It expires in 1 hour.\n\n${link}\n\nIf you did not ask for this, you can ignore this email.`,
  });
}

export async function resetPassword(token: string, password: string): Promise<void> {
  const record = await prisma.passwordResetToken.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!record || record.usedAt || record.expiresAt.getTime() < Date.now()) {
    throw errors.badRequest("This reset link is invalid or has expired. Request a new one.");
  }
  const passwordHash = await hashPassword(password);
  const invalid = () => errors.badRequest("This reset link is invalid or has expired. Request a new one.");
  await prisma.$transaction(async (tx) => {
    // Claim the token first. Only the request that moves usedAt from null wins, so two
    // concurrent submissions of the same link cannot both reset the password.
    const claimed = await tx.passwordResetToken.updateMany({
      where: { id: record.id, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    });
    if (claimed.count !== 1) throw invalid();

    await tx.user.update({ where: { id: record.userId }, data: { passwordHash } });
    // Sign out every other device after a password change.
    await tx.session.deleteMany({ where: { userId: record.userId } });
  });
}
