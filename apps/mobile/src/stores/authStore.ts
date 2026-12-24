import type { SkillTier } from "@esmash/shared";
import { sessionDeps, setAuthFailureHandler } from "../auth/session";
import { createAuthStore } from "./createAuthStore";

export interface DevPersona {
  supabaseAuthId: string;
  username: string;
  displayName: string;
  skillTier: SkillTier;
  label: string;
}

export const DEV_PERSONAS: DevPersona[] = [
  {
    supabaseAuthId: "dev-alice",
    username: "alice_qm",
    displayName: "Alice (Host QM)",
    skillTier: "ADVANCED",
    label: "Alice · 1450",
  },
  {
    supabaseAuthId: "dev-bob",
    username: "bob_smash",
    displayName: "Bob",
    skillTier: "INTERMEDIATE",
    label: "Bob · 1200",
  },
  {
    supabaseAuthId: "dev-chloe",
    username: "chloe_net",
    displayName: "Chloe",
    skillTier: "INTERMEDIATE",
    label: "Chloe · 1200",
  },
  {
    supabaseAuthId: "dev-dan",
    username: "dan_drop",
    displayName: "Dan",
    skillTier: "BEGINNER",
    label: "Dan · 1000",
  },
];

export const useAuthStore = createAuthStore(sessionDeps);

setAuthFailureHandler(() => {
  void useAuthStore.getState().signOut();
});
