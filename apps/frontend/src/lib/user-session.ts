/** Email identity session — HttpOnly cookie, in-memory probe (ADR-012). */

import { SIGN_IN_PATH } from "@/lib/entry";
import { claimDrafts } from "@/lib/session/drafts";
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

let sessionVersion = 0;
let logoutFailed = false;
let pendingLogout: Promise<SignOutResult> | null = null;

export function hasLogoutFailure(): boolean {
  return logoutFailed;
}

let accountClosed = false;

/** The last probe found the session of an account that was erased. */
export function hasClosedAccount(): boolean {
  return accountClosed;
}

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
  claimDrafts(externalId);
  memoryExternalId = externalId;
  if (typeof window !== "undefined") {
    writeString(USER_ID_KEY, externalId, "local");
  }
  notifySessionListeners();
}

export function clearEmailIdentityMemory(): void {
  sessionVersion++;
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
  if (logoutFailed) return null;
  if (sessionLoad) return sessionLoad;
  const version = sessionVersion;
  sessionLoad = probeSession().then(
    identity => {
      if (version !== sessionVersion) return memoryExternalId;
      if (identity) rememberEmailIdentity(identity);
      else {
        memoryExternalId = null;
        notifySessionListeners();
      }
      return identity;
    },
    error => {
      if (version !== sessionVersion) return memoryExternalId;
      sessionLoad = null;
      throw error;
    },
  );
  return sessionLoad;
}

async function probeSession(): Promise<string | null> {
  const res = await fetch(`${sameOriginApiBase()}/auth/session`, {
    method: "GET",
    credentials: "same-origin",
  });
  accountClosed = res.status === 403 && (await refusalCode(res)) === "account_closed";
  if (res.status === 401 || res.status === 403) return null;
  if (!res.ok) throw new Error(`Session probe failed: ${res.status}`);
  const body = (await res.json()) as { external_id?: string };
  return body.external_id || null;
}

async function refusalCode(res: Response): Promise<string | undefined> {
  try {
    const body = (await res.json()) as { detail?: { code?: string } };
    return body.detail?.code;
  } catch {
    return undefined;
  }
}

/** After a login Set-Cookie, record identity in memory from the JSON body. */
export function adoptSession(externalId: string): void {
  if (typeof window === "undefined") {
    throw new Error("adoptSession() is client-only");
  }
  sessionVersion++;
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

/** Signing out opens the sign-in screen, not the bench. */
function productEntryPath(): string {
  const base = (process.env.NEXT_PUBLIC_BASE_PATH ?? "").replace(/\/$/, "");
  return `${base}${SIGN_IN_PATH}`;
}

export type SignOutResult = "signed-out" | "cancelled" | "failed";

export async function signOut(options?: { skipConfirm?: boolean }): Promise<SignOutResult> {
  if (typeof window === "undefined") throw new Error("signOut() is client-only");
  if (pendingLogout) return pendingLogout;
  if (!options?.skipConfirm && hasInProgressWork() && !window.confirm(SIGN_OUT_CONFIRM_MESSAGE)) {
    return "cancelled";
  }
  pendingLogout = performLogout().finally(() => {
    pendingLogout = null;
  });
  return pendingLogout;
}

async function performLogout(): Promise<SignOutResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  let confirmed = false;
  try {
    const response = await fetch(`${sameOriginApiBase()}/auth/sign-out`, {
      method: "POST",
      credentials: "same-origin",
      signal: controller.signal,
    });
    confirmed = response.status === 204 || response.status === 401;
  } catch {
    // A network error leaves the HttpOnly cookie state unknown.
  } finally {
    clearTimeout(timer);
  }

  logoutFailed = !confirmed;
  clearCareerForgeStorage();
  clearEmailIdentityMemory();
  if (!confirmed) return "failed";
  window.location.assign(productEntryPath());
  return "signed-out";
}
