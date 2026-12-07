import { ScrollView, Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import type { LeaderboardEntry } from "@esmash/shared";
import { apiFetch } from "../../src/lib/api";

export default function LeaderboardsScreen() {
  const weeklyQuery = useQuery({
    queryKey: ["stats", "weekly"],
    queryFn: () => apiFetch<LeaderboardEntry[]>("/stats/leaderboards/weekly"),
  });

  return (
    <ScrollView className="flex-1 bg-slate-950" contentContainerClassName="px-4 py-6">
      <View className="mx-auto w-full max-w-md gap-4">
        <View>
          <Text className="text-2xl font-bold text-slate-50">Weekly Rankings</Text>
          <Text className="mt-1 text-xs text-slate-400">
            Powered by Redis ZSET global weekly standings.
          </Text>
        </View>

        {(weeklyQuery.data ?? []).map((entry) => (
          <View
            key={entry.userId}
            className="flex-row items-center justify-between rounded-2xl border border-slate-800 bg-slate-900 px-4 py-3.5"
          >
            <View className="flex-row items-center gap-3">
              <View className="h-8 w-8 items-center justify-center rounded-full bg-emerald-500/15">
                <Text className="text-sm font-extrabold text-emerald-400">#{entry.rank}</Text>
              </View>
              <View>
                <Text className="text-sm font-bold text-slate-100">
                  {entry.user?.displayName ?? "Player"}
                </Text>
                <Text className="text-xs text-slate-400">
                  2v2 {entry.user?.doublesRating ?? 1200} ELO
                </Text>
              </View>
            </View>
            <Text className="text-sm font-extrabold text-lime-400">{entry.wins} Wins</Text>
          </View>
        ))}

        {weeklyQuery.data?.length === 0 ? (
          <View className="items-center rounded-2xl border border-dashed border-slate-800 p-6">
            <Text className="text-sm text-slate-400">No weekly wins recorded yet.</Text>
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}
