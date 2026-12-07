export const BWF_RULES = {
  SINGLE_SET_21: { targetPoints: 21, capPoints: 30, setsToWin: 1, winByTwo: true },
  SINGLE_SET_30: { targetPoints: 30, capPoints: 30, setsToWin: 1, winByTwo: false },
  BWF_BEST_OF_3: { targetPoints: 21, capPoints: 30, setsToWin: 2, winByTwo: true },
} as const;

export const SEED_RATING_BY_TIER = {
  BEGINNER: 1000,
  INTERMEDIATE: 1250,
  ADVANCED: 1550,
  PRO: 1850,
} as const;

export type MatchFormatKey = keyof typeof BWF_RULES;
export type SkillTierKey = keyof typeof SEED_RATING_BY_TIER;
