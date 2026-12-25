import { createWebExportDeps, type ExportPlatformDeps } from "./exportShareCard";

export const nativeExportDeps: ExportPlatformDeps = {
  ...createWebExportDeps("web"),
  captureNativeView: () => Promise.reject(new Error("Native view capture is unavailable on web.")),
  isSharingAvailable: () => Promise.resolve(false),
  shareNativeFile: () => Promise.resolve(),
  shareNativeText: () => Promise.resolve(),
  requestMediaPermission: () => Promise.resolve(false),
  saveUriToMediaLibrary: () => Promise.resolve(),
};
