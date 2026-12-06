/**
 * Initials for the avatar fallback. Pure, so it can be unit-tested without React.
 * "Ada Lovelace" -> "AL", "madonna" -> "M", no name -> first letter of the email.
 */
export function initialsFor(name: string | null | undefined, email: string): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return (first(words[0]) + first(words[words.length - 1])).toUpperCase();
  if (words.length === 1) return first(words[0]).toUpperCase();
  const local = email.trim().split("@")[0] ?? "";
  return first(local).toUpperCase() || "?";
}

function first(word: string): string {
  // Use code points so an emoji or accented letter is not split in half.
  return Array.from(word)[0] ?? "";
}
