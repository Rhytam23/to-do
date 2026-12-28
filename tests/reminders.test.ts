import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  task: {
    findMany: vi.fn(),
    updateManyAndReturn: vi.fn(),
    updateMany: vi.fn(),
  },
}));

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

import { isCronRequestAuthorized } from "@/features/reminders/cron-auth";
import {
  selectDeliveryChannel,
  type DueReminder,
  type ReminderChannelFactory,
  type ReminderDeliveryChannel,
} from "@/features/reminders/delivery";
import { deliverDueReminders } from "@/services/reminder.service";

const NOW = new Date("2026-06-01T12:00:00.000Z");

function dbRow(id: string) {
  return {
    id,
    userId: "user-1",
    title: `Task ${id}`,
    dueAt: null,
    reminderAt: new Date("2026-06-01T11:00:00.000Z"),
  };
}

describe("isCronRequestAuthorized", () => {
  it("accepts the exact bearer secret", () => {
    expect(isCronRequestAuthorized("Bearer s3cret-value", "s3cret-value")).toBe(true);
  });

  it("rejects a wrong secret, a different length, and a missing header", () => {
    expect(isCronRequestAuthorized("Bearer wrong-value", "s3cret-value")).toBe(false);
    expect(isCronRequestAuthorized("Bearer s3cret", "s3cret-value")).toBe(false);
    expect(isCronRequestAuthorized(null, "s3cret-value")).toBe(false);
  });

  it("requires the Bearer scheme", () => {
    expect(isCronRequestAuthorized("s3cret-value", "s3cret-value")).toBe(false);
    expect(isCronRequestAuthorized("Basic s3cret-value", "s3cret-value")).toBe(false);
  });

  it("never authorizes when the secret is unset or empty", () => {
    expect(isCronRequestAuthorized("Bearer ", undefined)).toBe(false);
    expect(isCronRequestAuthorized("Bearer ", "")).toBe(false);
    expect(isCronRequestAuthorized("Bearer undefined", undefined)).toBe(false);
  });
});

describe("selectDeliveryChannel", () => {
  const channel: ReminderDeliveryChannel = { name: "test", deliver: async () => true };

  it("returns null when REMINDER_CHANNEL is unset or blank", () => {
    expect(selectDeliveryChannel({})).toBeNull();
    expect(selectDeliveryChannel({ REMINDER_CHANNEL: "   " })).toBeNull();
  });

  it("returns null for an unknown channel name", () => {
    expect(selectDeliveryChannel({ REMINDER_CHANNEL: "push" }, new Map())).toBeNull();
  });

  it("returns null when the provider factory refuses (missing its own settings)", () => {
    const factories = new Map<string, ReminderChannelFactory>([["push", () => null]]);
    expect(selectDeliveryChannel({ REMINDER_CHANNEL: "push" }, factories)).toBeNull();
  });

  it("returns the registered channel for a known name", () => {
    const factories = new Map<string, ReminderChannelFactory>([["test", () => channel]]);
    expect(selectDeliveryChannel({ REMINDER_CHANNEL: " test " }, factories)).toBe(channel);
  });
});

describe("deliverDueReminders", () => {
  beforeEach(() => {
    prismaMock.task.findMany.mockReset();
    prismaMock.task.updateManyAndReturn.mockImplementation(() => prismaMock.task.findMany());
    prismaMock.task.updateMany.mockReset();
    prismaMock.task.updateMany.mockResolvedValue({ count: 1 });
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  function channelWith(deliver: (r: DueReminder) => Promise<boolean>): ReminderDeliveryChannel {
    return { name: "fake", deliver };
  }

  it("reads due reminders without claiming them up front", async () => {
    prismaMock.task.findMany.mockResolvedValue([]);
    await deliverDueReminders(channelWith(async () => true), NOW);
    const args = prismaMock.task.findMany.mock.calls[0][0];
    expect(args.where).toMatchObject({
      deletedAt: null,
      archivedAt: null,
      completedAt: null,
      teamId: null,
      reminderSentAt: null,
      reminderAt: { lte: NOW },
    });
    expect(prismaMock.task.updateMany).not.toHaveBeenCalled();
  });

  it("marks a reminder sent only after the channel reports success", async () => {
    prismaMock.task.findMany.mockResolvedValue([dbRow("t1"), dbRow("t2")]);
    const report = await deliverDueReminders(
      channelWith(async (r) => r.taskId === "t1"),
      NOW,
    );

    expect(report).toEqual({ channel: "fake", due: 2, delivered: 1, failed: 1 });
    expect(prismaMock.task.updateMany).toHaveBeenCalledTimes(1);
    expect(prismaMock.task.updateMany).toHaveBeenCalledWith({
      where: expect.objectContaining({ id: { in: ["t1"] }, reminderSentAt: null, reminderLease: expect.any(String) }),
      data: { reminderSentAt: NOW, reminderLease: null, reminderLeaseUntil: null },
    });
  });

  it("leaves a reminder unsent when the channel rejects it or throws", async () => {
    prismaMock.task.findMany.mockResolvedValue([dbRow("t1"), dbRow("t2")]);
    const report = await deliverDueReminders(
      channelWith(async (r) => {
        if (r.taskId === "t1") throw new Error("provider down");
        return false;
      }),
      NOW,
    );

    expect(report).toEqual({ channel: "fake", due: 2, delivered: 0, failed: 2 });
    expect(prismaMock.task.updateMany).not.toHaveBeenCalled();
  });

  it("treats a non-true result as not delivered", async () => {
    prismaMock.task.findMany.mockResolvedValue([dbRow("t1")]);
    const report = await deliverDueReminders(
      channelWith(async () => "yes" as unknown as boolean),
      NOW,
    );
    expect(report.delivered).toBe(0);
    expect(prismaMock.task.updateMany).not.toHaveBeenCalled();
  });
});
