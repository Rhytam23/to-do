import { describe, expect, it } from "vitest";
import { canChangeProgress, canEditTaskDetails, canRemoveMember, isLead, toTeamRole } from "@/features/teams/roles";
import { canAnswerInvitation, findInvitationConflict, normalizeEmail, emailsMatch } from "@/features/teams/invitations";
import { phaseStatusLabel, sameIdSet } from "@/features/teams/phases";
import { latestVersion } from "@/features/teams/version";
import { formatDay, fromDateInputValue, toDateInputValue } from "@/features/teams/dates";
import { teamCreateSchema, teamTaskUpdateSchema, inviteSchema, phaseReorderSchema } from "@/features/teams/schemas";

describe("team roles", () => {
  it("only the lead role is a Lead; anything else is a Member", () => {
    expect(isLead("lead")).toBe(true);
    expect(isLead("member")).toBe(false);
    expect(toTeamRole("lead")).toBe("lead");
    expect(toTeamRole("member")).toBe("member");
    expect(toTeamRole("unexpected")).toBe("member");
  });

  it("only a Lead may edit task details or reassign", () => {
    expect(canEditTaskDetails("lead")).toBe(true);
    expect(canEditTaskDetails("member")).toBe(false);
  });
});

describe("progress permission", () => {
  it("the assignee may change progress", () => {
    expect(canChangeProgress("user-a", "user-a")).toBe(true);
  });

  it("someone else, including a Lead, may not change progress", () => {
    expect(canChangeProgress("lead-1", "user-a")).toBe(false);
  });

  it("an unassigned task cannot be progressed by anyone", () => {
    expect(canChangeProgress("user-a", null)).toBe(false);
  });
});

describe("removing members", () => {
  it("a Lead can remove a Member", () => {
    expect(canRemoveMember("lead", "member", 1)).toEqual({ allowed: true });
  });

  it("a Member cannot remove anyone", () => {
    expect(canRemoveMember("member", "member", 1)).toEqual({ allowed: false, reason: "not_lead" });
  });

  it("the last Lead cannot be removed", () => {
    expect(canRemoveMember("lead", "lead", 1)).toEqual({ allowed: false, reason: "last_lead" });
  });

  it("a Lead can be removed while another Lead remains", () => {
    expect(canRemoveMember("lead", "lead", 2)).toEqual({ allowed: true });
  });
});

describe("invitation normalisation and duplicates", () => {
  it("trims and lower-cases the email", () => {
    expect(normalizeEmail("  Ada@Example.COM ")).toBe("ada@example.com");
  });

  it("matches emails regardless of case", () => {
    expect(emailsMatch("ada@example.com", "ADA@example.com")).toBe(true);
    expect(emailsMatch("ada@example.com", "grace@example.com")).toBe(false);
  });

  it("an existing member is a conflict", () => {
    expect(findInvitationConflict({ isMember: true, hasPending: false })?.code).toBe("ALREADY_MEMBER");
  });

  it("a pending invitation for the same email is a conflict", () => {
    expect(findInvitationConflict({ isMember: false, hasPending: true })?.code).toBe("ALREADY_PENDING");
  });

  it("a new email with no membership or pending invite may be sent", () => {
    expect(findInvitationConflict({ isMember: false, hasPending: false })).toBeNull();
  });
});

describe("answering invitations", () => {
  it("the invited email may answer a pending invitation", () => {
    expect(canAnswerInvitation({ email: "ada@example.com", status: "pending" }, "Ada@Example.com")).toEqual({
      allowed: true,
    });
  });

  it("another account cannot answer", () => {
    expect(canAnswerInvitation({ email: "ada@example.com", status: "pending" }, "grace@example.com")).toEqual({
      allowed: false,
      reason: "wrong_email",
    });
  });

  it("an answered invitation cannot be answered again", () => {
    for (const status of ["accepted", "rejected"]) {
      expect(canAnswerInvitation({ email: "ada@example.com", status }, "ada@example.com")).toEqual({
        allowed: false,
        reason: "not_pending",
      });
    }
  });
});

