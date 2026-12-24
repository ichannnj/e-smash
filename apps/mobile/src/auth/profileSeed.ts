import type { AuthIdentity, ProfileSeed } from "./types";

export function profileSeedFromIdentity(identity: AuthIdentity | null | undefined): ProfileSeed {
  return {
    displayName: identity?.displayName?.trim() ?? "",
    avatarUrl: identity?.avatarUrl?.trim() ?? "",
  };
}
