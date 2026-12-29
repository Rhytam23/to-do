import { z } from "zod";

export const joinToken = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const joinInput = z.object({ token: joinToken, action: z.enum(["preview", "request"]) });
const id = z.string().min(1).max(128);
export const linkAction = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create") }),
  z.object({ action: z.literal("revoke"), linkId: id }),
  z.object({ action: z.enum(["approve", "decline"]), requestId: id }),
]);

export type LinkAction = z.infer<typeof linkAction>;
export type JoinInput = z.infer<typeof joinInput>;
export interface JoinPreview {
  teamName: string;
  status: "available" | "pending" | "declined" | "member";
  teamId?: string;
}
export interface LeadLink {
  id: string;
  expiresAt: string;
  requests: { id: string; name: string | null; email: string; verified: boolean }[];
}
