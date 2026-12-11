import { beforeEach, describe, expect, it, vi } from "vitest";

// Service-level check (issue #75): createEvent must reject an end that is not after the start,
// as updateEvent already does, even if the request schema were bypassed.
const prismaMock = vi.hoisted(() => ({
  calendarEvent: { create: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
  task: { findFirst: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

import { createEvent, putTaskOnCalendar } from "@/services/calendar.service";

const START = "2026-12-12T10:00:00.000Z";

describe("calendar event span (issue #75)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.calendarEvent.create.mockResolvedValue({
      id: "e1",
      title: "Standup",
      startsAt: new Date(START),
      endsAt: null,
      allDay: false,
      taskId: null,
      createdAt: new Date(START),
      updatedAt: new Date(START),
    });
    prismaMock.task.findFirst.mockResolvedValue({ id: "t1", title: "Task" });
  });

  it("rejects createEvent when the end is before the start", async () => {
    await expect(
      createEvent("u1", { title: "Standup", startsAt: START, endsAt: "2026-12-12T09:00:00.000Z", allDay: false }),
    ).rejects.toMatchObject({ status: 422, fields: { endsAt: "End must be after the start." } });
    expect(prismaMock.calendarEvent.create).not.toHaveBeenCalled();
  });

  it("rejects createEvent when the end equals the start", async () => {
    await expect(
      createEvent("u1", { title: "Standup", startsAt: START, endsAt: START, allDay: false }),
    ).rejects.toMatchObject({ status: 422 });
    expect(prismaMock.calendarEvent.create).not.toHaveBeenCalled();
  });

  it("accepts createEvent when the end is after the start", async () => {
    await createEvent("u1", { title: "Standup", startsAt: START, endsAt: "2026-12-12T11:00:00.000Z", allDay: false });
    expect(prismaMock.calendarEvent.create).toHaveBeenCalledTimes(1);
  });

  it("rejects putTaskOnCalendar when the end is before the start", async () => {
    await expect(
      putTaskOnCalendar("u1", "t1", { startsAt: START, endsAt: "2026-12-12T09:00:00.000Z" }),
    ).rejects.toMatchObject({ status: 422 });
    expect(prismaMock.calendarEvent.create).not.toHaveBeenCalled();
  });
});
