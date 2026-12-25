import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import type { HeadToHeadEntry } from "@esmash/shared";
import { PlayerAvatar } from "../../src/components/LoginArtwork";
import { BeatListSkeleton } from "../../src/components/skeletons/BeatListSkeleton";
import { EmptyState } from "../../src/components/ui/EmptyState";
import { ErrorState, errorMessage } from "../../src/components/ui/ErrorState";
import { apiFetch } from "../../src/lib/api";

export default function BeatListScreen() {
  const router = useRouter();
  const h2hQuery = useQuery({
    queryKey: ["stats", "head-to-head"],
    queryFn: () => apiFetch<HeadToHeadEntry[]>("/stats/head-to-head"),
  });

  const rows = h2hQuery.data ?? [];
  const leadsCount = rows.filter((r) => r.wins > r.losses).length;
  const refreshControl = (
    <RefreshControl
      refreshing={h2hQuery.isRefetching}
      onRefresh={() => void h2hQuery.refetch()}
      tintColor="#A3E635"
      colors={["#A3E635"]}
    />
  );

  if (h2hQuery.isPending) {
    return (
      <ScrollView
        className="flex-1 bg-court-bg"
        contentContainerClassName="px-4 py-6 md:px-8 md:py-8"
        refreshControl={refreshControl}
      >
        <View className="mx-auto w-full max-w-md md:max-w-5xl">
          <BeatListSkeleton />
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView
      className="flex-1 bg-[#080C16]"
      contentContainerClassName="px-4 py-6 md:px-8 md:py-8"
      refreshControl={refreshControl}
    >
      <View className="mx-auto w-full max-w-md gap-6 md:max-w-5xl">
        <View className="gap-4 md:flex-row md:items-end md:justify-between">
          <View>
            <Text className="text-[11px] font-bold uppercase tracking-widest text-[#A3E635]">
              Competition
            </Text>
            <Text className="mt-1 text-3xl font-black tracking-tight text-white">
              Rankings &amp; Stats
            </Text>
            <Text className="mt-1 text-sm text-[#8E9BB0]">
              Your results against familiar opponents.
            </Text>
          </View>

          <View className="flex-row rounded-2xl border border-[#1E293B] bg-[#0F1623] p-1 md:w-[400px]">
            <Pressable
              accessibilityRole="button"
              onPress={() => router.replace("/(tabs)/leaderboards?tab=weekly")}
              className="min-h-[44px] flex-1 items-center justify-center rounded-xl py-2.5 active:opacity-70"
            >
              <Text className="text-xs font-bold text-[#8E9BB0]">Weekly Global</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.replace("/(tabs)/leaderboards?tab=session")}
              className="min-h-[44px] flex-1 items-center justify-center rounded-xl py-2.5 active:opacity-70"
            >
              <Text className="text-xs font-bold text-[#8E9BB0]">Session Live</Text>
            </Pressable>
            <View className="min-h-[44px] flex-1 items-center justify-center rounded-xl bg-[#243B1B] py-2.5">
              <Text className="text-xs font-bold text-[#A3E635]">Beat List (H2H)</Text>
            </View>
          </View>
        </View>

        {h2hQuery.isError ? (
          <ErrorState
            title="Couldn't load beat list"
            message={errorMessage(h2hQuery.error, "Could not load head-to-head stats")}
            retrying={h2hQuery.isFetching}
            onRetry={() => void h2hQuery.refetch()}
          />
        ) : (
          <View className="gap-1.5 rounded-2xl border border-[#164438] bg-[#0B221B] p-4 md:p-5">
            <Text className="text-[10px] font-bold uppercase tracking-widest text-[#A3E635]">
              Rivalry Snapshot
            </Text>
            <View className="flex-row items-center justify-between">
              <Text className="text-lg font-extrabold text-white">
                {rows.length} tracked {rows.length === 1 ? "opponent" : "opponents"}
              </Text>
              <Text className="text-sm font-bold text-[#A3E635]">{leadsCount} leads</Text>
            </View>
          </View>
        )}

        {h2hQuery.isError ? null : rows.length > 0 ? (
          <View className="gap-3 md:flex-row md:flex-wrap">
            {rows.map((entry) => {
              const lead = entry.wins - entry.losses;
              const isLeading = lead >= 0;
              const total = Math.max(1, entry.wins + entry.losses);
              const winPct = Math.round((entry.wins / total) * 100);

              return (
                <View
                  key={`${entry.opponentId}-${entry.matchType}`}
                  className="gap-3.5 rounded-2xl border border-[#1E293B] bg-[#0F1623] p-4 md:w-[49%]"
                >
                  <View className="flex-row items-center justify-between">
                    <View className="flex-row items-center gap-3">
                      <PlayerAvatar size={40} />
                      <View className="gap-1">
                        <Text className="text-base font-extrabold text-white">
                          {entry.opponent?.displayName ?? "Opponent"}
                        </Text>
                        <View className="self-start rounded-md bg-[#0E2439] px-2 py-0.5">
                          <Text className="text-[10px] font-bold uppercase tracking-wider text-[#38BDF8]">
                            {entry.matchType}
                          </Text>
                        </View>
                      </View>
                    </View>

                    <View className="items-end gap-1">
                      <Text className="text-xl font-black text-white">
                        {entry.wins}W – {entry.losses}L
                      </Text>
                      <View
                        className={`rounded-md px-2.5 py-0.5 ${
                          isLeading ? "bg-[#243B1B]" : "bg-[#2A1219]"
                        }`}
                      >
                        <Text
                          className={`text-[10px] font-bold ${
                            isLeading ? "text-[#A3E635]" : "text-[#F87171]"
                          }`}
                        >
                          {lead === 0
                            ? "Tied 0"
                            : isLeading
                              ? `You lead +${lead}`
                              : `Trails by ${Math.abs(lead)}`}
                        </Text>
                      </View>
                    </View>
                  </View>

                  <View className="h-1.5 w-full overflow-hidden rounded-full bg-[#3D1B24]">
                    <View
                      className="h-full rounded-full bg-[#10B981]"
                      style={{ width: `${winPct}%` }}
                    />
                  </View>

                  <View className="flex-row items-center justify-between">
                    <Text className="text-[10px] font-semibold uppercase tracking-widest text-[#64748B]">
                      Last Played
                    </Text>
                    <Text className="text-xs text-[#8E9BB0]">
                      {entry.lastPlayedAt
                        ? new Date(entry.lastPlayedAt).toLocaleDateString()
                        : "Recent"}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        ) : (
          <EmptyState message="Play a ranked or casual match to start tracking H2H rivalries." />
        )}
      </View>
    </ScrollView>
  );
}
