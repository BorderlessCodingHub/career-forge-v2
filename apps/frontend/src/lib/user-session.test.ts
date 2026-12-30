import { beforeEach, describe, expect, it, vi } from "vitest";

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  } as Storage;
}

function installBrowserStorage() {
  const local = createMemoryStorage();
  const session = createMemoryStorage();
  const confirmMock = vi.fn(() => true);
  vi.stubGlobal("window", {
    localStorage: local,
    sessionStorage: session,
    location: { assign: vi.fn() },
    confirm: confirmMock,
  });
  vi.stubGlobal("localStorage", local);
  vi.stubGlobal("sessionStorage", session);
  vi.stubGlobal("confirm", confirmMock);
  return { local, session, confirmMock };
}

describe("clearCareerForgeStorage", () => {
  beforeEach(() => {
    vi.resetModules();
    installBrowserStorage();
  });

  it("removes career-forge dot and colon prefixed keys from both storages", async () => {
    const { clearCareerForgeStorage } = await import("./session/storage");
    localStorage.setItem("career-forge.access-token", "jwt");
    localStorage.setItem("other-app.token", "keep");
    sessionStorage.setItem("career-forge.diagnosis-session-id", "sess-1");
    sessionStorage.setItem("career-forge:adaptive-plan", "{}");

    clearCareerForgeStorage();

    expect(localStorage.getItem("career-forge.access-token")).toBeNull();
    expect(localStorage.getItem("other-app.token")).toBe("keep");
    expect(sessionStorage.getItem("career-forge.diagnosis-session-id")).toBeNull();
    expect(sessionStorage.getItem("career-forge:adaptive-plan")).toBeNull();
  });
});

describe("hasInProgressWork", () => {
  beforeEach(() => {
    vi.resetModules();
    installBrowserStorage();
  });

  it("is true when diagnosis session id exists", async () => {
    const { hasInProgressWork } = await import("./user-session");
    sessionStorage.setItem("career-forge.diagnosis-session-id", "abc");
    expect(hasInProgressWork()).toBe(true);
  });

  it("is true when forge run id exists", async () => {
    const { hasInProgressWork } = await import("./user-session");
    sessionStorage.setItem("career-forge.forge-run-id", "run-1");
    expect(hasInProgressWork()).toBe(true);
  });

  it("is false when neither key exists", async () => {
    const { hasInProgressWork } = await import("./user-session");
    expect(hasInProgressWork()).toBe(false);
  });
});

describe("signOut", () => {
  beforeEach(() => {
    vi.resetModules();
    installBrowserStorage();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 204 }));
  });

  it("calls sign-out API then wipes storage and redirects", async () => {
    const { signOut } = await import("./user-session");
    localStorage.setItem("career-forge.access-token", "jwt-token");
    localStorage.setItem("career-forge.user-id", "user-abc");
    sessionStorage.setItem("career-forge.goal", "rag-engineer");

    await signOut({ skipConfirm: true });

    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining("/auth/sign-out"),
      expect.objectContaining({
        method: "POST",
        credentials: "same-origin",
      }),
    );
    const init = vi.mocked(fetch).mock.calls[0]?.[1] as RequestInit;
    expect(JSON.stringify(init.headers ?? {})).not.toContain("Authorization");
    expect(localStorage.getItem("career-forge.access-token")).toBeNull();
    expect(sessionStorage.getItem("career-forge.goal")).toBeNull();
    expect(window.location.assign).toHaveBeenCalledWith("/?signin=1");
  });

  it("prompts before sign-out when in-progress work exists", async () => {
    const { confirmMock } = installBrowserStorage();
    const { SIGN_OUT_CONFIRM_MESSAGE, signOut } = await import("./user-session");
    sessionStorage.setItem("career-forge.forge-run-id", "run-1");
    localStorage.setItem("career-forge.access-token", "jwt-token");

    await signOut();

    expect(confirmMock).toHaveBeenCalledWith(SIGN_OUT_CONFIRM_MESSAGE);
  });

  it("aborts when confirm is declined", async () => {
    const { confirmMock } = installBrowserStorage();
    confirmMock.mockReturnValue(false);
    const { signOut } = await import("./user-session");
    sessionStorage.setItem("career-forge.diagnosis-session-id", "sess");
    localStorage.setItem("career-forge.access-token", "jwt-token");

    expect(await signOut()).toBe("cancelled");

    expect(fetch).not.toHaveBeenCalled();
    expect(localStorage.getItem("career-forge.access-token")).toBe("jwt-token");
    expect(window.location.assign).not.toHaveBeenCalled();
  });
});

