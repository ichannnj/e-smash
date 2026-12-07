import { create } from "zustand";
import type { SkillTier, UserProfile } from "@esmash/shared";
import { apiFetch, setAuthTokenGetter } from "../lib/api";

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

interface AuthState {
  accessToken: string | null;
  user: UserProfile | null;
  needsOnboarding: boolean;
  isLoading: boolean;
  signInDev: (persona: DevPersona) => Promise<void>;
  refreshMe: () => Promise<void>;
  onboard: (input: {
    username: string;
    displayName: string;
    skillTier: SkillTier;
  }) => Promise<void>;
  signOut: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => {
  setAuthTokenGetter(() => get().accessToken);

  return {
    accessToken: null,
    user: null,
    needsOnboarding: false,
    isLoading: false,

    signInDev: async (persona) => {
      set({ isLoading: true });
      try {
        const { accessToken } = await apiFetch<{ accessToken: string }>("/auth/dev-token", {
          method: "POST",
          body: JSON.stringify(persona),
        });
        set({ accessToken });
        await get().refreshMe();
      } finally {
        set({ isLoading: false });
      }
    },

    refreshMe: async () => {
      try {
        const user = await apiFetch<UserProfile>("/auth/me");
        set({ user, needsOnboarding: false });
      } catch {
        set({ user: null, needsOnboarding: true });
      }
    },

    onboard: async (input) => {
      const user = await apiFetch<UserProfile>("/auth/onboarding", {
        method: "POST",
        body: JSON.stringify(input),
      });
      set({ user, needsOnboarding: false });
    },

    signOut: () => {
      set({ accessToken: null, user: null, needsOnboarding: false });
    },
  };
});
