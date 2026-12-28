import type { Priority, Recurrence } from "@/types/task";

export interface ParsedQuickAdd {
  title: string;
  dueAt: Date | null;
  dueHasTime: boolean;
  priority: Priority | null;
  tags: string[];
  projectName: string | null;
  recurrence: Recurrence | null;
}

const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
const WEEKDAY_PATTERN =
  "(sunday|sun|monday|mon|tuesday|tues|tue|wednesday|wed|thursday|thurs|thur|thu|friday|fri|saturday|sat)";
const MONTHS = [
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
];
const monthNames = [...MONTHS, ...MONTHS.map((name) => name.slice(0, 3)), "sept"];
const MONTH_DATE = new RegExp(
  "\\b(" + monthNames.join("|") + ")\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b" +
    "(?!:\\d|\\s+(?:am|pm)\\b)(?:,?\\s+(\\d{4})\\b)?",
  "i",
);

/** Reject dates that the Date constructor would silently move into a different month. */
function calendarDate(year: number, month: number, day: number): Date | null {
  const date = new Date(year, month, day);
  return date.getFullYear() === year && date.getMonth() === month && date.getDate() === day ? date : null;
}

function nextMonthDay(now: Date, month: number, day: number): Date | null {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  // Leap days can be eight years apart across a century boundary.
  for (let offset = 0; offset <= 8; offset++) {
    const date = calendarDate(now.getFullYear() + offset, month, day);
    if (date && date >= today) return date;
  }
  return null;
}

function weekdayIndex(word: string): number {
  return WEEKDAYS.indexOf(word.slice(0, 3).toLowerCase() as (typeof WEEKDAYS)[number]);
}

/** Next occurrence of a weekday strictly after `from` (today is never returned). */
function nextWeekday(from: Date, target: number): Date {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  let diff = (target - d.getDay() + 7) % 7;
  if (diff === 0) diff = 7;
  d.setDate(d.getDate() + diff);
  return d;
}

/**
 * Parses quick-add text such as "Pay rent tomorrow 5pm !high #bills @home".
 * Supported tokens:
 *   today | tonight | tomorrow | in 3 days | in 2 weeks
 *   monday..sunday (next occurrence), next monday
 *   Dec 5 | December 5, 2026 | 2026-12-05
 *   5pm | 5:30 pm | at 17:00 | noon | midnight
 *   !low | !medium | !high (also !h, !m, !l)
 *   #tag (one or more)   @project
 *   every day | every week | every month | every year | every monday (weekly)
 * Matched tokens are removed from the title. Pure: takes `now` as an argument.
 */
