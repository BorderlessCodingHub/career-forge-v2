import { isMarketingRoute, isResumeRoute, isShareRoute } from "@/lib/product-chrome";

export type StudioDestination = "home" | "trails" | "fundamentals" | "report";

const DESTINATIONS: [StudioDestination, string[]][] = [
  ["trails", ["/forges", "/roadmap", "/study", "/validate", "/reference", "/learn"]],
  ["fundamentals", ["/fundamentals"]],
  ["report", ["/report"]],
];

function within(pathname: string, root: string): boolean {
  return pathname === root || pathname.startsWith(`${root}/`);
}

/** Where a screen belongs. Account screens and a trail being created belong to none. */
export function studioDestination(pathname: string): StudioDestination | null {
  if (pathname === "/") return "home";
  return DESTINATIONS.find(([, roots]) => roots.some((root) => within(pathname, root)))?.[0] ?? null;
}

export function isAccountScreen(pathname: string): boolean {
  return ["/account", "/privacy", "/feedback"].some((root) => within(pathname, root));
}

/** Welcome keeps its own look. */
export function isStudioRoute(pathname: string): boolean {
  return !isMarketingRoute(pathname);
}

/** The sign-in screen and a resume link bring their own bar. */
export function showsStudioTopbar(pathname: string, signedIn: boolean): boolean {
  if (isShareRoute(pathname)) return true;
  return signedIn && !isResumeRoute(pathname);
}
