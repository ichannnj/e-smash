export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_BYTES = 72;

export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 24;
export const DISPLAY_NAME_MIN_LENGTH = 1;
export const DISPLAY_NAME_MAX_LENGTH = 40;
export const AVATAR_URL_MAX_LENGTH = 512;

export const RESERVED_USERNAMES = new Set<string>([
  "admin",
  "support",
  "esmash",
  "system",
  "deleted",
  "api",
  "auth",
  "root",
  "mod",
]);

export const AVATAR_PRESETS = [
  "preset:shuttle-emerald",
  "preset:shuttle-amber",
  "preset:shuttle-sky",
  "preset:racket-crimson",
  "preset:racket-violet",
  "preset:court-gold",
] as const;

export type AvatarPreset = (typeof AVATAR_PRESETS)[number];

export type ValidationResult = { valid: true } | { valid: false; error: string };
export type CanonicalizeResult<T = string> = { ok: true; value: T } | { ok: false; error: string };

const utf8Encoder = new TextEncoder();

/**
 * Validates a password against NIST SP 800-63B-4 / OWASP rules:
 * - Minimum 12 characters
 * - Maximum 72 UTF-8 bytes (bcrypt ceiling)
 * - Spaces, Unicode, and paste are allowed; no forced composition rules.
 */
export function validatePassword(password: string): ValidationResult {
  if (typeof password !== "string" || password.length < PASSWORD_MIN_LENGTH) {
    return {
      valid: false,
      error: `Password must be at least ${PASSWORD_MIN_LENGTH} characters`,
    };
  }

  const byteLength = utf8Encoder.encode(password).length;
  if (byteLength > PASSWORD_MAX_BYTES) {
    return {
      valid: false,
      error: `Password must not exceed ${PASSWORD_MAX_BYTES} UTF-8 bytes`,
    };
  }

  return { valid: true };
}

/**
 * Canonicalizes a username to lowercase `[a-z0-9_]` (3-24 chars),
 * stripping leading `@` and rejecting reserved handles.
 */
export function canonicalizeUsername(raw: string): CanonicalizeResult<string> {
  if (typeof raw !== "string") {
    return { ok: false, error: "Username is required" };
  }

  const normalized = raw.trim().replace(/^@+/, "").toLowerCase();

  if (normalized.length < USERNAME_MIN_LENGTH || normalized.length > USERNAME_MAX_LENGTH) {
    return {
      ok: false,
      error: `Username must be ${USERNAME_MIN_LENGTH}-${USERNAME_MAX_LENGTH} characters`,
    };
  }

  if (!/^[a-z0-9_]+$/.test(normalized)) {
    return {
      ok: false,
      error: "Username may only contain lowercase letters, numbers, and underscores",
    };
  }

  if (RESERVED_USERNAMES.has(normalized)) {
    return { ok: false, error: "This username is reserved" };
  }

  return { ok: true, value: normalized };
}

/**
 * Canonicalizes a display name by stripping control characters,
 * collapsing whitespace, and enforcing 1-40 characters.
 */
export function canonicalizeDisplayName(raw: string): CanonicalizeResult<string> {
  if (typeof raw !== "string") {
    return { ok: false, error: "Display name is required" };
  }

  const cleaned = [...raw]
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .join("")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length < DISPLAY_NAME_MIN_LENGTH || cleaned.length > DISPLAY_NAME_MAX_LENGTH) {
    return {
      ok: false,
      error: `Display name must be ${DISPLAY_NAME_MIN_LENGTH}-${DISPLAY_NAME_MAX_LENGTH} characters`,
    };
  }

  return { ok: true, value: cleaned };
}

/**
 * Validates an avatar URL or curated preset identifier.
 */
export function validateAvatarUrl(
  raw: string | null | undefined,
): CanonicalizeResult<string | null> {
  if (raw === null || raw === undefined) {
    return { ok: true, value: null };
  }

  if (typeof raw !== "string") {
    return { ok: false, error: "Avatar URL must be a string" };
  }

  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return { ok: true, value: null };
  }

  if (trimmed.length > AVATAR_URL_MAX_LENGTH) {
    return { ok: false, error: `Avatar URL must not exceed ${AVATAR_URL_MAX_LENGTH} characters` };
  }

  if ((AVATAR_PRESETS as readonly string[]).includes(trimmed)) {
    return { ok: true, value: trimmed };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") {
      return { ok: false, error: "Avatar URL must use HTTPS" };
    }
    return { ok: true, value: trimmed };
  } catch {
    return { ok: false, error: "Avatar URL must be a valid HTTPS URL or preset" };
  }
}
