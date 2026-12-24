export class ReleaseUmpireDto {
  lockToken?: string;
}

export class ScorePointDto {
  expectedSequence!: number;
  scoringTeam!: 1 | 2;
}

export class UndoPointDto {
  expectedSequence!: number;
}
