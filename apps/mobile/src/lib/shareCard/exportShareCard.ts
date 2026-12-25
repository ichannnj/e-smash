import type { RefObject } from "react";
import type { View } from "react-native";
import { SHARE_CARD_HEIGHT, SHARE_CARD_WIDTH } from "./presets";
import { renderLeaderboardShareCanvas, type Canvas2DContextLike } from "./webCanvasRenderer";
import type { LeaderboardShareViewModel, ShareCardPreset } from "./types";

export interface ExportShareCardResult {
  method: "web-share" | "web-download" | "native-sharing" | "native-share" | "cancelled";
}

export interface SaveToPhotosResult {
  saved: boolean;
  reason?: "permission-denied" | "web-downloaded" | "unavailable";
}

export interface ExportPlatformDeps {
  platformOs: string;
  captureNativeView: (ref: RefObject<View | null>) => Promise<string>;
  isSharingAvailable: () => Promise<boolean>;
  shareNativeFile: (uri: string, dialogTitle: string) => Promise<void>;
  shareNativeText: (message: string, url?: string) => Promise<void>;
  requestMediaPermission: () => Promise<boolean>;
  saveUriToMediaLibrary: (uri: string) => Promise<void>;
  renderWebBlob: (
    viewModel: LeaderboardShareViewModel,
    preset: ShareCardPreset,
    showQr: boolean,
  ) => Promise<Blob | null>;
  webShareFile: (file: File, title: string, text: string) => Promise<boolean>;
  webDownloadBlob: (blob: Blob, filename: string) => void;
}

interface WebCanvasLike {
  width: number;
  height: number;
  getContext: (type: "2d") => Canvas2DContextLike | null;
  toBlob: (callback: (blob: Blob | null) => void, type?: string) => void;
}

interface WebAnchorLike {
  href: string;
  download: string;
  click: () => void;
}

interface WebDocumentLike {
  createElement: (tag: string) => WebCanvasLike & WebAnchorLike;
}

interface WebNavigatorLike {
  share?: (data: { files?: File[]; title?: string; text?: string }) => Promise<void>;
  canShare?: (data: { files?: File[] }) => boolean;
}

async function renderWebPngBlob(
  viewModel: LeaderboardShareViewModel,
  preset: ShareCardPreset,
  showQr: boolean,
): Promise<Blob | null> {
  const doc = (globalThis as { document?: WebDocumentLike }).document;
  if (!doc) return null;

  const canvas = doc.createElement("canvas");
  canvas.width = SHARE_CARD_WIDTH;
  canvas.height = SHARE_CARD_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  renderLeaderboardShareCanvas(ctx, viewModel, preset, showQr);

  return new Promise<Blob | null>((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/png");
  });
}

function triggerWebDownload(blob: Blob, filename: string): void {
  const doc = (globalThis as { document?: WebDocumentLike }).document;
  const urlApi = (globalThis as { URL?: typeof URL }).URL;
  if (!doc || !urlApi) return;

  const objectUrl = urlApi.createObjectURL(blob);
  const link = doc.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  link.click();
  setTimeout(() => urlApi.revokeObjectURL(objectUrl), 1000);
}

async function tryWebShareFile(file: File, title: string, text: string): Promise<boolean> {
  const nav = (globalThis as { navigator?: WebNavigatorLike }).navigator;
  if (!nav || typeof nav.share !== "function") return false;
  if (typeof nav.canShare === "function" && !nav.canShare({ files: [file] })) {
    return false;
  }
  await nav.share({ files: [file], title, text });
  return true;
}

export function createWebExportDeps(
  platformOs = "web",
): Pick<ExportPlatformDeps, "platformOs" | "renderWebBlob" | "webShareFile" | "webDownloadBlob"> {
  return {
    platformOs,
    renderWebBlob: renderWebPngBlob,
    webShareFile: tryWebShareFile,
    webDownloadBlob: triggerWebDownload,
  };
}

function isAbortError(err: unknown): boolean {
  return err instanceof Error && err.name === "AbortError";
}

export async function exportShareCard(
  params: {
    viewRef: RefObject<View | null>;
    viewModel: LeaderboardShareViewModel;
    preset: ShareCardPreset;
    showQr: boolean;
  },
  deps: ExportPlatformDeps,
): Promise<ExportShareCardResult> {
  const { viewRef, viewModel, preset, showQr } = params;

  if (deps.platformOs === "web") {
    const blob = await deps.renderWebBlob(viewModel, preset, showQr);
    if (!blob) return { method: "cancelled" };

    if (typeof File !== "undefined") {
      const file = new File([blob], viewModel.filename, {
        type: "image/png",
        lastModified: Date.now(),
      });
      try {
        const shared = await deps.webShareFile(
          file,
          viewModel.contextTitle,
          viewModel.shareMessage,
        );
        if (shared) return { method: "web-share" };
      } catch (err) {
        if (isAbortError(err)) return { method: "cancelled" };
      }
    }

    deps.webDownloadBlob(blob, viewModel.filename);
    return { method: "web-download" };
  }

  const uri = await deps.captureNativeView(viewRef);
  if (await deps.isSharingAvailable()) {
    await deps.shareNativeFile(uri, `Share ${viewModel.contextTitle}`);
    return { method: "native-sharing" };
  }

  await deps.shareNativeText(viewModel.shareMessage, uri);
  return { method: "native-share" };
}

export async function saveShareCardToPhotos(
  params: {
    viewRef: RefObject<View | null>;
    viewModel: LeaderboardShareViewModel;
    preset: ShareCardPreset;
    showQr: boolean;
  },
  deps: ExportPlatformDeps,
): Promise<SaveToPhotosResult> {
  const { viewRef, viewModel, preset, showQr } = params;

  if (deps.platformOs === "web") {
    const blob = await deps.renderWebBlob(viewModel, preset, showQr);
    if (!blob) return { saved: false, reason: "unavailable" };
    deps.webDownloadBlob(blob, viewModel.filename);
    return { saved: true, reason: "web-downloaded" };
  }

  const granted = await deps.requestMediaPermission();
  if (!granted) {
    return { saved: false, reason: "permission-denied" };
  }

  const uri = await deps.captureNativeView(viewRef);
  await deps.saveUriToMediaLibrary(uri);
  return { saved: true };
}
