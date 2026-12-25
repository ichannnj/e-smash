import { useEffect, useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import type { LeaderboardEntry, RoomSummary, SessionLeaderboardEntry } from "@esmash/shared";
import { LeaderboardPodium } from "../../src/components/leaderboards/LeaderboardPodium";
import { LeaderboardRowList } from "../../src/components/leaderboards/LeaderboardRowList";
import type { LeaderboardDisplayRow } from "../../src/components/leaderboards/types";
import { LeaderboardShareModal } from "../../src/components/LeaderboardShareModal";
import { LeaderboardsSkeleton } from "../../src/components/skeletons/LeaderboardsSkeleton";
import { AppButton } from "../../src/components/ui/AppButton";
import { EmptyState } from "../../src/components/ui/EmptyState";
import { ErrorState, errorMessage } from "../../src/components/ui/ErrorState";
import { apiFetch } from "../../src/lib/api";
import { PlayerSearchTrie } from "../../src/lib/playerSearchTrie";
import { useThemeColors } from "../../src/lib/theme";
import { useAuthStore } from "../../src/stores/authStore";

function getWeekBadge(): string {
  const now = new Date();
  const day = now.getDay();
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((day + 6) % 7));
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const mon = monday.toLocaleString("en-US", { month: "short" }).toUpperCase();
  return `${mon} ${monday.getDate()}–${sunday.getDate()}`;
}

