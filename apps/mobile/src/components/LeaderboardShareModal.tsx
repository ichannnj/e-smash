import { useMemo, useRef, useState } from "react";
import { Platform, Pressable, Switch, Text, View } from "react-native";
import { Download, Share2 } from "lucide-react-native";
import { AppButton, appButtonTextClass } from "./ui/AppButton";
import { BottomSheetModal } from "./ui/BottomSheetModal";
import { ShareCardPoster } from "./share/ShareCardPoster";
import { usePendingAction } from "../lib/actionLock";
import { useThemeColors } from "../lib/theme";
import { exportShareCard, saveShareCardToPhotos } from "../lib/shareCard/exportShareCard";
import { nativeExportDeps } from "../lib/shareCard/nativeExportDeps";
import { buildLeaderboardShareViewModel } from "../lib/shareCard/leaderboardModel";
import {
  SHARE_CARD_HEIGHT,
  SHARE_CARD_PRESETS,
  SHARE_CARD_WIDTH,
  getShareCardPreset,
} from "../lib/shareCard/presets";
import type { LeaderboardShareKind, ShareCardPresetId } from "../lib/shareCard/types";

interface LeaderboardShareModalProps {
  visible: boolean;
  onClose: () => void;
  kind: LeaderboardShareKind;
  title: string;
  playerName: string;
  rank: number | null;
  rating: number;
  subtitle: string;
  isGuest?: boolean;
}

const PREVIEW_WIDTH = 180;
const PREVIEW_HEIGHT = 320;
const PREVIEW_SCALE = PREVIEW_WIDTH / SHARE_CARD_WIDTH;

