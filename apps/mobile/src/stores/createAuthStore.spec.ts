import type { UserProfile } from "@esmash/shared";
import { ApiError } from "../lib/api";
import { createAuthStore, type AuthDeps } from "./createAuthStore";

const profile: UserProfile = {
  id: "user-1",
  supabaseAuthId: "supa-1",
  username: "alex",
  displayName: "Alex",
  avatarUrl: null,
  skillTier: "INTERMEDIATE",
  singlesRating: 1200,
  doublesRating: 1200,
  singlesRd: 350,
  doublesRd: 350,
};

const session = { accessToken: "token-1", identity: { id: "supa-1", displayName: "Alex" } };

function makeDeps(overrides: Partial<AuthDeps> = {}) {
  const deps: AuthDeps = {
    getSession: jest.fn().mockResolvedValue(session),
    subscribeSession: jest.fn().mockReturnValue(() => undefined),
    getMe: jest.fn().mockResolvedValue(profile),
    requestDevToken: jest.fn().mockResolvedValue({ accessToken: "dev-token" }),
    onboard: jest.fn().mockResolvedValue(profile),
    supabaseSignOut: jest.fn().mockResolvedValue(undefined),
    setAccessToken: jest.fn(),
    clearSession: jest.fn(),
    ...overrides,
  };
  return deps;
}

describe("createAuthStore", () => {
  it("hydrates a saved session and resolves to ready", async () => {
    const deps = makeDeps();
    const store = createAuthStore(deps);
    await store.getState().initialize();

    expect(store.getState()).toMatchObject({
      status: "ready",
      accessToken: "token-1",
      user: profile,
    });
    expect(deps.setAccessToken).toHaveBeenCalledWith("token-1");
    expect(deps.getMe).toHaveBeenCalledTimes(1);
  });

  it("marks needsOnboarding only for a 404 from /auth/me", async () => {
    const deps = makeDeps({
      getMe: jest.fn().mockRejectedValue(new ApiError(404, "User not onboarded")),
    });
    const store = createAuthStore(deps);
    await store.getState().initialize();

    expect(store.getState().status).toBe("needsOnboarding");
    expect(store.getState().user).toBeNull();
  });

  it("surfaces a retryable unavailable state for server and network errors", async () => {
    const getMe = jest
      .fn()
      .mockRejectedValueOnce(new ApiError(503, "Waking up"))
      .mockRejectedValueOnce(new ApiError(0, "Unable to reach the server"))
      .mockResolvedValueOnce(profile);
    const deps = makeDeps({ getMe });
    const store = createAuthStore(deps);
    await store.getState().initialize();

    expect(store.getState()).toMatchObject({
      status: "unavailable",
      accessToken: "token-1",
    });
    expect(deps.clearSession).not.toHaveBeenCalled();

    await store.getState().retry();
    expect(store.getState().status).toBe("unavailable");

    await store.getState().retry();
    expect(store.getState().status).toBe("ready");
    expect(store.getState().user).toEqual(profile);
  });

  it("signs out locally after a 401 that survives refresh", async () => {
    const deps = makeDeps({
      getMe: jest.fn().mockRejectedValue(new ApiError(401, "Unauthorized")),
    });
    const store = createAuthStore(deps);
    await store.getState().initialize();
    await Promise.resolve();

    expect(store.getState()).toMatchObject({
      status: "signedOut",
      accessToken: null,
      user: null,
    });
    expect(deps.clearSession).toHaveBeenCalled();
    expect(deps.supabaseSignOut).toHaveBeenCalled();
  });

  it("clears session state and side effects on sign out", async () => {
    const deps = makeDeps();
    const store = createAuthStore(deps);
    await store.getState().initialize();

    await store.getState().signOut();

    expect(store.getState()).toMatchObject({
      status: "signedOut",
      accessToken: null,
      user: null,
      identity: null,
    });
    expect(deps.clearSession).toHaveBeenCalled();
    expect(deps.supabaseSignOut).toHaveBeenCalled();
  });

  it("resolves the user after an auth state SIGNED_IN event", async () => {
    const deps = makeDeps({ getSession: jest.fn().mockResolvedValue(null) });
    const store = createAuthStore(deps);
    await store.getState().initialize();
    const listener = (deps.subscribeSession as jest.Mock).mock.calls[0]?.[0] as (
      event: string,
      next: typeof session | null,
    ) => void;

    listener("SIGNED_IN", session);
    await Promise.resolve();
    await Promise.resolve();

    expect(store.getState().status).toBe("ready");
    expect(deps.getMe).toHaveBeenCalledTimes(1);
  });

  it("clears stale user and re-resolves when auth identity changes while status is ready", async () => {
    const otherProfile: UserProfile = {
      ...profile,
      id: "user-2",
      supabaseAuthId: "supa-2",
      username: "bob",
      displayName: "Bob",
    };
    const getMe = jest.fn().mockResolvedValueOnce(profile).mockResolvedValueOnce(otherProfile);
    const deps = makeDeps({ getMe });
    const store = createAuthStore(deps);
    await store.getState().initialize();
    expect(store.getState().user?.id).toBe("user-1");

    const listener = (deps.subscribeSession as jest.Mock).mock.calls[0]?.[0] as (
      event: string,
      next: { accessToken: string; identity: { id: string; displayName: string } } | null,
    ) => void;

    listener("SIGNED_IN", {
      accessToken: "token-2",
      identity: { id: "supa-2", displayName: "Bob" },
    });
    await Promise.resolve();
    await Promise.resolve();

    expect(deps.getMe).toHaveBeenCalledTimes(2);
    expect(store.getState().user?.id).toBe("user-2");
    expect(store.getState().accessToken).toBe("token-2");
  });
});