describe("roadmap", () => {
  it("labels each status", () => {
    expect(phaseStatusLabel("completed")).toBe("Completed");
    expect(phaseStatusLabel("active")).toBe("In progress");
    expect(phaseStatusLabel("upcoming")).toBe("Upcoming");
    expect(phaseStatusLabel("unknown")).toBe("Upcoming");
  });

  it("reorder ids must be exactly the existing phases", () => {
    expect(sameIdSet(["b", "a"], ["a", "b"])).toBe(true);
    expect(sameIdSet(["a"], ["a", "b"])).toBe(false); // missing one
    expect(sameIdSet(["a", "a"], ["a", "b"])).toBe(false); // duplicate
    expect(sameIdSet(["a", "c"], ["a", "b"])).toBe(false); // unknown id
  });
});

describe("snapshot version", () => {
  it("is the latest date, as ISO text", () => {
    const fallback = new Date("2026-01-01T00:00:00Z");
    const dates = [new Date("2026-03-01T10:00:00Z"), new Date("2026-02-01T10:00:00Z")];
    expect(latestVersion(dates, fallback)).toBe("2026-03-01T10:00:00.000Z");
  });

  it("falls back to the team creation time when there is nothing newer", () => {
    const fallback = new Date("2026-01-01T00:00:00Z");
    expect(latestVersion([], fallback)).toBe("2026-01-01T00:00:00.000Z");
  });
});

describe("date helpers", () => {
  it("round-trips a date-input value through local midnight", () => {
    const iso = fromDateInputValue("2027-01-12");
    expect(iso).not.toBeNull();
    expect(toDateInputValue(iso)).toBe("2027-01-12");
  });

  it("empty or malformed input gives null", () => {
    expect(fromDateInputValue("")).toBeNull();
    expect(fromDateInputValue("12/01/2027")).toBeNull();
    expect(toDateInputValue(null)).toBe("");
  });

  it("formats a missing date as empty text", () => {
    expect(formatDay(null)).toBe("");
  });
});

describe("request schemas", () => {
  it("team names must be 1 to 80 characters after trimming", () => {
    expect(teamCreateSchema.safeParse({ name: "   " }).success).toBe(false);
    expect(teamCreateSchema.safeParse({ name: "x".repeat(81) }).success).toBe(false);
    expect(teamCreateSchema.parse({ name: "  Launch  " }).name).toBe("Launch");
  });

  it("invitations normalise the email", () => {
    expect(inviteSchema.parse({ email: " Ada@Example.com " }).email).toBe("ada@example.com");
    expect(inviteSchema.safeParse({ email: "not-an-email" }).success).toBe(false);
  });

  it("progress must be a whole number from 0 to 100", () => {
    expect(teamTaskUpdateSchema.safeParse({ progress: 50 }).success).toBe(true);
    expect(teamTaskUpdateSchema.safeParse({ progress: 101 }).success).toBe(false);
    expect(teamTaskUpdateSchema.safeParse({ progress: 12.5 }).success).toBe(false);
  });

  it("an empty team task update is rejected", () => {
    expect(teamTaskUpdateSchema.safeParse({}).success).toBe(false);
  });

  it("drops fields that are not team task fields (personal-only data cannot leak in)", () => {
    const parsed = teamTaskUpdateSchema.parse({ title: "Ship", projectId: "p1", tags: ["x"], recurrence: "daily" });
    expect(parsed).toEqual({ title: "Ship" });
  });

  it("reorder requires at least one id", () => {
    expect(phaseReorderSchema.safeParse({ ids: [] }).success).toBe(false);
    expect(phaseReorderSchema.safeParse({ ids: ["a", "b"] }).success).toBe(true);
  });
});
