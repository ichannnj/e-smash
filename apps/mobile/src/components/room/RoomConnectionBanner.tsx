import { Text, View } from "react-native";
import type { RoomConnectionStatus } from "../../stores/roomStore";
import { AppButton } from "../ui/AppButton";

interface RoomConnectionBannerProps {
  status: RoomConnectionStatus;
  attempt: number;
  error: string | null;
  busy: boolean;
  onResync: () => void;
}

function bannerTitle(status: RoomConnectionStatus, attempt: number): string {
  switch (status) {
    case "connecting":
      return "Connecting to live updates…";
    case "reconnecting":
      return attempt > 0
        ? `Reconnecting to live updates (attempt ${attempt})…`
        : "Reconnecting to live updates…";
    case "failed":
      return "Live updates disconnected";
    case "disconnected":
      return "Live updates offline";
    default:
      return "";
  }
}

export function RoomConnectionBanner({
  status,
  attempt,
  error,
  busy,
  onResync,
}: RoomConnectionBannerProps) {
  if (status === "connected") return null;

  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      className="flex-row flex-wrap items-center justify-between gap-3 rounded-xl border border-court-warning-border bg-court-warning-surface px-4 py-3"
    >
      <View className="flex-1 gap-1">
        <Text className="text-xs font-bold text-court-warning">{bannerTitle(status, attempt)}</Text>
        <Text className="text-[11px] text-court-warning">
          {error ?? "Room updates may be delayed. Pull to refresh or resync."}
        </Text>
      </View>
      <AppButton
        size="sm"
        variant="secondary"
        loading={busy}
        loadingText="Syncing..."
        onPress={onResync}
      >
        Resync
      </AppButton>
    </View>
  );
}