export function LeaderboardShareModal({
  visible,
  onClose,
  kind,
  title,
  playerName,
  rank,
  rating,
  subtitle,
  isGuest = false,
}: LeaderboardShareModalProps) {
  const colors = useThemeColors();
  const { isPending, run } = usePendingAction();
  const captureRef = useRef<View | null>(null);
  const [presetId, setPresetId] = useState<ShareCardPresetId>("dark-poster");
  const [showQr, setShowQr] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const preset = useMemo(() => getShareCardPreset(presetId), [presetId]);
  const viewModel = useMemo(
    () =>
      buildLeaderboardShareViewModel({
        kind,
        contextTitle: title,
        playerName,
        rank,
        rating,
        subtitle,
        isGuest,
      }),
    [isGuest, kind, playerName, rank, rating, subtitle, title],
  );

  const handleShare = () => {
    setStatusMessage(null);
    void run("share", async () => {
      try {
        const result = await exportShareCard(
          {
            viewRef: captureRef,
            viewModel,
            preset,
            showQr,
          },
          nativeExportDeps,
        );
        if (result.method === "web-download") {
          setStatusMessage("Downloaded 1080×1920 PNG.");
        }
      } catch {
        setStatusMessage("Could not share right now. Try saving the PNG instead.");
      }
    });
  };

  const handleSave = () => {
    setStatusMessage(null);
    void run("save", async () => {
      try {
        const result = await saveShareCardToPhotos(
          {
            viewRef: captureRef,
            viewModel,
            preset,
            showQr,
          },
          nativeExportDeps,
        );
        if (result.saved) {
          setStatusMessage(
            result.reason === "web-downloaded" ? "Downloaded 1080×1920 PNG." : "Saved to Photos.",
          );
        } else if (result.reason === "permission-denied") {
          setStatusMessage("Photo library permission is required to save images.");
        } else {
          setStatusMessage("Unable to save image on this device.");
        }
      } catch {
        setStatusMessage("Could not save image right now.");
      }
    });
  };

  const busy = isPending("share") || isPending("save");

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      busy={busy}
      eyebrow="Share Card · 9:16 Story"
      title={viewModel.contextTitle}
      closeLabel="Close ranking share"
    >
      <View className="items-center">
        <View
          style={{ width: PREVIEW_WIDTH, height: PREVIEW_HEIGHT }}
          className={`overflow-hidden rounded-2xl border border-court-border ${
            preset.isTransparent ? "bg-court-bg" : ""
          }`}
        >
          {preset.isTransparent ? (
            <View
              pointerEvents="none"
              className="absolute inset-0 items-center justify-center opacity-25"
            >
              <Text className="text-[10px] font-bold uppercase tracking-widest text-court-muted">
                Transparent Alpha
              </Text>
            </View>
          ) : null}
          <View
            pointerEvents="none"
            style={{
              width: SHARE_CARD_WIDTH,
              height: SHARE_CARD_HEIGHT,
              transform: [
                { translateX: -(SHARE_CARD_WIDTH * (1 - PREVIEW_SCALE)) / 2 },
                { translateY: -(SHARE_CARD_HEIGHT * (1 - PREVIEW_SCALE)) / 2 },
                { scale: PREVIEW_SCALE },
              ],
            }}
          >
            <ShareCardPoster viewModel={viewModel} preset={preset} showQr={showQr} />
          </View>
        </View>
      </View>

      <View className="gap-2">
        <Text className="text-[11px] font-bold uppercase tracking-widest text-court-subtle">
          Style Preset
        </Text>
        <View className="flex-row flex-wrap gap-2">
          {SHARE_CARD_PRESETS.map((item) => {
            const selected = item.id === presetId;
            return (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => {
                  setPresetId(item.id);
                  setStatusMessage(null);
                }}
                className={`min-h-[44px] flex-1 basis-[46%] items-center justify-center rounded-xl border px-3 py-2 active:opacity-80 ${
                  selected
                    ? "border-court-accent bg-court-surface-accent"
                    : "border-court-border bg-court-bg"
                }`}
              >
                <Text
                  numberOfLines={1}
                  className={`text-xs font-bold ${
                    selected ? "text-court-accent" : "text-court-muted"
                  }`}
                >
                  {item.shortLabel}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View className="min-h-[44px] flex-row items-center justify-between rounded-xl border border-court-border bg-court-bg px-3.5 py-2">
        <View className="flex-1 pr-3">
          <Text className="text-xs font-bold text-court-ink">esmash.app QR Watermark</Text>
          <Text className="text-[11px] text-court-muted">
            Offline QR badge inside Story safe zones
          </Text>
        </View>
        <Switch
          accessibilityLabel="Toggle esmash.app QR watermark"
          value={showQr}
          onValueChange={setShowQr}
          trackColor={{ false: colors.border, true: colors.primary }}
          thumbColor={colors.surface}
        />
      </View>

      {statusMessage ? (
        <Text
          accessibilityLiveRegion="polite"
          className="text-center text-xs font-semibold text-court-primary"
        >
          {statusMessage}
        </Text>
      ) : null}

      <View className="gap-2.5">
        <AppButton
          loading={isPending("share")}
          loadingText="Preparing 1080×1920..."
          onPress={handleShare}
        >
          <View className="flex-row items-center gap-2">
            <Share2 size={16} color={colors.onCta} />
            <Text className={`text-sm font-bold ${appButtonTextClass.primary}`}>
              {Platform.OS === "web" ? "Share or Download PNG" : "Share to Stories"}
            </Text>
          </View>
        </AppButton>

        <AppButton
          variant="secondary"
          loading={isPending("save")}
          loadingText="Saving..."
          onPress={handleSave}
        >
          <View className="flex-row items-center gap-2">
            <Download size={16} color={colors.ink} />
            <Text className={`text-sm font-semibold ${appButtonTextClass.secondary}`}>
              {Platform.OS === "web" ? "Download 1080×1920 PNG" : "Save to Photos"}
            </Text>
          </View>
        </AppButton>
      </View>

      {visible && Platform.OS !== "web" ? (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: -9999,
            top: 0,
            width: SHARE_CARD_WIDTH,
            height: SHARE_CARD_HEIGHT,
          }}
        >
          <ShareCardPoster ref={captureRef} viewModel={viewModel} preset={preset} showQr={showQr} />
        </View>
      ) : null}
    </BottomSheetModal>
  );
}
