import { Image, Modal, Platform, Share, Text, View } from "react-native";
import { AppButton } from "./ui/AppButton";
import { usePendingAction } from "../lib/actionLock";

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
  const { isPending, run } = usePendingAction();
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(WEBSITE_URL)}`;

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
        ctx.fillStyle = "#080C16";
        ctx.fillRect(0, 0, 720, 420);
        ctx.strokeStyle = "#10B981";
        ctx.lineWidth = 4;
        ctx.strokeRect(16, 16, 688, 388);

        ctx.fillStyle = "#10B981";
        ctx.font = "bold 20px sans-serif";
        ctx.fillText("ESMASH RANKING", 44, 68);

        ctx.fillStyle = "#94A3B8";
        ctx.font = "18px sans-serif";
        ctx.fillText(title, 44, 98);

        ctx.fillStyle = "#FFFFFF";
        ctx.font = "bold 44px sans-serif";
        ctx.fillText(rank ? `#${rank} ${playerName}` : playerName, 44, 175);

        ctx.fillStyle = "#10B981";
        ctx.font = "bold 32px sans-serif";
        ctx.fillText(`${rating} ELO`, 44, 228);

        ctx.fillStyle = "#CBD5E1";
        ctx.font = "20px sans-serif";
        ctx.fillText(subtitle, 44, 268);

        ctx.fillStyle = "#64748B";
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
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View className="flex-1 items-center justify-center bg-black/80 px-4">
        <View className="w-full max-w-sm gap-4 rounded-3xl border border-[#10B981] bg-[#0F1623] p-6">
          <View className="flex-row items-center justify-between">
            <Text className="text-xs font-bold uppercase tracking-wider text-[#10B981]">
              ESmash Ranking
            </Text>
            <AppButton size="sm" variant="ghost" onPress={onClose}>
              Close
            </AppButton>
          </View>

          <Text className="text-xs text-[#94A3B8]">{title}</Text>

          <View className="flex-row items-center justify-between gap-4 rounded-2xl border border-[#1E293B] bg-[#080C16] p-4">
            <View className="flex-1 gap-1">
              <Text className="text-2xl font-black text-white">
                {rank ? `#${rank}` : "Unranked"}
              </Text>
              <Text className="text-base font-bold text-white" numberOfLines={1}>
                {playerName}
              </Text>
              <Text className="text-sm font-bold text-[#10B981]">{rating} ELO</Text>
              <Text className="text-xs text-[#94A3B8]">{subtitle}</Text>
            </View>
            <View className="items-center gap-1 rounded-xl bg-white p-2">
              <Image source={{ uri: qrUrl }} style={{ width: 88, height: 88 }} />
              <Text className="text-[9px] font-bold text-[#0F172A]">esmash.app</Text>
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
        </View>
      </View>
    </Modal>
  );
}
