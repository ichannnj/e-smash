import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import type { LeaderboardEntry, RoomSummary, SessionLeaderboardEntry } from "@esmash/shared";
import { PlayerAvatar } from "../../src/components/LoginArtwork";
import { apiFetch } from "../../src/lib/api";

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

interface DisplayRow {
  key: string;
  rank: number;
  name: string;
  rating: number;
  subtitle: string;
  isGuest?: boolean;
}

export default function LeaderboardsScreen() {
  const router = useRouter();
  const { roomId: initialRoomId } = useLocalSearchParams<{ roomId?: string }>();
  const [tab, setTab] = useState<"weekly" | "session">(initialRoomId ? "session" : "weekly");
  const [selectedRoomId, setSelectedRoomId] = useState(initialRoomId ?? "");

  useEffect(() => {
    if (initialRoomId) {
      setSelectedRoomId(initialRoomId);
      setTab("session");
    }
  }, [initialRoomId]);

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
  const weeklyRows: DisplayRow[] = (weeklyQuery.data ?? []).map((entry) => ({
    key: entry.userId,
    rank: entry.rank,
    name: entry.user?.displayName ?? "Player",
    rating: entry.user?.doublesRating ?? 1200,
    subtitle: `${entry.wins} wins`,
  }));
  const sessionRows: DisplayRow[] = (sessionQuery.data ?? []).map((entry) => ({
    key: entry.participantId,
    rank: entry.rank,
    name: entry.displayName,
    rating: entry.effectiveRating,
    subtitle: `${entry.wins}W · ${entry.losses}L · ${entry.gamesPlayed} games`,
    isGuest: entry.isGuest,
  }));

  const entries = tab === "weekly" ? weeklyRows : sessionRows;
  const first = entries[0];
  const second = entries[1];
  const third = entries[2];
  const rest = entries.slice(3);
  const loading = tab === "weekly" ? weeklyQuery.isLoading : sessionQuery.isLoading;
  const error = tab === "weekly" ? weeklyQuery.error : sessionQuery.error;

  return (
    <ScrollView
      className="flex-1 bg-[#080C16]"
      contentContainerClassName="px-4 py-6 md:px-8 md:py-8"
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
              See who&apos;s leading on the court.
            </Text>
          </View>

          <View className="flex-row rounded-2xl border border-[#1E293B] bg-[#0F1623] p-1 md:w-[400px]">
            <Pressable
              onPress={() => setTab("weekly")}
              className={`flex-1 items-center rounded-xl py-2.5 ${
                tab === "weekly" ? "bg-[#243B1B]" : ""
              }`}
            >
              <Text
                className={`text-xs font-bold ${
                  tab === "weekly" ? "text-[#A3E635]" : "text-[#8E9BB0]"
                }`}
              >
                Weekly Global
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setTab("session")}
              className={`flex-1 items-center rounded-xl py-2.5 ${
                tab === "session" ? "bg-[#243B1B]" : ""
              }`}
            >
              <Text
                className={`text-xs font-bold ${
                  tab === "session" ? "text-[#A3E635]" : "text-[#8E9BB0]"
                }`}
              >
                Session Live
              </Text>
            </Pressable>
            <Pressable
              onPress={() => router.push("/(tabs)/stats")}
              className="flex-1 items-center rounded-xl py-2.5"
            >
              <Text className="text-xs font-bold text-[#8E9BB0]">Beat List (H2H)</Text>
            </Pressable>
          </View>
        </View>

        {tab === "session" ? (
          <View className="gap-2">
            <Text className="text-[10px] font-bold uppercase tracking-widest text-[#64748B]">
              Select Room
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View className="flex-row gap-2">
                {rooms.map((room) => (
                  <Pressable
                    key={room.id}
                    onPress={() => setSelectedRoomId(room.id)}
                    className={`rounded-xl border px-3 py-2 ${
                      room.id === selectedRoomId
                        ? "border-[#A3E635]/60 bg-[#243B1B]"
                        : "border-[#1E293B] bg-[#0F1623]"
                    }`}
                  >
                    <Text
                      className={`text-xs font-bold ${
                        room.id === selectedRoomId ? "text-[#A3E635]" : "text-[#8E9BB0]"
                      }`}
                    >
                      {room.name}
                    </Text>
                  </Pressable>
                ))}
                {rooms.length === 0 ? (
                  <Text className="text-xs text-[#8E9BB0]">No active rooms available.</Text>
                ) : null}
              </View>
            </ScrollView>
          </View>
        ) : null}

        <View className="flex-row items-center justify-between">
          <Text className="text-[11px] font-bold uppercase tracking-widest text-[#38BDF8]">
            {tab === "weekly"
              ? "Weekly Global · Doubles"
              : `Session Live · ${selectedRoom?.name ?? "Doubles"}`}
          </Text>
          <View className="rounded-md bg-[#243B1B] px-2.5 py-1">
            <Text className="text-[10px] font-bold uppercase tracking-wider text-[#A3E635]">
              {tab === "weekly" ? getWeekBadge() : (selectedRoom?.code ?? "SESSION")}
            </Text>
          </View>
        </View>

        {error ? (
          <View className="items-center rounded-2xl border border-rose-500/30 p-6">
            <Text className="text-sm text-rose-300">
              {error instanceof Error ? error.message : "Could not load leaderboard"}
            </Text>
          </View>
        ) : entries.length > 0 ? (
          <View className="flex-row items-end gap-2.5 md:gap-4">
            {second ? (
              <View className="flex-1 items-center gap-1.5 rounded-2xl border border-[#1E293B] bg-[#0F1623] p-3.5 md:p-5">
                <Text className="text-xs font-bold text-[#10B981]">#2</Text>
                <PlayerAvatar size={44} />
                <Text className="mt-1 text-sm font-bold text-white md:text-base" numberOfLines={1}>
                  {second.name}
                </Text>
                <Text className="text-xs font-bold text-[#10B981] md:text-sm">
                  {second.rating} ELO
                </Text>
                <Text className="text-[11px] text-[#8E9BB0]">{second.subtitle}</Text>
              </View>
            ) : null}

            {first ? (
              <View className="flex-1 items-center gap-1.5 rounded-2xl border border-[#4A3718] bg-[#1D1710] px-3.5 py-5 md:px-5 md:py-7">
                <Text className="text-xs font-bold text-[#F59E0B]">#1</Text>
                <PlayerAvatar size={50} />
                <Text className="mt-1 text-base font-bold text-white md:text-lg" numberOfLines={1}>
                  {first.name}
                </Text>
                <Text className="text-xs font-bold text-[#F59E0B] md:text-sm">
                  {first.rating} ELO
                </Text>
                <Text className="text-[11px] text-[#8E9BB0]">{first.subtitle}</Text>
              </View>
            ) : null}

            {third ? (
              <View className="flex-1 items-center gap-1.5 rounded-2xl border border-[#1E293B] bg-[#0F1623] p-3.5 md:p-5">
                <Text className="text-xs font-bold text-[#8E9BB0]">#3</Text>
                <PlayerAvatar size={44} />
                <Text className="mt-1 text-sm font-bold text-white md:text-base" numberOfLines={1}>
                  {third.name}
                </Text>
                <Text className="text-xs font-bold text-[#8E9BB0] md:text-sm">
                  {third.rating} ELO
                </Text>
                <Text className="text-[11px] text-[#8E9BB0]">{third.subtitle}</Text>
              </View>
            ) : null}
          </View>
        ) : (
          <View className="items-center rounded-2xl border border-dashed border-[#1E293B] p-8">
            <Text className="text-sm text-[#8E9BB0]">
              {loading
                ? "Loading standings..."
                : tab === "weekly"
                  ? "No weekly wins recorded yet."
                  : "Select a room with players to see live session standings."}
            </Text>
          </View>
        )}

        {rest.length > 0 ? (
          <View className="gap-2.5">
            <View className="flex-row items-center justify-between px-2">
              <Text className="text-[10px] font-bold uppercase tracking-widest text-[#64748B]">
                Rank / Player
              </Text>
              <View className="flex-row items-center gap-6">
                <Text className="text-[10px] font-bold uppercase tracking-widest text-[#64748B]">
                  Record
                </Text>
                <Text className="w-12 text-right text-[10px] font-bold uppercase tracking-widest text-[#64748B]">
                  ELO
                </Text>
              </View>
            </View>
            <View className="gap-2.5 md:flex-row md:flex-wrap">
              {rest.map((entry) => (
                <View
                  key={entry.key}
                  className="flex-row items-center justify-between rounded-2xl border border-[#1E293B] bg-[#0F1623] px-4 py-3 md:w-[49%]"
                >
                  <View className="flex-row items-center gap-3">
                    <Text className="w-7 text-xs font-bold text-[#64748B]">#{entry.rank}</Text>
                    <PlayerAvatar size={32} />
                    <View>
                      <Text className="text-sm font-bold text-white" numberOfLines={1}>
                        {entry.name}
                      </Text>
                      {entry.isGuest ? (
                        <Text className="text-[9px] font-bold uppercase text-[#38BDF8]">Guest</Text>
                      ) : null}
                    </View>
                  </View>
                  <View className="flex-row items-center gap-4">
                    <Text className="text-[11px] font-semibold text-[#8E9BB0]">
                      {entry.subtitle}
                    </Text>
                    <Text className="w-12 text-right text-sm font-black text-white">
                      {entry.rating}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}