export default function LeaderboardsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const currentUser = useAuthStore((s) => s.user);
  const [search, setSearch] = useState("");
  const [shareOpen, setShareOpen] = useState(false);
  const { roomId: initialRoomId, tab: initialTab } = useLocalSearchParams<{
    roomId?: string;
    tab?: string;
  }>();
  const requestedTab =
    initialTab === "session" || initialTab === "weekly"
      ? initialTab
      : initialRoomId
        ? "session"
        : "weekly";
  const [tab, setTab] = useState<"weekly" | "session">(requestedTab);
  const [selectedRoomId, setSelectedRoomId] = useState(initialRoomId ?? "");

  useEffect(() => {
    if (initialRoomId) {
      setSelectedRoomId(initialRoomId);
      setTab("session");
    }
  }, [initialRoomId]);

  useEffect(() => {
    if (initialTab === "session" || initialTab === "weekly") {
      setTab(initialTab);
    }
  }, [initialTab]);

  const weeklyQuery = useQuery({
    queryKey: ["stats", "weekly"],
    queryFn: () => apiFetch<LeaderboardEntry[]>("/stats/leaderboards/weekly?limit=10"),
  });

  const roomsQuery = useQuery({
    queryKey: ["rooms"],
    queryFn: () => apiFetch<RoomSummary[]>("/rooms"),
    enabled: tab === "session",
  });

  const rooms = roomsQuery.data ?? [];
  useEffect(() => {
    if (!selectedRoomId && rooms.length > 0) {
      setSelectedRoomId(rooms[0]!.id);
    }
  }, [rooms, selectedRoomId]);

  const sessionQuery = useQuery({
    queryKey: ["stats", "session", selectedRoomId],
    queryFn: () =>
      apiFetch<SessionLeaderboardEntry[]>(`/stats/leaderboards/session/${selectedRoomId}?limit=20`),
    enabled: tab === "session" && Boolean(selectedRoomId),
  });

  const selectedRoom = rooms.find((room) => room.id === selectedRoomId) ?? null;
  const weeklyRows: LeaderboardDisplayRow[] = (weeklyQuery.data ?? []).map((entry) => ({
    key: entry.userId,
    rank: entry.rank,
    name: entry.user?.displayName ?? "Player",
    rating: entry.user?.doublesRating ?? 1200,
    subtitle: `${entry.wins} wins`,
    isMe: Boolean(currentUser?.id && entry.userId === currentUser.id),
  }));
  const sessionRows: LeaderboardDisplayRow[] = (sessionQuery.data ?? []).map((entry) => ({
    key: entry.participantId,
    rank: entry.rank,
    name: entry.displayName,
    rating: entry.effectiveRating,
    subtitle: `${entry.wins}W · ${entry.losses}L · ${entry.gamesPlayed} games`,
    isGuest: entry.isGuest,
    isMe: Boolean(
      !entry.isGuest &&
      ((currentUser?.id && entry.userId === currentUser.id) ||
        (currentUser?.displayName && entry.displayName === currentUser.displayName)),
    ),
  }));

  const allEntries = tab === "weekly" ? weeklyRows : sessionRows;
  const myEntry = allEntries.find((e) => e.isMe) ?? null;
  const searchTrie = useMemo(() => {
    const trie = new PlayerSearchTrie<LeaderboardDisplayRow>();
    for (const entry of allEntries) {
      trie.insert(entry.name, entry);
    }
    return trie;
  }, [allEntries]);
  const normalizedSearch = search.trim().toLowerCase();
  const entries = normalizedSearch ? searchTrie.search(normalizedSearch) : allEntries;
  const rest = entries.slice(3);
  const sessionLoading =
    roomsQuery.isPending || (rooms.length > 0 && (sessionQuery.isPending || !selectedRoomId));
  const loading = tab === "weekly" ? weeklyQuery.isPending : sessionLoading;
  const error = tab === "weekly" ? weeklyQuery.error : (roomsQuery.error ?? sessionQuery.error);
  const isRetrying =
    tab === "weekly" ? weeklyQuery.isFetching : roomsQuery.isFetching || sessionQuery.isFetching;
  const isRefreshing =
    weeklyQuery.isRefetching || roomsQuery.isRefetching || sessionQuery.isRefetching;

  const handleRefresh = async () => {
    if (tab === "weekly") {
      await weeklyQuery.refetch();
      return;
    }
    await roomsQuery.refetch();
    if (selectedRoomId) await sessionQuery.refetch();
  };

  const refreshControl = (
    <RefreshControl
      refreshing={isRefreshing}
      onRefresh={() => void handleRefresh()}
      tintColor={colors.accent}
      colors={[colors.accent]}
    />
  );

  if (loading) {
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
          <LeaderboardsSkeleton />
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
              See who&apos;s leading on the court.
            </Text>
          </View>

          <View className="flex-row rounded-2xl border border-court-border bg-court-surface p-1 md:w-[400px]">
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === "weekly" }}
              onPress={() => setTab("weekly")}
              className={`min-h-[44px] min-w-0 flex-1 items-center justify-center rounded-xl px-1.5 py-2 active:opacity-80 ${
                tab === "weekly" ? "bg-court-surface-accent" : ""
              }`}
            >
              <Text
                className={`text-center text-[11px] font-bold leading-tight sm:text-xs ${
                  tab === "weekly" ? "text-court-accent" : "text-court-muted"
                }`}
              >
                Weekly Global
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === "session" }}
              onPress={() => setTab("session")}
              className={`min-h-[44px] min-w-0 flex-1 items-center justify-center rounded-xl px-1.5 py-2 active:opacity-80 ${
                tab === "session" ? "bg-court-surface-accent" : ""
              }`}
            >
              <Text
                className={`text-center text-[11px] font-bold leading-tight sm:text-xs ${
                  tab === "session" ? "text-court-accent" : "text-court-muted"
                }`}
              >
                Session Live
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: false }}
              onPress={() => router.replace("/(tabs)/stats")}
              className="min-h-[44px] min-w-0 flex-1 items-center justify-center rounded-xl px-1.5 py-2 active:opacity-70"
            >
              <Text className="text-center text-[11px] font-bold leading-tight text-court-muted sm:text-xs">
                Beat List (H2H)
              </Text>
            </Pressable>
          </View>
        </View>

        {tab === "session" ? (
          <View className="gap-2">
            <Text className="text-[10px] font-bold uppercase tracking-widest text-court-subtle">
              Select Room
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View className="flex-row gap-2">
                {rooms.map((room) => (
                  <Pressable
                    key={room.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: room.id === selectedRoomId }}
                    onPress={() => setSelectedRoomId(room.id)}
                    className={`min-h-[44px] min-w-[44px] justify-center rounded-xl border px-3 py-2 active:opacity-80 ${
                      room.id === selectedRoomId
                        ? "border-court-accent/60 bg-court-surface-accent"
                        : "border-court-border bg-court-surface"
                    }`}
                  >
                    <Text
                      className={`text-xs font-bold ${
                        room.id === selectedRoomId ? "text-court-accent" : "text-court-muted"
                      }`}
                    >
                      {room.name}
                    </Text>
                  </Pressable>
                ))}
                {rooms.length === 0 && !roomsQuery.isError ? (
                  <Text className="text-xs text-court-muted">No active rooms available.</Text>
                ) : null}
              </View>
            </ScrollView>
          </View>
        ) : null}

        <View className="flex-row items-center justify-between">
          <Text className="text-[11px] font-bold uppercase tracking-widest text-court-info">
            {tab === "weekly"
              ? "Weekly Global · Doubles"
              : `Session Live · ${selectedRoom?.name ?? "Doubles"}`}
          </Text>
          <View className="flex-row items-center gap-2">
            <AppButton size="sm" variant="secondary" onPress={() => setShareOpen(true)}>
              Share
            </AppButton>
            <View className="rounded-md bg-court-surface-accent px-2.5 py-1">
              <Text className="text-[10px] font-bold uppercase tracking-wider text-court-accent">
                {tab === "weekly" ? getWeekBadge() : (selectedRoom?.code ?? "SESSION")}
              </Text>
            </View>
          </View>
        </View>

        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search player..."
          placeholderTextColor={colors.subtle}
          className="rounded-xl border border-court-border bg-court-surface px-3.5 py-2.5 text-sm text-court-ink"
        />

        {error ? (
          <ErrorState
            title="Couldn't load leaderboard"
            message={errorMessage(error, "Could not load leaderboard")}
            retrying={isRetrying}
            onRetry={() => {
              if (tab === "weekly") {
                void weeklyQuery.refetch();
              } else {
                void roomsQuery.refetch();
                if (selectedRoomId) void sessionQuery.refetch();
              }
            }}
          />
        ) : entries.length > 0 ? (
          <LeaderboardPodium entries={entries} />
        ) : (
          <EmptyState
            message={
              tab === "weekly"
                ? "No weekly wins recorded yet."
                : "Select a room with players to see live session standings."
            }
          />
        )}

        {!error ? <LeaderboardRowList rows={rest} /> : null}
      </View>
      <LeaderboardShareModal
        visible={shareOpen}
        onClose={() => setShareOpen(false)}
        kind={tab}
        title={
          tab === "weekly"
            ? `Weekly Global · ${getWeekBadge()}`
            : `Session Live · ${selectedRoom?.name ?? "Room"}`
        }
        playerName={myEntry?.name ?? currentUser?.displayName ?? "Player"}
        rank={myEntry?.rank ?? null}
        rating={myEntry?.rating ?? currentUser?.doublesRating ?? 1200}
        subtitle={myEntry?.subtitle ?? "ESmash Competitor"}
        isGuest={myEntry?.isGuest ?? false}
      />
    </ScrollView>
  );
}
