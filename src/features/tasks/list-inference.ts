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
 * The list a title belongs to, or null. The list with the most matching words wins; a tie goes to
 * the list that appears first in LIST_KEYWORDS.
 */
export function inferListName(title: string): string | null {
  const words = new Set(title.toLowerCase().match(/[a-z]+/g) ?? []);
  let best: string | null = null;
  let bestScore = 0;
  for (const [list, keywords] of Object.entries(LIST_KEYWORDS)) {
    const score = keywords.filter((k) => words.has(k)).length;
    if (score > bestScore) {
      best = list;
      bestScore = score;
    }
  }
  return best;
}
