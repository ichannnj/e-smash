import type { RefObject } from "react";
import { Platform, Share, type View } from "react-native";
import * as MediaLibrary from "expo-media-library";
import * as Sharing from "expo-sharing";
import { captureRef } from "react-native-view-shot";
import { createWebExportDeps, type ExportPlatformDeps } from "./exportShareCard";
import { SHARE_CARD_HEIGHT, SHARE_CARD_WIDTH } from "./presets";

export const nativeExportDeps: ExportPlatformDeps = {
  ...createWebExportDeps(Platform.OS),
  captureNativeView: (ref: RefObject<View | null>) =>
    captureRef(ref, {
      format: "png",
      quality: 1,
      result: "tmpfile",
      width: SHARE_CARD_WIDTH,
      height: SHARE_CARD_HEIGHT,
    }),
  isSharingAvailable: () => Sharing.isAvailableAsync(),
  shareNativeFile: (uri, dialogTitle) =>
    Sharing.shareAsync(uri, { mimeType: "image/png", dialogTitle, UTI: "public.png" }),
  shareNativeText: async (message, url) => {
    await Share.share({ message, url });
  },
  requestMediaPermission: async () => {
    const { status } = await MediaLibrary.requestPermissionsAsync(true);
    return status === "granted";
  },
  saveUriToMediaLibrary: (uri) => MediaLibrary.saveToLibraryAsync(uri),
};
