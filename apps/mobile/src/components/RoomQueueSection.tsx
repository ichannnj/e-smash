import { ActivityIndicator, Switch, Text, View } from "react-native";
import type { RoomSnapshot } from "@esmash/shared";
import { apiFetch } from "../lib/api";
import { useThemeColors } from "../lib/theme";
import { PlayerAvatar } from "./LoginArtwork";

const STATUS_BADGE: Record<string, { bg: string; text: string }> = {
  WAITING: { bg: "bg-court-warning-surface", text: "text-court-warning" },
  ON_DECK: { bg: "bg-court-surface-info", text: "text-court-info" },
  PLAYING: { bg: "bg-court-surface-green", text: "text-court-primary" },
  PAUSED: { bg: "bg-court-warning-surface", text: "text-court-warning" },
};

interface RoomQueueSectionProps {
  roomId: string;
  participants: RoomSnapshot["participants"];
  currentUserId?: string;
  isQm: boolean;
  isPending: (key: string) => boolean;
  runAction: (key: string, fn: () => Promise<unknown>) => Promise<void>;
}

export function RoomQueueSection({
  roomId,
  participants,
  currentUserId,
  isQm,
  isPending,
  runAction,
}: RoomQueueSectionProps) {
  const colors = useThemeColors();
  return (
    <View className="gap-2.5">
      <View className="flex-row items-center justify-between">
        <Text accessibilityRole="header" className="text-lg font-extrabold text-court-ink">
          Waiting Queue
        </Text>
        <Text className="text-[11px] font-bold uppercase tracking-wider text-court-info">
          Bench / Ready
        </Text>
      </View>
      {participants
        .filter((p) => p.queueStatus !== "LEFT")
        .map((p) => {
          const isMe = p.userId === currentUserId;
          const isReady = p.queueStatus !== "PAUSED";
          const canToggle =
            (isMe || isQm) &&
            Boolean(p.userId) &&
            (p.queueStatus === "WAITING" || p.queueStatus === "PAUSED");
          const badge = STATUS_BADGE[p.queueStatus] ?? {
            bg: "bg-court-border",
            text: "text-court-muted",
          };

          return (
            <View
              key={p.id}
              className="flex-row flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-court-border bg-court-surface px-3.5 py-3"
            >
              <View className="min-w-[140px] flex-1 flex-row items-center gap-3 pr-2">
                <PlayerAvatar size={36} />
                <View className="min-w-0 flex-1">
                  <Text className="text-sm font-bold text-court-ink" numberOfLines={2}>
                    {p.user?.displayName ?? p.guestName ?? "Player"}
                    {isMe ? " (You)" : ""}
                  </Text>
                  <Text className="text-xs text-court-subtle">
                    {p.gamesPlayed} {p.gamesPlayed === 1 ? "game" : "games"}
                  </Text>
                </View>
              </View>
              <View className="ml-auto flex-row items-center gap-2">
                <View className="rounded-md bg-court-surface-info px-2.5 py-1">
                  <Text className="text-xs font-bold text-court-info">{p.effectiveRating}</Text>
                </View>
                <View className={`rounded-md px-2 py-1 ${badge.bg}`}>
                  <Text className={`text-[10px] font-bold uppercase ${badge.text}`}>
                    {p.queueStatus.replace("_", " ")}
                  </Text>
                </View>
                {isPending(`bench:${p.id}`) ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : null}
                <Switch
                  accessibilityRole="switch"
                  accessibilityLabel={`Ready for match: ${p.user?.displayName ?? p.guestName ?? "Player"}`}
                  accessibilityState={{
                    checked: isReady,
                    disabled: !canToggle || isPending(`bench:${p.id}`),
                  }}
                  disabled={!canToggle || isPending(`bench:${p.id}`)}
                  hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
                  value={isReady}
                  onValueChange={(val) =>
                    void runAction(`bench:${p.id}`, () =>
                      apiFetch(`/rooms/${roomId}/queue/bench/${p.userId}`, {
                        method: "PATCH",
                        body: JSON.stringify({ status: val ? "WAITING" : "BENCHED" }),
                      }),
                    )
                  }
                  trackColor={{ false: colors.border, true: colors.primary }}
                  thumbColor={colors.isDark ? colors.ink : colors.surface}
                />
              </View>
            </View>
          );
        })}
    </View>
  );
}
