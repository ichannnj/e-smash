export interface AuthCallbackParams {
  code?: string;
  tokenHash?: string;
  type?: string;
  accessToken?: string;
  refreshToken?: string;
  error?: string;
  errorDescription?: string;
}

export function parseAuthCallbackUrl(rawUrl: string): AuthCallbackParams {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return { error: "Invalid authentication callback URL" };
  }

  const query = url.searchParams;
  const hash = new URLSearchParams(url.hash.replace(/^#/, ""));

  const pick = (key: string): string | undefined => {
    const value = query.get(key) ?? hash.get(key) ?? undefined;
    return value?.trim() || undefined;
  };

  return {
    code: pick("code"),
    tokenHash: pick("token_hash"),
    type: pick("type"),
    accessToken: pick("access_token"),
    refreshToken: pick("refresh_token"),
    error: pick("error"),
    errorDescription: pick("error_description"),
  };
}

export function hasCallbackPayload(params: AuthCallbackParams): boolean {
  return Boolean(
    params.error ||
    params.code ||
    (params.tokenHash && params.type) ||
    (params.accessToken && params.refreshToken),
  );
}
