import { ActivityIndicator, Switch, Text, View } from "react-native";
import type { RoomSnapshot } from "@esmash/shared";
import { apiFetch } from "../lib/api";
import { PlayerAvatar } from "./LoginArtwork";

const STATUS_BADGE: Record<string, { bg: string; text: string }> = {
  WAITING: { bg: "bg-[#291F0E]", text: "text-[#F59E0B]" },
  ON_DECK: { bg: "bg-[#0E2439]", text: "text-[#38BDF8]" },
  PLAYING: { bg: "bg-[#0D231C]", text: "text-[#10B981]" },
  PAUSED: { bg: "bg-[#291F0E]", text: "text-[#F59E0B]" },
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
  return (
    <View className="gap-2.5">
      <View className="flex-row items-center justify-between">
        <Text className="text-lg font-extrabold text-white">Waiting Queue</Text>
        <Text className="text-[11px] font-bold uppercase tracking-wider text-[#38BDF8]">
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
            bg: "bg-[#1E293B]",
            text: "text-[#8E9BB0]",
          };

          return (
            <View
              key={p.id}
              className="flex-row items-center justify-between rounded-2xl border border-[#1E293B] bg-[#0F1623] px-3.5 py-3"
            >
              <View className="flex-1 flex-row items-center gap-3 pr-2">
                <PlayerAvatar size={36} />
                <View className="flex-1">
                  <Text className="text-sm font-bold text-white" numberOfLines={1}>
                    {p.user?.displayName ?? p.guestName ?? "Player"}
                    {isMe ? " (You)" : ""}
                  </Text>
                  <Text className="text-xs text-[#64748B]">
                    {p.gamesPlayed} {p.gamesPlayed === 1 ? "game" : "games"}
                  </Text>
                </View>
              </View>
              <View className="flex-row items-center gap-2">
                <View className="rounded-md bg-[#0E2439] px-2.5 py-1">
                  <Text className="text-xs font-bold text-[#38BDF8]">{p.effectiveRating}</Text>
                </View>
                <View className={`rounded-md px-2 py-1 ${badge.bg}`}>
                  <Text className={`text-[10px] font-bold uppercase ${badge.text}`}>
                    {p.queueStatus.replace("_", " ")}
                  </Text>
                </View>
                {isPending(`bench:${p.id}`) ? (
                  <ActivityIndicator size="small" color="#10B981" />
                ) : null}
                <Switch
                  disabled={!canToggle || isPending(`bench:${p.id}`)}
                  value={isReady}
                  onValueChange={(val) =>
                    void runAction(`bench:${p.id}`, () =>
                      apiFetch(`/rooms/${roomId}/queue/bench/${p.userId}`, {
                        method: "PATCH",
                        body: JSON.stringify({ status: val ? "WAITING" : "BENCHED" }),
                      }),
                    )
                  }
                  trackColor={{ false: "#334155", true: "#10B981" }}
                />
              </View>
            </View>
          );
        })}
    </View>
  );
}
