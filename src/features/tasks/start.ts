/*
 * Start date rule (issue #56). Pure: no database or React, so it can be unit-tested.
 *
 * An empty start date means "the moment the task was entered". On create that is now;
 * on update, clearing the field resets it to the entry time (createdAt).
 */

export function resolveStartAt(input: string | null | undefined, entryTime: Date): Date {
  if (!input) return entryTime;
  return new Date(input);
}
