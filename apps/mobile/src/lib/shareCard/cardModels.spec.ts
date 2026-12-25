import type { ClubSessionRecap } from "@esmash/shared";
import {
  buildClubRecapShareViewModel,
  buildMatchVictoryShareViewModel,
  buildRivalryShareViewModel,
} from "./cardModels";
import {
  SHARE_CARD_HEIGHT,
  SHARE_CARD_WIDTH,
  getSafeContentBounds,
  getShareCardPreset,
} from "./presets";
import { renderShareCardCanvas, type Canvas2DContextLike } from "./webCanvasRenderer";

function createMockCanvasContext() {
  const filledRects: Array<{ x: number; y: number; w: number; h: number }> = [];
  const textDraws: Array<{ text: string; x: number; y: number }> = [];
  const clearedRects: Array<{ x: number; y: number; w: number; h: number }> = [];

  const ctx: Canvas2DContextLike = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    font: "",
    clearRect(x, y, w, h) {
      clearedRects.push({ x, y, w, h });
    },
    fillRect(x, y, w, h) {
      filledRects.push({ x, y, w, h });
    },
    strokeRect() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    quadraticCurveTo() {},
    closePath() {},
    fill() {},
    stroke() {},
    fillText(text, x, y) {
      textDraws.push({ text, x, y });
    },
    measureText(text) {
      return { width: text.length * 14 };
    },
  };

  return { ctx, filledRects, textDraws, clearedRects };
}

function makeRecap(overrides: Partial<ClubSessionRecap> = {}): ClubSessionRecap {
  return {
    room: {
      id: "room-1",
      name: "Friday Night Smash",
      code: "SMASH1",
      status: "ENDED",
      createdAt: "2026-12-25T10:00:00.000Z",
      endedAt: "2026-12-25T13:00:00.000Z",
      matchCount: 12,
      participantCount: 10,
    },
    topWinners: [
      {
        participantId: "p1",
        userId: "u1",
        displayName: "Alya",
        isGuest: false,
        wins: 5,
        losses: 1,
        gamesPlayed: 6,
      },
    ],
    ratingMovers: [
      {
        participantId: "p2",
        userId: "u2",
        displayName: "Bima",
        isGuest: false,
        delta: 28,
        ratingAfter: 1428,
      },
    ],
    notableUpsets: [
      {
        matchId: "m1",
        matchType: "DOUBLES",
        ratingGap: 145,
        winnerAvgRating: 1280,
        loserAvgRating: 1425,
        winners: ["Alya", "Citra"],
        losers: ["Dito", "Eka"],
        completedAt: "2026-12-25T12:30:00.000Z",
      },
    ],
    shareText: "Friday Night Smash recap",
    ...overrides,
  };
}

describe("buildMatchVictoryShareViewModel", () => {
  it("formats single-set victory with rating delta and court label", () => {
    const vm = buildMatchVictoryShareViewModel({
      matchId: "match-1",
      courtLabel: "Court 2",
      winningTeam: 1,
      sets: [{ setNumber: 1, team1Score: 21, team2Score: 17 }],
      ratingDelta: 18,
      ratingAfter: 1518,
      playerName: "Alya",
    });

    expect(vm.template).toBe("match-victory");
    expect(vm.contextBadge).toBe("MATCH VICTORY");
    expect(vm.formatLabel).toBe("SINGLE SET");
    expect(vm.winnerLabel).toBe("Team 1 Wins");
    expect(vm.courtLabel).toBe("Court 2");
    expect(vm.sets).toEqual([
      { setLabel: "SET 1", scoreLabel: "21 – 17", team1Score: 21, team2Score: 17 },
    ]);
    expect(vm.scoreSummary).toBe("21–17");
    expect(vm.ratingBadge).toBe("+18 ELO → 1518");
    expect(vm.filename).toBe("esmash-victory-court-2-match-1.png");
  });

  it("formats best-of-3 victory and handles missing rating delta", () => {
    const vm = buildMatchVictoryShareViewModel({
      matchId: "match-2",
      courtLabel: null,
      winningTeam: 2,
      sets: [
        { setNumber: 2, team1Score: 21, team2Score: 19 },
        { setNumber: 1, team1Score: 15, team2Score: 21 },
        { setNumber: 3, team1Score: 18, team2Score: 21 },
      ],
      ratingDelta: null,
      ratingAfter: null,
    });

    expect(vm.formatLabel).toBe("BEST OF 3");
    expect(vm.courtLabel).toBe("Court");
    expect(vm.winnerLabel).toBe("Team 2 Wins");
    expect(vm.sets.map((s) => s.setLabel)).toEqual(["SET 1", "SET 2", "SET 3"]);
    expect(vm.scoreSummary).toBe("15–21 · 21–19 · 18–21");
    expect(vm.ratingBadge).toBeNull();
  });
});

