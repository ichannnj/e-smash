import { ENV } from "./env";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

interface ApiAuthProvider {
  getToken: () => string | null;
  refreshToken: () => Promise<string | null>;
  onAuthFailure: () => void;
}

let authProvider: ApiAuthProvider | null = null;

export function configureApiAuth(provider: ApiAuthProvider): void {
  authProvider = provider;
}

async function sendRequest(
  path: string,
  options: RequestInit,
  token: string | null,
): Promise<Response> {
  const headers: Record<string, string> = {
    ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  try {
    return await fetch(`${ENV.API_URL}${path}`, { ...options, headers });
  } catch {
    throw new ApiError(0, "Unable to reach the server. Please try again.");
  }
}

async function toApiError(res: Response): Promise<ApiError> {
  let message = `Request failed (${res.status})`;
  try {
    const body = (await res.json()) as { message?: string | string[] };
    if (Array.isArray(body.message)) {
      message = body.message.join(", ");
    } else if (body.message) {
      message = body.message;
    }
  } catch {
    // keep default message when the body is not JSON
  }
  return new ApiError(res.status, message);
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  let token = authProvider?.getToken() ?? null;
  let res = await sendRequest(path, options, token);

  if (res.status === 401 && authProvider) {
    const refreshedToken = await authProvider.refreshToken();
    if (refreshedToken) {
      token = refreshedToken;
      res = await sendRequest(path, options, token);
    }
    if (res.status === 401) {
      authProvider.onAuthFailure();
    }
  }

  if (!res.ok) {
    throw await toApiError(res);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return (await res.json()) as T;
}
