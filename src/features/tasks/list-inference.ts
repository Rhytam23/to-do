/*
 * Automatic list from the title (issue #146). Pure rule: no database, no clock.
 *
 * A fixed, readable word list. It is predictable and easy to test, and it is NOT learning from
 * the user's history. A title that matches nothing returns null and stays in Inbox.
 */

export const LIST_KEYWORDS: Readonly<Record<string, readonly string[]>> = {
  Groceries: [
    "groceries", "grocery", "milk", "bread", "eggs", "egg", "fruit", "fruits", "vegetable", "vegetables",
    "veggies", "rice", "flour", "butter", "cheese", "apples", "bananas", "tomatoes", "onions", "potatoes",
  ],
  Bills: ["bill", "bills", "rent", "electricity", "internet", "invoice", "insurance", "subscription", "tax"],
  Health: ["doctor", "dentist", "pharmacy", "medicine", "gym", "workout", "yoga", "appointment", "prescription"],
  Home: ["clean", "cleaning", "laundry", "bathroom", "bathrooms", "kitchen", "dishes", "vacuum", "mop", "bins", "trash"],
  Work: ["report", "email", "emails", "meeting", "client", "deadline", "presentation", "slides", "review", "deploy"],
  Errands: ["bank", "post", "parcel", "fuel", "petrol", "pick", "drop"],
};

/**
 * A suggestion from a fixed rule. `confidence` is a rule strength between 0 and 1, NOT a probability.
 * It becomes a calibrated probability only after accept/dismiss data exists (a later issue).
 */
export interface Suggestion<T> {
  value: T;
  confidence: number;
  /** Plain-language reason shown to the user. */
  reason: string;
}

/** Confidence for one matched word, and for two or more. */
export const LIST_CONFIDENCE_ONE_WORD = 0.5;
export const LIST_CONFIDENCE_SEVERAL_WORDS = 0.7;

/**
 * The list a title belongs to, with its confidence and reason, or null. The list with the most
 * matching words wins; a tie goes to the list that appears first in LIST_KEYWORDS.
 */
export function suggestList(title: string): Suggestion<string> | null {
  const words = new Set(title.toLowerCase().match(/[a-z]+/g) ?? []);
  let best: { list: string; matched: string[] } | null = null;
  for (const [list, keywords] of Object.entries(LIST_KEYWORDS)) {
    const matched = keywords.filter((k) => words.has(k));
    if (matched.length > (best?.matched.length ?? 0)) best = { list, matched };
  }
  if (!best) return null;

  const confidence = best.matched.length >= 2 ? LIST_CONFIDENCE_SEVERAL_WORDS : LIST_CONFIDENCE_ONE_WORD;
  const quoted = best.matched.map((w) => `"${w}"`).join(" and ");
  return {
    value: best.list,
    confidence,
    reason: `${best.list}, because the title mentions ${quoted}.`,
  };
}

/** The list name only, or null. Kept for callers that do not need the confidence. */
export function inferListName(title: string): string | null {
  return suggestList(title)?.value ?? null;
}
