import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { Share2 } from "lucide-react-native";
import type { ClubHeadToHeadEntry, ClubLeaderboardEntry } from "@esmash/shared";
import { apiFetch } from "../lib/api";
import { buildRivalryShareViewModel } from "../lib/shareCard/cardModels";
import { useThemeColors } from "../lib/theme";
import { useAuthStore } from "../stores/authStore";
import { LeaderboardShareModal } from "./LeaderboardShareModal";
import { ShareCardModal } from "./share/ShareCardModal";
import { AppButton } from "./ui/AppButton";
import { ErrorState, errorMessage } from "./ui/ErrorState";
import { ClubStatsSkeleton } from "./skeletons/ClubPanelSkeletons";

interface ClubStatsPanelsProps {
  clubId: string;
  clubName?: string;
}

export function ClubStatsPanels({ clubId, clubName }: ClubStatsPanelsProps) {
  const colors = useThemeColors();
  const currentUser = useAuthStore((s) => s.user);
  const [shareOpen, setShareOpen] = useState(false);
  const [selectedRivalry, setSelectedRivalry] = useState<ClubHeadToHeadEntry | null>(null);

  const rivalryViewModel = useMemo(() => {
    if (!selectedRivalry) return null;
    return buildRivalryShareViewModel({
      opponentName: selectedRivalry.opponent?.displayName,
      playerName: currentUser?.displayName,
      wins: selectedRivalry.wins,
      losses: selectedRivalry.losses,
      matchType: selectedRivalry.matchType,
      contextTitle: clubName
        ? `${clubName} · vs ${selectedRivalry.opponent?.displayName ?? "Opponent"}`
        : undefined,
    });
  }, [clubName, currentUser?.displayName, selectedRivalry]);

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
  const myEntry = leaderboard.find((entry) => currentUser?.id && entry.userId === currentUser.id);

  if (leaderboardQuery.isPending || h2hQuery.isPending) return <ClubStatsSkeleton />;

  return (
    <View className="gap-5">
      <View className="gap-2">
        <View className="flex-row items-center justify-between">
          <Text accessibilityRole="header" className="text-sm font-bold text-court-ink">
            Club Leaderboard
          </Text>
          {leaderboard.length > 0 ? (
            <AppButton size="sm" variant="secondary" onPress={() => setShareOpen(true)}>
              Share
            </AppButton>
          ) : null}
        </View>
        {leaderboardQuery.isError ? (
          <ErrorState
            title="Couldn't load leaderboard"
            message={errorMessage(leaderboardQuery.error, "Could not load club leaderboard")}
            retrying={leaderboardQuery.isFetching}
            onRetry={() => void leaderboardQuery.refetch()}
          />
        ) : leaderboard.length === 0 ? (
          <Text className="text-xs text-court-subtle">No club matches played yet.</Text>
        ) : (
          leaderboard.map((entry) => (
            <View
              key={entry.clubMemberId}
              className="flex-row items-center justify-between rounded-2xl border border-court-border bg-court-surface/60 p-3"
            >
              <View className="flex-row items-center gap-3">
                <Text className="w-5 text-xs font-bold text-court-primary">#{entry.rank}</Text>
                <View className="gap-0.5">
                  <Text className="text-sm font-semibold text-court-ink">
                    {entry.user?.displayName ?? "Player"}
                  </Text>
                  <Text className="text-[11px] text-court-muted">
                    {entry.wins}W-{entry.losses}L · {entry.gamesPlayed} games · {entry.role}
                  </Text>
                </View>
              </View>
              <View className="items-end gap-0.5">
                <Text className="text-xs font-bold text-court-primary">
                  {entry.clubSinglesRating} Singles
                </Text>
                <Text className="text-xs font-bold text-court-info">
                  {entry.clubDoublesRating} Doubles
                </Text>
              </View>
            </View>
          ))
        )}
      </View>

      <View className="gap-2">
        <Text accessibilityRole="header" className="text-sm font-bold text-court-ink">
          Club Beat List (H2H)
        </Text>
        {h2hQuery.isError ? (
          <ErrorState
            title="Couldn't load rivalries"
            message={errorMessage(h2hQuery.error, "Could not load club rivalries")}
            retrying={h2hQuery.isFetching}
            onRetry={() => void h2hQuery.refetch()}
          />
        ) : beatList.length === 0 ? (
          <Text className="text-xs text-court-subtle">
            Play a club match to start tracking rivalries.
          </Text>
        ) : (
          beatList.map((entry) => (
            <View
              key={`${entry.opponentId}-${entry.matchType}`}
              className="flex-row items-center justify-between gap-2 rounded-2xl border border-court-border bg-court-surface/50 p-3"
            >
              <View className="min-w-0 flex-1 gap-0.5">
                <Text className="text-sm font-semibold text-court-ink" numberOfLines={1}>
                  {entry.opponent?.displayName ?? "Opponent"}
                </Text>
                <Text className="text-[11px] text-court-muted">{entry.matchType}</Text>
              </View>
              <View className="flex-row items-center gap-2">
                <Text className="text-sm font-bold text-court-ink">
                  {entry.wins}W – {entry.losses}L
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Share rivalry with ${entry.opponent?.displayName ?? "Opponent"}`}
                  onPress={() => setSelectedRivalry(entry)}
                  className="min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-court-border bg-court-bg active:opacity-75"
                >
                  <Share2 size={14} color={colors.ink} />
                </Pressable>
              </View>
            </View>
          ))
        )}
      </View>

      <LeaderboardShareModal
        visible={shareOpen}
        onClose={() => setShareOpen(false)}
        kind="club"
        title={clubName ? `Club · ${clubName}` : "Club Leaderboard"}
        playerName={myEntry?.user?.displayName ?? currentUser?.displayName ?? "Player"}
        rank={myEntry?.rank ?? null}
        rating={myEntry?.clubDoublesRating ?? currentUser?.doublesRating ?? 1200}
        subtitle={
          myEntry
            ? `${myEntry.wins}W-${myEntry.losses}L · ${myEntry.gamesPlayed} games`
            : "Club Competitor"
        }
      />

      <ShareCardModal
        visible={Boolean(selectedRivalry)}
        onClose={() => setSelectedRivalry(null)}
        viewModel={rivalryViewModel}
        closeLabel="Close rivalry share"
      />
    </View>
  );
}
