/** Product chrome visibility rules (CAR-70). */

export function isMarketingRoute(pathname: string): boolean {
  return pathname === "/welcome" || pathname === "/welcome/plg";
}

export function isResumeRoute(pathname: string): boolean {
  return pathname.startsWith("/resume/");
}

export function isShareRoute(pathname: string): boolean {
  return pathname.startsWith("/share/");
}
