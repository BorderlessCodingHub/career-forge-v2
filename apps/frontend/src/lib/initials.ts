/** "AR" for Ana Ribeiro. The email's first letter while nobody told us her name. */
export function initialsOf(who: { display_name?: string | null; email?: string | null } | null): string {
  const words = (who?.display_name ?? "").trim().split(/\s+/).filter(Boolean);
  const picked = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  const letters = picked.map((word) => Array.from(word)[0]).join("");
  return (letters || who?.email?.[0] || "").toLocaleUpperCase();
}

/** Sent when she changes her name, so the bar follows. */
export const PROFILE_CHANGED = "cf-profile-changed";
