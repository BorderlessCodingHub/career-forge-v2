/** Email identity session — HttpOnly cookie, in-memory probe (ADR-012). */

import {
  clearCareerForgeStorage,
  readString,
  removeItem,
  writeString,
} from "@/lib/session/storage";

const DIAGNOSIS_SESSION_KEY = "career-forge.diagnosis-session-id";
const FORGE_RUN_KEY = "career-forge.forge-run-id";

const USER_ID_KEY = "career-forge.user-id";
const ACCESS_TOKEN_KEY = "career-forge.access-token";

export const SIGN_OUT_CONFIRM_MESSAGE =
  "You will lose in-progress work on this device. Continue?";

let memoryExternalId: string | null = null;
let sessionLoad: Promise<string | null> | null = null;
const listeners = new Set<() => void>();

function sameOriginApiBase(): string {
  return (process.env.NEXT_PUBLIC_BASE_PATH ?? "").replace(/\/$/, "");
}

function notifySessionListeners(): void {
  for (const listener of Array.from(listeners)) listener();
}

export function subscribeEmailIdentity(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Cutover: drop the pre-cookie JWT so the next load is a forced sign-in. */
export function dropLegacyAccessToken(): void {
  if (typeof window === "undefined") return;
  removeItem(ACCESS_TOKEN_KEY, "local");
}

/**
 * Returns the persisted anonymous user id. Client-only — throws during SSR so
 * server code cannot silently fall back to the demo seed user.
 */
export function getUserId(): string {
  if (typeof window === "undefined") {
    throw new Error("getUserId() is client-only and cannot run during SSR");
  }
  const stored = readString(USER_ID_KEY, "local");
  if (stored) return stored;
  const generated = `user-${crypto.randomUUID().slice(0, 8)}`;
  writeString(USER_ID_KEY, generated, "local");
  return generated;
}

export function rememberEmailIdentity(externalId: string): void {
  memoryExternalId = externalId;
  if (typeof window !== "undefined") {
    writeString(USER_ID_KEY, externalId, "local");
  }
  notifySessionListeners();
}

export function clearEmailIdentityMemory(): void {
  memoryExternalId = null;
  sessionLoad = null;
  notifySessionListeners();
}

export function hasEmailIdentity(): boolean {
  return Boolean(memoryExternalId);
}

export function getEmailIdentityExternalId(): string | null {
  return memoryExternalId;
}

export async function loadEmailIdentitySession(): Promise<string | null> {
  if (typeof window === "undefined") {
    throw new Error("loadEmailIdentitySession() is client-only");
  }
  dropLegacyAccessToken();
  if (sessionLoad) return sessionLoad;
  sessionLoad = (async () => {
    const res = await fetch(`${sameOriginApiBase()}/auth/session`, {
      method: "GET",
      credentials: "same-origin",
    });
    if (res.status === 401 || res.status === 403) {
      memoryExternalId = null;
      notifySessionListeners();
      return null;
    }
    if (!res.ok) {
      throw new Error(`Session probe failed: ${res.status}`);
    }
    const body = (await res.json()) as { external_id?: string };
    if (!body.external_id) {
      memoryExternalId = null;
      notifySessionListeners();
      return null;
    }
    rememberEmailIdentity(body.external_id);
    return body.external_id;
  })();
  try {
    return await sessionLoad;
  } catch (err) {
    sessionLoad = null;
    throw err;
  }
}

/** After a login Set-Cookie, record identity in memory from the JSON body. */
export function adoptSession(externalId: string): void {
  if (typeof window === "undefined") {
    throw new Error("adoptSession() is client-only");
  }
  sessionLoad = Promise.resolve(externalId);
  rememberEmailIdentity(externalId);
}

/** Store email identity after OTP verify / password / OAuth (cookie already set). */
export function setSessionFromOtp(externalId: string): void {
  adoptSession(externalId);
}

export function hasInProgressWork(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(
    readString(DIAGNOSIS_SESSION_KEY, "session") || readString(FORGE_RUN_KEY, "session"),
  );
}

function productEntryPath(): string {
  const base = (process.env.NEXT_PUBLIC_BASE_PATH ?? "").replace(/\/$/, "");
  return `${base}/` || "/";
}

/** End Email identity on this browser — API first, wipe regardless, redirect home. */
export async function signOut(options?: { skipConfirm?: boolean }): Promise<void> {
  if (typeof window === "undefined") {
    throw new Error("signOut() is client-only");
  }

  if (!options?.skipConfirm && hasInProgressWork()) {
    const confirmed = window.confirm(SIGN_OUT_CONFIRM_MESSAGE);
    if (!confirmed) return;
  }

  try {
    await fetch(`${sameOriginApiBase()}/auth/sign-out`, {
      method: "POST",
      credentials: "same-origin",
    });
  } catch {
    // Wipe client even when API fails (CAR-69).
  }

  clearEmailIdentityMemory();
  clearCareerForgeStorage();
  window.location.assign(productEntryPath());
}
