import type { RefObject } from "react";
import type { View } from "react-native";
import { exportShareCard, saveShareCardToPhotos, type ExportPlatformDeps } from "./exportShareCard";
import { buildLeaderboardShareViewModel } from "./leaderboardModel";
import { getAppHostLabel, getAppUrl } from "../env";
import {
  SHARE_CARD_HEIGHT,
  SHARE_CARD_PRESETS,
  SHARE_CARD_SAFE_ZONE,
  SHARE_CARD_WIDTH,
  getSafeContentBounds,
  getShareCardPreset,
} from "./presets";
import { generateQrMatrix } from "./qrMatrix";
import { renderLeaderboardShareCanvas, type Canvas2DContextLike } from "./webCanvasRenderer";

function createMockCanvasContext() {
  const filledRects: Array<{ x: number; y: number; w: number; h: number; fillStyle: unknown }> = [];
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
      filledRects.push({ x, y, w, h, fillStyle: ctx.fillStyle });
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

function createDeps(overrides: Partial<ExportPlatformDeps> = {}): ExportPlatformDeps {
  return {
    platformOs: "ios",
    captureNativeView: jest.fn().mockResolvedValue("file:///tmp/share-card.png"),
    isSharingAvailable: jest.fn().mockResolvedValue(true),
    shareNativeFile: jest.fn().mockResolvedValue(undefined),
    shareNativeText: jest.fn().mockResolvedValue(undefined),
    requestMediaPermission: jest.fn().mockResolvedValue(true),
    saveUriToMediaLibrary: jest.fn().mockResolvedValue(undefined),
    renderWebBlob: jest.fn().mockResolvedValue({ size: 3, type: "image/png" } as unknown as Blob),
    webShareFile: jest.fn().mockResolvedValue(true),
    webDownloadBlob: jest.fn(),
    ...overrides,
  };
}

describe("buildLeaderboardShareViewModel", () => {
  it("formats ranked weekly players", () => {
    const vm = buildLeaderboardShareViewModel({
      kind: "weekly",
      contextTitle: "Weekly Global · DEC 21–27",
      playerName: "Lee Chong Wei",
      rank: 1,
      rating: 1642.4,
      subtitle: "14 wins",
    });

    expect(vm.rankLabel).toBe("#1");
    expect(vm.isRanked).toBe(true);
    expect(vm.isGuest).toBe(false);
    expect(vm.guestBadge).toBeNull();
    expect(vm.contextBadge).toBe("WEEKLY GLOBAL");
    expect(vm.ratingLabel).toBe("1642 ELO");
    expect(vm.recordSummary).toBe("14 wins");
    expect(vm.filename).toBe("esmash-weekly-rank-1-lee-chong-wei.png");
  });

  it("formats unranked club players safely", () => {
    const vm = buildLeaderboardShareViewModel({
      kind: "club",
      contextTitle: "Club · Night Owls",
      playerName: "   ",
      rank: null,
      rating: -50,
      subtitle: "",
    });

    expect(vm.rankLabel).toBe("UNRANKED");
    expect(vm.isRanked).toBe(false);
    expect(vm.playerName).toBe("ESmash Player");
    expect(vm.rating).toBe(0);
    expect(vm.contextBadge).toBe("CLUB STANDING");
    expect(vm.recordSummary).toBe("ESmash Competitor");
  });

  it("formats guest session players with a GUEST badge", () => {
    const vm = buildLeaderboardShareViewModel({
      kind: "session",
      contextTitle: "Session Live · Court 1",
      playerName: "Guest Alex",
      rank: 3,
      rating: 1200,
      subtitle: "2W · 1L · 3 games",
      isGuest: true,
    });

    expect(vm.rankLabel).toBe("#3");
    expect(vm.isGuest).toBe(true);
    expect(vm.guestBadge).toBe("GUEST");
    expect(vm.contextBadge).toBe("SESSION LIVE");
  });
});

describe("presets, safe zones, and offline QR", () => {
  it("exposes all 4 presets with correct transparency flags", () => {
    expect(SHARE_CARD_PRESETS.map((p) => p.id)).toEqual([
      "dark-poster",
      "light-poster",
      "sticker-light",
      "sticker-dark",
    ]);
    expect(getShareCardPreset("dark-poster").isTransparent).toBe(false);
    expect(getShareCardPreset("light-poster").isTransparent).toBe(false);
    expect(getShareCardPreset("sticker-light").isTransparent).toBe(true);
    expect(getShareCardPreset("sticker-dark").isTransparent).toBe(true);
  });

  it("enforces IG/FB 9:16 safe zones (>=14% top, >=6% sides, >=20% bottom)", () => {
    expect(SHARE_CARD_WIDTH).toBe(1080);
    expect(SHARE_CARD_HEIGHT).toBe(1920);
    expect(SHARE_CARD_SAFE_ZONE.top / SHARE_CARD_HEIGHT).toBeGreaterThanOrEqual(0.14);
    expect(SHARE_CARD_SAFE_ZONE.left / SHARE_CARD_WIDTH).toBeGreaterThanOrEqual(0.06);
    expect(SHARE_CARD_SAFE_ZONE.right / SHARE_CARD_WIDTH).toBeGreaterThanOrEqual(0.06);
    expect(SHARE_CARD_SAFE_ZONE.bottom / SHARE_CARD_HEIGHT).toBeGreaterThanOrEqual(0.2);
  });

  it("generates a deterministic offline QR matrix without network calls", () => {
    const qr = generateQrMatrix(getAppUrl());
    expect(qr.size).toBeGreaterThanOrEqual(21);
    expect(qr.modules).toHaveLength(qr.size);
    expect(qr.modules.some((row) => row.some(Boolean))).toBe(true);
  });

  it("renders all text strictly inside safe zones and preserves alpha for stickers", () => {
    const vm = buildLeaderboardShareViewModel({
      kind: "weekly",
      contextTitle: "Weekly Global",
      playerName: "Lin Dan",
      rank: 2,
      rating: 1580,
      subtitle: "10 wins",
    });
    const safe = getSafeContentBounds();

    const posterCanvas = createMockCanvasContext();
    renderLeaderboardShareCanvas(posterCanvas.ctx, vm, getShareCardPreset("dark-poster"), true);
    expect(
      posterCanvas.filledRects.some(
        (r) => r.x === 0 && r.y === 0 && r.w === SHARE_CARD_WIDTH && r.h === SHARE_CARD_HEIGHT,
      ),
    ).toBe(true);
    for (const draw of posterCanvas.textDraws) {
      expect(draw.x).toBeGreaterThanOrEqual(safe.x);
      expect(draw.x).toBeLessThanOrEqual(safe.right);
      expect(draw.y).toBeGreaterThanOrEqual(safe.y);
      expect(draw.y).toBeLessThanOrEqual(safe.bottom);
    }

    const stickerCanvas = createMockCanvasContext();
    renderLeaderboardShareCanvas(stickerCanvas.ctx, vm, getShareCardPreset("sticker-light"), false);
    expect(stickerCanvas.clearedRects).toEqual([
      { x: 0, y: 0, w: SHARE_CARD_WIDTH, h: SHARE_CARD_HEIGHT },
    ]);
    expect(
      stickerCanvas.filledRects.some(
        (r) => r.x === 0 && r.y === 0 && r.w === SHARE_CARD_WIDTH && r.h === SHARE_CARD_HEIGHT,
      ),
    ).toBe(false);
    expect(stickerCanvas.textDraws.some((d) => d.text === getAppHostLabel())).toBe(false);
  });
});

describe("exportShareCard & saveShareCardToPhotos", () => {
  const viewRef = { current: null } as RefObject<View | null>;
  const viewModel = buildLeaderboardShareViewModel({
    kind: "weekly",
    contextTitle: "Weekly Global",
    playerName: "Test Player",
    rank: 1,
    rating: 1500,
    subtitle: "8 wins",
  });
  const preset = getShareCardPreset("dark-poster");

  it("uses expo-sharing on native when available and falls back to Share.share", async () => {
    const sharingDeps = createDeps({ platformOs: "ios", isSharingAvailable: async () => true });
    await expect(
      exportShareCard({ viewRef, viewModel, preset, showQr: true }, sharingDeps),
    ).resolves.toEqual({
      method: "native-sharing",
    });
    expect(sharingDeps.shareNativeFile).toHaveBeenCalledTimes(1);

    const fallbackDeps = createDeps({
      platformOs: "android",
      isSharingAvailable: async () => false,
    });
    await expect(
      exportShareCard({ viewRef, viewModel, preset, showQr: true }, fallbackDeps),
    ).resolves.toEqual({
      method: "native-share",
    });
    expect(fallbackDeps.shareNativeText).toHaveBeenCalledTimes(1);
  });

  it("uses Web Share API when available and falls back to PNG download", async () => {
    const originalFile = globalThis.File;
    if (typeof originalFile === "undefined") {
      (globalThis as { File?: unknown }).File = class MockFile {
        constructor(
          public parts: unknown[],
          public name: string,
        ) {}
      };
    }

    try {
      const webShareDeps = createDeps({
        platformOs: "web",
        webShareFile: jest.fn().mockResolvedValue(true),
      });
      await expect(
        exportShareCard({ viewRef, viewModel, preset, showQr: true }, webShareDeps),
      ).resolves.toEqual({
        method: "web-share",
      });

      const downloadDeps = createDeps({
        platformOs: "web",
        webShareFile: jest.fn().mockResolvedValue(false),
      });
      await expect(
        exportShareCard({ viewRef, viewModel, preset, showQr: true }, downloadDeps),
      ).resolves.toEqual({
        method: "web-download",
      });
      expect(downloadDeps.webDownloadBlob).toHaveBeenCalledTimes(1);

      const abortErr = new Error("User cancelled");
      abortErr.name = "AbortError";
      const abortDeps = createDeps({
        platformOs: "web",
        webShareFile: jest.fn().mockRejectedValue(abortErr),
      });
      await expect(
        exportShareCard({ viewRef, viewModel, preset, showQr: true }, abortDeps),
      ).resolves.toEqual({
        method: "cancelled",
      });
      expect(abortDeps.webDownloadBlob).not.toHaveBeenCalled();
    } finally {
      if (typeof originalFile === "undefined") {
        delete (globalThis as { File?: unknown }).File;
      }
    }
  });

  it("handles Save to Photos permissions and web download fallback", async () => {
    const grantedDeps = createDeps({ platformOs: "ios" });
    await expect(
      saveShareCardToPhotos({ viewRef, viewModel, preset, showQr: true }, grantedDeps),
    ).resolves.toEqual({
      saved: true,
    });
    expect(grantedDeps.saveUriToMediaLibrary).toHaveBeenCalledTimes(1);

    const deniedDeps = createDeps({
      platformOs: "ios",
      requestMediaPermission: jest.fn().mockResolvedValue(false),
    });
    await expect(
      saveShareCardToPhotos({ viewRef, viewModel, preset, showQr: true }, deniedDeps),
    ).resolves.toEqual({
      saved: false,
      reason: "permission-denied",
    });

    const webDeps = createDeps({ platformOs: "web" });
    await expect(
      saveShareCardToPhotos({ viewRef, viewModel, preset, showQr: true }, webDeps),
    ).resolves.toEqual({
      saved: true,
      reason: "web-downloaded",
    });
  });
});
