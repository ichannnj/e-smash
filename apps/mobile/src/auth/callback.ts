export interface AuthCallbackParams {
  code?: string;
  tokenHash?: string;
  type?: string;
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

  if (pick("access_token") || pick("refresh_token")) {
    return {
      error: "Implicit token callbacks are not supported. Please sign in again.",
    };
  }

  return {
    code: pick("code"),
    tokenHash: pick("token_hash"),
    type: pick("type"),
    error: pick("error"),
    errorDescription: pick("error_description"),
  };
}

export function hasCallbackPayload(params: AuthCallbackParams): boolean {
  return Boolean(params.error || params.code || (params.tokenHash && params.type));
}
