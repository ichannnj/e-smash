import { useEffect, useState } from "react";
import { Image, Platform, Share, Text, View } from "react-native";
import { AppButton } from "./ui/AppButton";
import { BottomSheetModal } from "./ui/BottomSheetModal";
import { Skeleton } from "./ui/Skeleton";
import { usePendingAction } from "../lib/actionLock";
import { useThemeColors } from "../lib/theme";

interface LeaderboardShareModalProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  playerName: string;
  rank: number | null;
  rating: number;
  subtitle: string;
}

const WEBSITE_URL = "https://esmash.app";

export function LeaderboardShareModal({
  visible,
  onClose,
  title,
  playerName,
  rank,
  rating,
  subtitle,
}: LeaderboardShareModalProps) {
  const colors = useThemeColors();
  const { isPending, run } = usePendingAction();
  const [qrStatus, setQrStatus] = useState<"loading" | "loaded" | "error">("loading");
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(WEBSITE_URL)}`;

  useEffect(() => {
    if (visible) setQrStatus("loading");
  }, [visible, qrUrl]);

  const handleDownloadOrShare = async () => {
    const doc = (
      globalThis as {
        document?: {
          createElement: (tag: string) => {
            width: number;
            height: number;
            getContext: (type: string) => {
              fillStyle: string;
              strokeStyle: string;
              lineWidth: number;
              font: string;
              fillRect: (x: number, y: number, w: number, h: number) => void;
              strokeRect: (x: number, y: number, w: number, h: number) => void;
              fillText: (text: string, x: number, y: number) => void;
            } | null;
            toDataURL: (type: string) => string;
            download: string;
            href: string;
            click: () => void;
          };
        };
      }
    ).document;
    if (Platform.OS === "web" && doc) {
      const canvas = doc.createElement("canvas");
      canvas.width = 720;
      canvas.height = 420;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = colors.bg;
        ctx.fillRect(0, 0, 720, 420);
        ctx.strokeStyle = colors.primary;
        ctx.lineWidth = 4;
        ctx.strokeRect(16, 16, 688, 388);

        ctx.fillStyle = colors.primary;
        ctx.font = "bold 20px sans-serif";
        ctx.fillText("ESMASH RANKING", 44, 68);

        ctx.fillStyle = colors.muted;
        ctx.font = "18px sans-serif";
        ctx.fillText(title, 44, 98);

        ctx.fillStyle = colors.ink;
        ctx.font = "bold 44px sans-serif";
        ctx.fillText(rank ? `#${rank} ${playerName}` : playerName, 44, 175);

        ctx.fillStyle = colors.primary;
        ctx.font = "bold 32px sans-serif";
        ctx.fillText(`${rating} ELO`, 44, 228);

        ctx.fillStyle = colors.muted;
        ctx.font = "20px sans-serif";
        ctx.fillText(subtitle, 44, 268);

        ctx.fillStyle = colors.subtle;
        ctx.font = "16px sans-serif";
        ctx.fillText(WEBSITE_URL, 44, 368);

        const link = doc.createElement("a");
        link.download = `esmash-rank-${rank ?? "player"}.png`;
        link.href = canvas.toDataURL("image/png");
        link.click();
      }
      return;
    }

    await Share.share({
      message: `${playerName} is ${rank ? `#${rank} ` : ""}on ESmash (${rating} ELO · ${subtitle}) — ${WEBSITE_URL}`,
    });
  };

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      busy={isPending("share")}
      eyebrow="ESmash Ranking"
      closeLabel="Close ranking share"
    >
      <Text accessibilityRole="header" className="text-xs text-court-muted">
        {title}
      </Text>

      <View className="flex-row items-center justify-between gap-4 rounded-2xl border border-court-border bg-court-bg p-4">
        <View className="flex-1 gap-1">
          <Text className="text-2xl font-black text-court-ink">
            {rank ? `#${rank}` : "Unranked"}
          </Text>
          <Text className="text-base font-bold text-court-ink" numberOfLines={2}>
            {playerName}
          </Text>
          <Text className="text-sm font-bold text-court-primary">{rating} ELO</Text>
          <Text className="text-xs text-court-muted">{subtitle}</Text>
        </View>
        <View className="items-center gap-1 rounded-xl bg-white p-2">
          <View className="h-[88px] w-[88px] overflow-hidden rounded-lg bg-white">
            {qrStatus === "error" ? (
              <View
                accessibilityRole="alert"
                accessibilityLabel="QR code unavailable"
                accessibilityLiveRegion="polite"
                className="h-full w-full items-center justify-center border border-dashed border-slate-300 px-1"
              >
                <Text className="text-center text-[10px] font-bold leading-3 text-slate-900">
                  QR unavailable
                </Text>
                <Text className="mt-1 text-center text-[8px] leading-3 text-slate-600">
                  esmash.app
                </Text>
              </View>
            ) : (
              <>
                <Image
                  source={{ uri: qrUrl }}
                  onLoad={() => setQrStatus("loaded")}
                  onError={() => setQrStatus("error")}
                  accessibilityLabel="ESmash QR code"
                  style={{
                    width: 88,
                    height: 88,
                    opacity: qrStatus === "loading" ? 0 : 1,
                  }}
                />
                {qrStatus === "loading" ? (
                  <View className="absolute inset-0 items-center justify-center">
                    <Skeleton className="h-[72px] w-[72px]" />
                  </View>
                ) : null}
              </>
            )}
          </View>
          <Text className="text-[9px] font-bold text-court-surface">esmash.app</Text>
        </View>
      </View>

      <AppButton
        loading={isPending("share")}
        loadingText={Platform.OS === "web" ? "Preparing..." : "Sharing..."}
        onPress={() =>
          void run("share", async () => {
            try {
              await handleDownloadOrShare();
            } catch {
              // Native share sheet can be dismissed or unavailable.
            }
          })
        }
      >
        {Platform.OS === "web" ? "Download Shareable Image" : "Share Ranking"}
      </AppButton>
    </BottomSheetModal>
  );
}
