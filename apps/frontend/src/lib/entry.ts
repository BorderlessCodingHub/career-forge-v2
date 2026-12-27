import { readString, removeItem, writeString } from "@/lib/session/storage";

const RETURN_KEY = "career-forge.return-to";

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
