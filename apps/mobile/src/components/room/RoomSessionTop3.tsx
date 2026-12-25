import { Text, View } from "react-native";
import type { SessionLeaderboardEntry } from "@esmash/shared";
import { PressableCard } from "../ui/PressableCard";
import { Skeleton } from "../ui/Skeleton";

interface RoomSessionTop3Props {
  loading: boolean;
  entries?: SessionLeaderboardEntry[];
  onPress: () => Promise<void>;
}

export function RoomSessionTop3({ loading, entries, onPress }: RoomSessionTop3Props) {
  if (loading) {
    return (
      <View className="flex-row items-center justify-between rounded-2xl border border-[#1E293B] bg-[#0F1623] px-4 py-3">
        <Skeleton className="h-3 w-28" />
        <View className="flex-row items-center gap-3">
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-4 w-16" />
        </View>
      </View>
    );
  }

  if (!entries || entries.length === 0) return null;

  return (
    <PressableCard
      loadingText="Entering..."
      onPress={onPress}
      className="flex-row items-center justify-between rounded-2xl border border-[#1E293B] bg-[#0F1623] px-4 py-3"
    >
      <Text className="text-[11px] font-bold uppercase tracking-widest text-[#A3E635]">
        Session Leaderboard · Top 3
      </Text>
      <View className="flex-row items-center gap-3">
        {entries.map((entry) => (
          <View key={entry.participantId} className="flex-row items-center gap-1.5">
            <View className="h-4 w-4 items-center justify-center rounded-full border border-[#334155]">
              <Text className="text-[9px] font-bold text-white">{entry.rank}</Text>
            </View>
            <Text className="text-xs font-semibold text-white">
              {entry.displayName.split(" ")[0] ?? "Guest"}
            </Text>
          </View>
        ))}
        <Text className="text-xs font-bold text-[#8E9BB0]">→</Text>
      </View>
    </PressableCard>
  );
}
