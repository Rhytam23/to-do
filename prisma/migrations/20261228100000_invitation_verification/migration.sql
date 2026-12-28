ALTER TABLE "User" ADD COLUMN "emailVerifiedAt" TIMESTAMP(3),
  ADD COLUMN "verificationHash" TEXT,
  ADD COLUMN "verificationExpiresAt" TIMESTAMP(3);
