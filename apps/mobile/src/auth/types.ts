import type { SkillTier } from "@esmash/shared";

export type AuthStatus =
  "initializing" | "signedOut" | "resolving" | "ready" | "needsOnboarding" | "unavailable";

export interface AuthIdentity {
  id?: string;
  email?: string;
  displayName?: string;
  avatarUrl?: string;
}

export interface AuthSessionInfo {
  accessToken: string;
  identity: AuthIdentity;
}

export interface OnboardingInput {
  username: string;
  displayName: string;
  skillTier: SkillTier;
  avatarUrl?: string;
}

export interface DevPersonaInput {
  supabaseAuthId: string;
  email?: string;
  username?: string;
  displayName?: string;
  skillTier?: SkillTier;
}

export interface ProfileSeed {
  displayName: string;
  avatarUrl: string;
}
