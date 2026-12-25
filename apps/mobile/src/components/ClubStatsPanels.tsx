import { Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import type { ClubHeadToHeadEntry, ClubLeaderboardEntry } from "@esmash/shared";
import { apiFetch } from "../lib/api";
import { ClubStatsSkeleton } from "./skeletons/ClubPanelSkeletons";

interface ClubStatsPanelsProps {
  clubId: string;
}

export function ClubStatsPanels({ clubId }: ClubStatsPanelsProps) {
  const leaderboardQuery = useQuery({
    queryKey: ["club", clubId, "leaderboard"],
    queryFn: () => apiFetch<ClubLeaderboardEntry[]>(`/clubs/${clubId}/leaderboard`),
    enabled: Boolean(clubId),
  });

  const h2hQuery = useQuery({
    queryKey: ["club", clubId, "head-to-head"],
    queryFn: () => apiFetch<ClubHeadToHeadEntry[]>(`/clubs/${clubId}/head-to-head`),
    enabled: Boolean(clubId),
  });

  const leaderboard = leaderboardQuery.data ?? [];
  const beatList = h2hQuery.data ?? [];

  if (leaderboardQuery.isPending || h2hQuery.isPending) return <ClubStatsSkeleton />;

  return (
    <View className="gap-5">
      <View className="gap-2">
        <Text className="text-sm font-bold text-white">Club Leaderboard</Text>
        {leaderboardQuery.isError ? (
          <Text className="text-xs text-rose-400">
            {leaderboardQuery.error instanceof Error
              ? leaderboardQuery.error.message
              : "Could not load club leaderboard"}
          </Text>
        ) : leaderboard.length === 0 ? (
          <Text className="text-xs text-slate-500">No club matches played yet.</Text>
        ) : (
          leaderboard.map((entry) => (
            <View
              key={entry.clubMemberId}
              className="flex-row items-center justify-between rounded-2xl border border-slate-800 bg-slate-900/60 p-3"
            >
              <View className="flex-row items-center gap-3">
                <Text className="w-5 text-xs font-bold text-emerald-400">#{entry.rank}</Text>
                <View className="gap-0.5">
                  <Text className="text-sm font-semibold text-white">
                    {entry.user?.displayName ?? "Player"}
                  </Text>
                  <Text className="text-[11px] text-slate-400">
                    {entry.wins}W-{entry.losses}L · {entry.gamesPlayed} games · {entry.role}
                  </Text>
                </View>
              </View>
              <View className="items-end gap-0.5">
                <Text className="text-xs font-bold text-emerald-300">
                  {entry.clubSinglesRating} Singles
                </Text>
                <Text className="text-xs font-bold text-sky-300">
                  {entry.clubDoublesRating} Doubles
                </Text>
              </View>
            </View>
          ))
        )}
      </View>

      <View className="gap-2">
        <Text className="text-sm font-bold text-white">Club Beat List (H2H)</Text>
        {h2hQuery.isError ? (
          <Text className="text-xs text-rose-400">
            {h2hQuery.error instanceof Error
              ? h2hQuery.error.message
              : "Could not load club rivalries"}
          </Text>
        ) : beatList.length === 0 ? (
          <Text className="text-xs text-slate-500">
            Play a club match to start tracking rivalries.
          </Text>
        ) : (
          beatList.map((entry) => (
            <View
              key={`${entry.opponentId}-${entry.matchType}`}
              className="flex-row items-center justify-between rounded-2xl border border-slate-800 bg-slate-900/50 p-3"
            >
              <View className="gap-0.5">
                <Text className="text-sm font-semibold text-white">
                  {entry.opponent?.displayName ?? "Opponent"}
                </Text>
                <Text className="text-[11px] text-slate-400">{entry.matchType}</Text>
              </View>
              <Text className="text-sm font-bold text-white">
                {entry.wins}W – {entry.losses}L
              </Text>
            </View>
          ))
        )}
      </View>
    </View>
  );
}
