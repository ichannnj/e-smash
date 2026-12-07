import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import type { LeaderboardEntry } from "@esmash/shared";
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

export default function LeaderboardsScreen() {
  const router = useRouter();
  const [tab, setTab] = useState<"weekly" | "session">("weekly");

  const weeklyQuery = useQuery({
    queryKey: ["stats", "weekly"],
    queryFn: () => apiFetch<LeaderboardEntry[]>("/stats/leaderboards/weekly?limit=10"),
  });

  const entries = weeklyQuery.data ?? [];
  const first = entries[0];
  const second = entries[1];
  const third = entries[2];
  const rest = entries.slice(3);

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

        <View className="flex-row items-center justify-between">
          <Text className="text-[11px] font-bold uppercase tracking-widest text-[#38BDF8]">
            {tab === "weekly" ? "Weekly Global · Doubles" : "Session Live · Doubles"}
          </Text>
          <View className="rounded-md bg-[#243B1B] px-2.5 py-1">
            <Text className="text-[10px] font-bold uppercase tracking-wider text-[#A3E635]">
              {getWeekBadge()}
            </Text>
          </View>
        </View>

        {entries.length > 0 ? (
          <View className="flex-row items-end gap-2.5 md:gap-4">
            {second ? (
              <View className="flex-1 items-center gap-1.5 rounded-2xl border border-[#1E293B] bg-[#0F1623] p-3.5 md:p-5">
                <Text className="text-xs font-bold text-[#10B981]">#2</Text>
                <PlayerAvatar size={44} />
                <Text className="mt-1 text-sm font-bold text-white md:text-base" numberOfLines={1}>
                  {second.user?.displayName ?? "Player"}
                </Text>
                <Text className="text-xs font-bold text-[#10B981] md:text-sm">
                  {second.user?.doublesRating ?? 1200} ELO
                </Text>
                <Text className="text-[11px] text-[#8E9BB0]">{second.wins} wins</Text>
              </View>
            ) : null}

            {first ? (
              <View className="flex-1 items-center gap-1.5 rounded-2xl border border-[#4A3718] bg-[#1D1710] px-3.5 py-5 md:px-5 md:py-7">
                <Text className="text-xs font-bold text-[#F59E0B]">#1</Text>
                <PlayerAvatar size={50} />
                <Text className="mt-1 text-base font-bold text-white md:text-lg" numberOfLines={1}>
                  {first.user?.displayName ?? "Player"}
                </Text>
                <Text className="text-xs font-bold text-[#F59E0B] md:text-sm">
                  {first.user?.doublesRating ?? 1200} ELO
                </Text>
                <Text className="text-[11px] text-[#8E9BB0]">{first.wins} wins</Text>
              </View>
            ) : null}

            {third ? (
              <View className="flex-1 items-center gap-1.5 rounded-2xl border border-[#1E293B] bg-[#0F1623] p-3.5 md:p-5">
                <Text className="text-xs font-bold text-[#8E9BB0]">#3</Text>
                <PlayerAvatar size={44} />
                <Text className="mt-1 text-sm font-bold text-white md:text-base" numberOfLines={1}>
                  {third.user?.displayName ?? "Player"}
                </Text>
                <Text className="text-xs font-bold text-[#8E9BB0] md:text-sm">
                  {third.user?.doublesRating ?? 1200} ELO
                </Text>
                <Text className="text-[11px] text-[#8E9BB0]">{third.wins} wins</Text>
              </View>
            ) : null}
          </View>
        ) : (
          <View className="items-center rounded-2xl border border-dashed border-[#1E293B] p-8">
            <Text className="text-sm text-[#8E9BB0]">No weekly wins recorded yet.</Text>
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
                  Wins
                </Text>
                <Text className="w-12 text-right text-[10px] font-bold uppercase tracking-widest text-[#64748B]">
                  ELO
                </Text>
              </View>
            </View>
            <View className="gap-2.5 md:flex-row md:flex-wrap">
              {rest.map((entry) => (
                <View
                  key={entry.userId}
                  className="flex-row items-center justify-between rounded-2xl border border-[#1E293B] bg-[#0F1623] px-4 py-3 md:w-[49%]"
                >
                  <View className="flex-row items-center gap-3">
                    <Text className="w-7 text-xs font-bold text-[#64748B]">#{entry.rank}</Text>
                    <PlayerAvatar size={32} />
                    <Text className="text-sm font-bold text-white" numberOfLines={1}>
                      {entry.user?.displayName ?? "Player"}
                    </Text>
                  </View>
                  <View className="flex-row items-center gap-6">
                    <Text className="text-xs font-semibold text-[#8E9BB0]">{entry.wins}</Text>
                    <Text className="w-12 text-right text-sm font-black text-white">
                      {entry.user?.doublesRating ?? 1200}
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
