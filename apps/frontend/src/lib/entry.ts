import { readString, removeItem, writeString } from "@/lib/session/storage";

const RETURN_KEY = "career-forge.return-to";
const SIGNUP_GOAL_KEY = "career-forge.signup-goal";

/** Opens the sign-in screen. The bench is what a visitor sees without it. */
export const SIGN_IN_PATH = "/?signin=1";

/** The first step of a new roadmap. The address keeps the choice across the sign-in. */
export function newTrailPath(goalId?: string): string {
  return goalId ? `/?new=start&goal=${encodeURIComponent(goalId)}` : "/?new=start";
}

/** True when the address asks for an account, not for the bench. */
export function asksToSignIn(params: URLSearchParams): boolean {
  return params.get("new") === "start" || ["signin", "account", "oauth"].some((name) => params.has(name));
}

/** Borderless sign-in leaves the site. Keep where she was going. */
export function rememberReturnPath(): void {
  const base = (process.env.NEXT_PUBLIC_BASE_PATH ?? "").replace(/\/$/, "");
  const { pathname, search } = window.location;
  const params = new URLSearchParams(search);
  for (const name of ["oauth", "signin", "account"]) params.delete(name);
  const query = params.toString();
  const path = (base && pathname.startsWith(base) ? pathname.slice(base.length) : pathname) || "/";
  writeString(RETURN_KEY, query ? `${path}?${query}` : path);
}

export function takeReturnPath(): string {
  const path = readString(RETURN_KEY);
  removeItem(RETURN_KEY);
  // Only an address of this site.
  return path && /^\/(?![/\\])/.test(path) ? path : "/";
}

/** The confirmation e-mail opens another tab. Keep the specialization for it, and nothing else. */
export function rememberSignupGoal(): void {
  const goalId = new URLSearchParams(window.location.search).get("goal");
  if (goalId) writeString(SIGNUP_GOAL_KEY, goalId, "local");
  else removeItem(SIGNUP_GOAL_KEY, "local");
}

export function takeSignupGoal(): string | undefined {
  const goalId = readString(SIGNUP_GOAL_KEY, "local") ?? undefined;
  removeItem(SIGNUP_GOAL_KEY, "local");
  return goalId;
}