describe("Email identity session probe", () => {
  beforeEach(() => {
    vi.resetModules();
    installBrowserStorage();
  });

  it("drops the legacy localStorage JWT and loads identity from the session probe", async () => {
    localStorage.setItem("career-forge.access-token", "legacy-jwt");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ external_id: "user-cookie" }),
      }),
    );

    const { hasEmailIdentity, loadEmailIdentitySession } = await import("./user-session");
    await expect(loadEmailIdentitySession()).resolves.toBe("user-cookie");
    expect(localStorage.getItem("career-forge.access-token")).toBeNull();
    expect(hasEmailIdentity()).toBe(true);
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining("/auth/session"),
      expect.objectContaining({ method: "GET", credentials: "same-origin" }),
    );
  });

  it("treats a 401 probe as signed out", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 401 }),
    );
    const { hasEmailIdentity, loadEmailIdentitySession } = await import("./user-session");
    await expect(loadEmailIdentitySession()).resolves.toBeNull();
    expect(hasEmailIdentity()).toBe(false);
  });
});

describe("session transitions", () => {
  beforeEach(() => {
    vi.resetModules();
    installBrowserStorage();
  });

  it.each([401, 200, 503, 0])("ignores obsolete probe %i after login", async status => {
    const s = await import("./user-session");
    let finish!: () => void;
    const response = new Promise<Response>((resolve, reject) => {
      finish = () => status ? resolve(Response.json({external_id: "old"}, {status})) : reject(new Error("offline"));
    });
    vi.stubGlobal("fetch", vi.fn(() => response));
    const first = s.loadEmailIdentitySession();
    const second = s.loadEmailIdentitySession();
    expect(fetch).toHaveBeenCalledTimes(1);
    s.adoptSession("new");
    finish();
    expect(await Promise.all([first, second])).toEqual(["new", "new"]);
    expect(s.getEmailIdentityExternalId()).toBe("new");
    expect(await s.loadEmailIdentitySession()).toBe("new");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it.each([503, 403, 200, 0])("blocks rehydration until retry after logout failure %i", async status => {
    const s = await import("./user-session");
    s.adoptSession("user");
    const post = vi.fn();
    if (status) post.mockResolvedValueOnce({status});
    else post.mockRejectedValueOnce(new Error("offline"));
    post.mockResolvedValueOnce({status: 204});
    vi.stubGlobal("fetch", post);
    expect(await s.signOut()).toBe("failed");
    expect(localStorage.getItem("career-forge.user-id")).toBeNull();
    expect(window.location.assign).not.toHaveBeenCalled();
    expect(await s.loadEmailIdentitySession()).toBeNull();
    expect(await s.signOut()).toBe("signed-out");
    expect(window.location.assign).toHaveBeenCalledOnce();
  });

  it("ignores late identity after logout with an expired session", async () => {
    const s = await import("./user-session");
    let finish!: () => void;
    const response = new Promise<Response>(resolve => {
      finish = () => resolve(Response.json({external_id: "old"}));
    });
    vi.stubGlobal("fetch", vi.fn().mockReturnValueOnce(response).mockResolvedValueOnce({status: 401}));
    const startup = s.loadEmailIdentitySession();
    expect(await s.signOut()).toBe("signed-out");
    finish();
    expect(await startup).toBeNull();
    expect(s.hasEmailIdentity()).toBe(false);
  });
});

it("times out a shared logout request after ten seconds", async () => {
  vi.resetModules();
  installBrowserStorage();
  const s = await import("./user-session");
  vi.useFakeTimers();
  try {
    vi.stubGlobal("fetch", vi.fn((_, { signal }) => new Promise((_, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason));
    })));
    const attempts = Promise.all([s.signOut(), s.signOut()]);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await attempts).toEqual(["failed", "failed"]);
    expect(fetch).toHaveBeenCalledOnce();
  } finally {
    vi.useRealTimers();
  }
});
