import { expect, it } from "vitest";
import { clientTimeQuery, parseClientTime } from "@/features/tasks/client-time";

it("places Sunday in the week that began six days before", () => {
  const query = clientTimeQuery(new Date(2026, 11, 27, 15));
  expect(parseClientTime(new URLSearchParams(query)).weekStart).toEqual(new Date(2026, 11, 21));
});
