import { MatchType } from "@prisma/client";

export class GenerateUpNextDto {
  matchType?: MatchType;
}

export class OverrideUpNextDto {
  team1UserIds?: string[];
  team2UserIds?: string[];
  team1ParticipantIds?: string[];
  team2ParticipantIds?: string[];
  matchType?: MatchType;
}

export class BenchToggleDto {
  status!: "WAITING" | "BENCHED";
}
