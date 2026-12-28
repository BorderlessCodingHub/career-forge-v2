// Whoever has one of these links can open it: public Roadmaps, resume, account, stream.
const LINK_SECRETS = [
  /(\b(?:share|resume)\/)[\w-]{20,}/g,
  /(\b(?:token|ticket|code|state)=)[^&#\s"']+/g,
];

function masked(value: unknown): unknown {
  if (typeof value === "string") {
    return LINK_SECRETS.reduce((text, secret) => text.replace(secret, "$1[hidden]"), value);
  }
  if (Array.isArray(value)) return value.map(masked);
  if (value && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, masked(item)]));
  }
  return value;
}

/** An error report without the learner and without links that open her data. */
export function scrub<T extends object>(event: T): T {
  const { user: _user, ...rest } = event as T & { user?: unknown };
  return masked(rest) as T;
}
