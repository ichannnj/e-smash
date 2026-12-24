export interface MappedAuthError {
  message: string;
  showResendConfirmation?: boolean;
}

/**
 * Maps Supabase Auth errors by structured `error.code` to user-friendly,
 * anti-enumeration-safe messages.
 */
export function mapSupabaseAuthError(err: unknown): MappedAuthError {
  const code =
    typeof err === "object" && err !== null && "code" in err
      ? String((err as { code?: unknown }).code ?? "")
      : "";
  const rawMessage =
    err instanceof Error ? err.message : "Authentication failed. Please try again.";

  switch (code) {
    case "invalid_credentials":
      return {
        message:
          "Email or password didn't match. You can also try Google, Magic Link, or reset your password.",
      };
    case "email_not_confirmed":
      return {
        message: "Please confirm your email address before signing in.",
        showResendConfirmation: true,
      };
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return {
        message: "Too many requests. Please wait a moment before trying again.",
      };
    case "weak_password":
      return {
        message: "Please choose a stronger password (at least 12 characters).",
      };
    default:
      return { message: rawMessage };
  }
}
