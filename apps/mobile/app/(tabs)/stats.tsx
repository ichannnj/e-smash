import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Share2 } from "lucide-react-native";
import type { HeadToHeadEntry } from "@esmash/shared";
import { PlayerAvatar } from "../../src/components/LoginArtwork";
import { ShareCardModal } from "../../src/components/share/ShareCardModal";
import { BeatListSkeleton } from "../../src/components/skeletons/BeatListSkeleton";
import { EmptyState } from "../../src/components/ui/EmptyState";
import { ErrorState, errorMessage } from "../../src/components/ui/ErrorState";
import { apiFetch } from "../../src/lib/api";
import { buildRivalryShareViewModel } from "../../src/lib/shareCard/cardModels";
import { useThemeColors } from "../../src/lib/theme";
import { useAuthStore } from "../../src/stores/authStore";

export default function BeatListScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const currentUser = useAuthStore((state) => state.user);
  const [selectedRivalry, setSelectedRivalry] = useState<HeadToHeadEntry | null>(null);
  const h2hQuery = useQuery({
    queryKey: ["stats", "head-to-head"],
    queryFn: () => apiFetch<HeadToHeadEntry[]>("/stats/head-to-head"),
  });

  const rivalryViewModel = useMemo(() => {
    if (!selectedRivalry) return null;
    return buildRivalryShareViewModel({
      opponentName: selectedRivalry.opponent?.displayName,
      playerName: currentUser?.displayName,
      wins: selectedRivalry.wins,
      losses: selectedRivalry.losses,
      matchType: selectedRivalry.matchType,
    });
  }, [currentUser?.displayName, selectedRivalry]);

  const rows = h2hQuery.data ?? [];
  const leadsCount = rows.filter((r) => r.wins > r.losses).length;
  const refreshControl = (
    <RefreshControl
      refreshing={h2hQuery.isRefetching}
      onRefresh={() => void h2hQuery.refetch()}
      tintColor={colors.accent}
      colors={[colors.accent]}
    />
  );

  if (h2hQuery.isPending) {
    return (
      <ScrollView
        className="flex-1 bg-court-bg"
        contentContainerClassName="px-4 pb-8 md:px-8 md:pb-8"
        refreshControl={refreshControl}
      >
        <View
          className="mx-auto w-full max-w-md md:max-w-5xl"
          style={{ paddingTop: Math.max(insets.top, 12) + 8 }}
        >
          <BeatListSkeleton />
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView
      className="flex-1 bg-court-bg"
      contentContainerClassName="px-4 pb-8 md:px-8 md:pb-8"
      refreshControl={refreshControl}
    >
      <View
        className="mx-auto w-full max-w-md gap-6 md:max-w-5xl"
        style={{ paddingTop: Math.max(insets.top, 12) + 8 }}
      >
        <View className="gap-4 md:flex-row md:items-end md:justify-between">
          <View>
            <Text className="text-[11px] font-bold uppercase tracking-widest text-court-accent">
              Competition
            </Text>
            <Text
              accessibilityRole="header"
              className="mt-1 text-3xl font-black tracking-tight text-court-ink"
            >
              Rankings &amp; Stats
            </Text>
            <Text className="mt-1 text-sm text-court-muted">
              Your results against familiar opponents.
            </Text>
          </View>

          <View className="flex-row rounded-2xl border border-court-border bg-court-surface p-1 md:w-[400px]">
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: false }}
              onPress={() => router.replace("/(tabs)/leaderboards?tab=weekly")}
              className="min-h-[44px] min-w-0 flex-1 items-center justify-center rounded-xl px-1.5 py-2 active:opacity-70"
            >
              <Text className="text-center text-[11px] font-bold leading-tight text-court-muted sm:text-xs">
                Weekly Global
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: false }}
              onPress={() => router.replace("/(tabs)/leaderboards?tab=session")}
              className="min-h-[44px] min-w-0 flex-1 items-center justify-center rounded-xl px-1.5 py-2 active:opacity-70"
            >
              <Text className="text-center text-[11px] font-bold leading-tight text-court-muted sm:text-xs">
                Session Live
              </Text>
            </Pressable>
            <View
              accessible
              accessibilityRole="tab"
              accessibilityState={{ selected: true }}
              className="min-h-[44px] min-w-0 flex-1 items-center justify-center rounded-xl bg-court-surface-accent px-1.5 py-2"
            >
              <Text className="text-center text-[11px] font-bold leading-tight text-court-accent sm:text-xs">
                Beat List (H2H)
              </Text>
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
          <View className="gap-1.5 rounded-2xl border border-court-border-green bg-court-surface-green p-4 md:p-5">
            <Text className="text-[10px] font-bold uppercase tracking-widest text-court-accent">
              Rivalry Snapshot
            </Text>
            <View className="flex-row items-center justify-between">
              <Text className="text-lg font-extrabold text-court-ink">
                {rows.length} tracked {rows.length === 1 ? "opponent" : "opponents"}
              </Text>
              <Text className="text-sm font-bold text-court-accent">{leadsCount} leads</Text>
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
                  className="gap-3.5 rounded-2xl border border-court-border bg-court-surface p-4 md:w-[49%]"
                >
                  <View className="flex-row items-center justify-between gap-2">
                    <View className="min-w-0 flex-1 flex-row items-center gap-3">
                      <PlayerAvatar size={40} />
                      <View className="min-w-0 flex-1 gap-1">
                        <Text className="text-base font-extrabold text-court-ink" numberOfLines={2}>
                          {entry.opponent?.displayName ?? "Opponent"}
                        </Text>
                        <View className="self-start rounded-md bg-court-surface-info px-2 py-0.5">
                          <Text className="text-[10px] font-bold uppercase tracking-wider text-court-info">
                            {entry.matchType}
                          </Text>
                        </View>
                      </View>
                    </View>

                    <View className="items-end gap-1">
                      <Text className="text-xl font-black text-court-ink">
                        {entry.wins}W – {entry.losses}L
                      </Text>
                      <View
                        className={`rounded-md px-2.5 py-0.5 ${
                          isLeading ? "bg-court-surface-accent" : "bg-court-danger-surface"
                        }`}
                      >
                        <Text
                          className={`text-[10px] font-bold ${
                            isLeading ? "text-court-accent" : "text-court-danger"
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

                  <View className="h-1.5 w-full overflow-hidden rounded-full bg-court-danger-surface">
                    <View
                      className="h-full rounded-full bg-court-primary"
                      style={{ width: `${winPct}%` }}
                    />
                  </View>

                  <View className="flex-row items-center justify-between gap-2">
                    <View>
                      <Text className="text-[10px] font-semibold uppercase tracking-widest text-court-subtle">
                        Last Played
                      </Text>
                      <Text className="text-xs text-court-muted">
                        {entry.lastPlayedAt
                          ? new Date(entry.lastPlayedAt).toLocaleDateString()
                          : "Recent"}
                      </Text>
                    </View>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Share rivalry with ${entry.opponent?.displayName ?? "Opponent"}`}
                      onPress={() => setSelectedRivalry(entry)}
                      className="min-h-[44px] min-w-[44px] flex-row items-center justify-center gap-1.5 rounded-xl border border-court-border bg-court-bg px-3 active:opacity-75"
                    >
                      <Share2 size={14} color={colors.ink} />
                      <Text className="text-xs font-bold text-court-ink">Share Rivalry</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </View>
        ) : (
          <EmptyState message="Play a ranked or casual match to start tracking H2H rivalries." />
        )}
      </View>

      <ShareCardModal
        visible={Boolean(selectedRivalry)}
        onClose={() => setSelectedRivalry(null)}
        viewModel={rivalryViewModel}
        closeLabel="Close rivalry share"
      />
    </ScrollView>
  );
}
