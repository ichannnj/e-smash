import { ScrollView, Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import type { HeadToHeadEntry } from "@esmash/shared";
import { apiFetch } from "../../src/lib/api";

export default function BeatListScreen() {
  const h2hQuery = useQuery({
    queryKey: ["stats", "head-to-head"],
    queryFn: () => apiFetch<HeadToHeadEntry[]>("/stats/head-to-head"),
  });

  return (
    <ScrollView className="flex-1 bg-slate-950" contentContainerClassName="px-4 py-6">
      <View className="mx-auto w-full max-w-md gap-4">
        <View>
          <Text className="text-2xl font-bold text-slate-50">Beat List (H2H)</Text>
          <Text className="mt-1 text-xs text-slate-400">
            Your canonical head-to-head rivalry record across completed matches.
          </Text>
        </View>

        {(h2hQuery.data ?? []).map((entry) => {
          const total = entry.wins + entry.losses;
          const lead = entry.wins - entry.losses;
          return (
            <View
              key={`${entry.opponentId}-${entry.matchType}`}
              className="rounded-2xl border border-slate-800 bg-slate-900 p-4"
            >
              <View className="flex-row items-center justify-between">
                <View>
                  <Text className="text-base font-bold text-slate-100">
                    {entry.opponent?.displayName ?? "Opponent"}
                  </Text>
                  <Text className="text-xs text-slate-400">{entry.matchType}</Text>
                </View>
                <View className="items-end">
                  <Text className="text-lg font-extrabold text-slate-50">
                    {entry.wins}W – {entry.losses}L
                  </Text>
                  <Text
                    className={`text-xs font-semibold ${
                      lead >= 0 ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    {lead >= 0 ? `You lead +${lead}` : `Behind ${lead}`} ({total} played)
                  </Text>
                </View>
              </View>
            </View>
          );
        })}

        {h2hQuery.data?.length === 0 ? (
          <View className="items-center rounded-2xl border border-dashed border-slate-800 p-6">
            <Text className="text-sm text-slate-400">
              Complete a match to unlock your Head-to-Head Beat List.
            </Text>
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}
