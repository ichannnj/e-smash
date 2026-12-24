import { ApiError, apiFetch, configureApiAuth } from "./api";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("apiFetch auth handling", () => {
  const originalFetch = global.fetch;
  let fetchMock: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it("refreshes and retries once after a 401", async () => {
    const refreshToken = jest.fn().mockResolvedValue("new-token");
    const onAuthFailure = jest.fn();
    let token = "old-token";
    configureApiAuth({
      getToken: () => token,
      refreshToken: async () => {
        token = (await refreshToken()) as string;
        return token;
      },
      onAuthFailure,
    });
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ message: "Unauthorized" }, 401))
      .mockResolvedValueOnce(jsonResponse({ ok: true }));

    await expect(apiFetch<{ ok: boolean }>("/rooms")).resolves.toEqual({ ok: true });
    expect(refreshToken).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const retryHeaders = fetchMock.mock.calls[1]?.[1]?.headers as Record<string, string>;
    expect(retryHeaders.Authorization).toBe("Bearer new-token");
    expect(onAuthFailure).not.toHaveBeenCalled();
  });

  it("reports auth failure when refresh cannot produce a token", async () => {
    const onAuthFailure = jest.fn();
    configureApiAuth({
      getToken: () => "expired-token",
      refreshToken: async () => null,
      onAuthFailure,
    });
    fetchMock.mockResolvedValueOnce(jsonResponse({ message: "Unauthorized" }, 401));

    await expect(apiFetch("/rooms")).rejects.toThrow(ApiError);
    expect(onAuthFailure).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not refresh on 5xx or network failures", async () => {
    const refreshToken = jest.fn();
    configureApiAuth({
      getToken: () => "token",
      refreshToken,
      onAuthFailure: jest.fn(),
    });
    fetchMock.mockResolvedValueOnce(jsonResponse({ message: "Waking up" }, 503));
    await expect(apiFetch("/auth/me")).rejects.toMatchObject({ status: 503 });
    expect(refreshToken).not.toHaveBeenCalled();

    fetchMock.mockRejectedValueOnce(new TypeError("network down"));
    await expect(apiFetch("/auth/me")).rejects.toMatchObject({ status: 0 });
    expect(refreshToken).not.toHaveBeenCalled();
  });
});