describe("buildRivalryShareViewModel", () => {
  it("formats leading, tied, and trailing H2H records", () => {
    const leading = buildRivalryShareViewModel({
      opponentName: "Rival One",
      playerName: "Alya",
      wins: 6,
      losses: 2,
      matchType: "DOUBLES",
    });
    expect(leading.template).toBe("rivalry");
    expect(leading.recordLabel).toBe("6W – 2L");
    expect(leading.statusTone).toBe("leading");
    expect(leading.leadBadge).toBe("YOU LEAD +4");
    expect(leading.winRate).toBe(75);
    expect(leading.matchTypeLabel).toBe("DOUBLES");

    const tied = buildRivalryShareViewModel({
      opponentName: "Rival Two",
      wins: 3,
      losses: 3,
      matchType: "SINGLES",
    });
    expect(tied.statusTone).toBe("tied");
    expect(tied.leadBadge).toBe("TIED 0");
    expect(tied.winRate).toBe(50);

    const trailing = buildRivalryShareViewModel({
      opponentName: "Rival Three",
      wins: 1,
      losses: 4,
      matchType: "SINGLES",
    });
    expect(trailing.statusTone).toBe("trailing");
    expect(trailing.leadBadge).toBe("TRAILS BY 3");
    expect(trailing.winRate).toBe(20);
  });

  it("handles 0-0 records safely", () => {
    const vm = buildRivalryShareViewModel({
      opponentName: " ",
      wins: -2,
      losses: 0,
      matchType: "singles",
    });
    expect(vm.opponentName).toBe("Opponent");
    expect(vm.wins).toBe(0);
    expect(vm.winRate).toBe(0);
    expect(vm.statusTone).toBe("tied");
  });
});

describe("buildClubRecapShareViewModel", () => {
  it("formats populated winners, rating movers, and notable upsets", () => {
    const vm = buildClubRecapShareViewModel({
      recap: makeRecap(),
      clubName: "Night Owls",
    });

    expect(vm.template).toBe("club-recap");
    expect(vm.contextBadge).toBe("CLUB RECAP");
    expect(vm.contextTitle).toBe("Night Owls · Friday Night Smash");
    expect(vm.matchCountLabel).toBe("12 MATCHES");
    expect(vm.topWinners).toEqual([{ name: "Alya", record: "5W–1L", isGuest: false }]);
    expect(vm.ratingMovers).toEqual([
      { name: "Bima", deltaLabel: "+28 → 1428", ratingAfter: 1428 },
    ]);
    expect(vm.notableUpsets).toEqual([
      { summary: "Alya & Citra def. Dito & Eka", gapLabel: "1280 vs 1425" },
    ]);
  });

  it("handles empty upset and mover lists cleanly", () => {
    const vm = buildClubRecapShareViewModel({
      recap: makeRecap({
        topWinners: [],
        ratingMovers: [],
        notableUpsets: [],
        shareText: "",
      }),
    });

    expect(vm.clubName).toBe("Club Session");
    expect(vm.topWinners).toEqual([]);
    expect(vm.ratingMovers).toEqual([]);
    expect(vm.notableUpsets).toEqual([]);
    expect(vm.shareMessage).toContain("Club Session · Friday Night Smash");
  });
});

describe("renderShareCardCanvas for all templates", () => {
  it("renders Match Victory, Rivalry, and Club Recap strictly inside safe zones and preserves sticker alpha", () => {
    const safe = getSafeContentBounds();
    const models = [
      buildMatchVictoryShareViewModel({
        matchId: "m1",
        courtLabel: "Court 1",
        winningTeam: 1,
        sets: [
          { setNumber: 1, team1Score: 21, team2Score: 18 },
          { setNumber: 2, team1Score: 21, team2Score: 16 },
        ],
        ratingDelta: 14,
        ratingAfter: 1414,
      }),
      buildRivalryShareViewModel({
        opponentName: "Ken",
        wins: 4,
        losses: 2,
        matchType: "DOUBLES",
      }),
      buildClubRecapShareViewModel({
        recap: makeRecap(),
        clubName: "Night Owls",
      }),
    ];

    for (const vm of models) {
      const poster = createMockCanvasContext();
      renderShareCardCanvas(poster.ctx, vm, getShareCardPreset("light-poster"), true);
      expect(
        poster.filledRects.some(
          (r) => r.x === 0 && r.y === 0 && r.w === SHARE_CARD_WIDTH && r.h === SHARE_CARD_HEIGHT,
        ),
      ).toBe(true);
      for (const draw of poster.textDraws) {
        expect(draw.x).toBeGreaterThanOrEqual(safe.x);
        expect(draw.x).toBeLessThanOrEqual(safe.right);
        expect(draw.y).toBeGreaterThanOrEqual(safe.y);
        expect(draw.y).toBeLessThanOrEqual(safe.bottom);
      }

      const sticker = createMockCanvasContext();
      renderShareCardCanvas(sticker.ctx, vm, getShareCardPreset("sticker-dark"), false);
      expect(
        sticker.filledRects.some(
          (r) => r.x === 0 && r.y === 0 && r.w === SHARE_CARD_WIDTH && r.h === SHARE_CARD_HEIGHT,
        ),
      ).toBe(false);
    }
  });
});