export function parseQuickAdd(input: string, now: Date = new Date()): ParsedQuickAdd {
  let text = input.replace(/\s+/g, " ").trim();
  const result: ParsedQuickAdd = {
    title: "",
    dueAt: null,
    dueHasTime: false,
    priority: null,
    tags: [],
    projectName: null,
    recurrence: null,
  };

  const strip = (re: RegExp) => {
    text = text.replace(re, " ");
  };
  const removeMatch = (match: RegExpExecArray) => {
    text = text.slice(0, match.index) + " " + text.slice(match.index + match[0].length);
  };

  // Priority: !high, !h ...
  const prio = /(?:^|\s)!(high|medium|med|low|h|m|l)\b/i.exec(text);
  if (prio) {
    const p = prio[1].toLowerCase();
    result.priority = p.startsWith("h") ? "high" : p.startsWith("l") ? "low" : "medium";
    strip(/(?:^|\s)!(high|medium|med|low|h|m|l)\b/i);
  }

  // Tags and project
  for (const m of text.matchAll(/(?:^|\s)#([\w-]{1,40})/g)) {
    result.tags.push(m[1].toLowerCase());
  }
  strip(/(?:^|\s)#[\w-]{1,40}/g);
  const project = /(?:^|\s)@([\w-]{1,60})/.exec(text);
  if (project) {
    result.projectName = project[1];
    strip(/(?:^|\s)@[\w-]{1,60}/);
  }

  // Recurrence: "every day", "every monday"
  let recurringWeekday: number | null = null;
  const every = new RegExp(`\\bevery\\s+(day|daily|week|weekly|month|monthly|year|yearly|${WEEKDAY_PATTERN})\\b`, "i").exec(text);
  if (every) {
    const word = every[1].toLowerCase();
    if (word === "day" || word === "daily") result.recurrence = "daily";
    else if (word.startsWith("week")) result.recurrence = "weekly";
    else if (word.startsWith("month")) result.recurrence = "monthly";
    else if (word.startsWith("year")) result.recurrence = "yearly";
    else {
      result.recurrence = "weekly";
      recurringWeekday = weekdayIndex(word);
    }
    removeMatch(every);
  }

  // Date
  let date: Date | null = null;
  const iso = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(text);
  const monthName = MONTH_DATE.exec(text);
  const relative = /\b(today|tonight|tomorrow|tmr|tmrw)\b/i.exec(text);
  const inDays = /\bin\s+(\d{1,3})\s+(day|days|week|weeks)\b/i.exec(text);
  const weekday = new RegExp(`\\b(next\\s+)?${WEEKDAY_PATTERN}\\b`, "i").exec(text);

  if (iso) {
    date = calendarDate(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
    if (date) removeMatch(iso);
  } else if (monthName) {
    const month = MONTHS.findIndex((name) => name.startsWith(monthName[1].toLowerCase()));
    const day = Number(monthName[2]);
    date = monthName[3] ? calendarDate(Number(monthName[3]), month, day) : nextMonthDay(now, month, day);
    if (date) removeMatch(monthName);
  } else if (relative) {
    const word = relative[1].toLowerCase();
    date = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (word === "tomorrow" || word === "tmr" || word === "tmrw") date.setDate(date.getDate() + 1);
    removeMatch(relative);
  } else if (inDays) {
    const n = Number(inDays[1]);
    date = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    date.setDate(date.getDate() + (inDays[2].toLowerCase().startsWith("week") ? n * 7 : n));
    removeMatch(inDays);
  } else if (weekday) {
    date = nextWeekday(now, weekdayIndex(weekday[2]));
    removeMatch(weekday);
  } else if (recurringWeekday !== null) {
    date = nextWeekday(now, recurringWeekday);
  } else if (result.recurrence) {
    // The task service needs a first due date to advance a repeating task.
    date = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }

  // Time
  let hour: number | null = null;
  let minute = 0;
  // Never consume the minutes of a malformed time or default an invalid date to today.
  const timeText = !date && (iso || monthName) ? "" : text;
  const ampm = /(?<!:)\b(?:at\s+)?(0?[1-9]|1[0-2])(?::([0-5]\d))?\s*(am|pm)\b/i.exec(timeText);
  const twentyFour = /(?<!:)\b(?:at\s+)?([01]?\d|2[0-3]):([0-5]\d)\b(?!:|\s*(?:am|pm)\b)/i.exec(timeText);
  const named = /\b(noon|midnight)\b/i.exec(timeText);
  if (ampm) {
    let h = Number(ampm[1]) % 12;
    if (ampm[3].toLowerCase() === "pm") h += 12;
    hour = h;
    minute = ampm[2] ? Number(ampm[2]) : 0;
    removeMatch(ampm);
  } else if (twentyFour) {
    hour = Number(twentyFour[1]);
    minute = Number(twentyFour[2]);
    removeMatch(twentyFour);
  } else if (named) {
    hour = named[1].toLowerCase() === "noon" ? 12 : 0;
    removeMatch(named);
  }

  if (hour !== null && !date) {
    date = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }
  if (date) {
    if (hour !== null) {
      date.setHours(hour, minute, 0, 0);
      result.dueHasTime = true;
    }
    result.dueAt = date;
  }

  const cleaned = text.replace(/\s+/g, " ").replace(/\s+([,.;:!?])/g, "$1").trim();
  result.title = cleaned.length > 0 ? cleaned : input.trim();
  return result;
}
