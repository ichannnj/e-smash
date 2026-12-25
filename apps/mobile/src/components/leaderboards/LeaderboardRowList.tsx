import { Text, View } from "react-native";
import { PlayerAvatar } from "../LoginArtwork";
import type { LeaderboardDisplayRow } from "./types";

interface LeaderboardRowListProps {
  rows: LeaderboardDisplayRow[];
}

export function LeaderboardRowList({ rows }: LeaderboardRowListProps) {
  if (rows.length === 0) return null;

  return (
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
        {rows.map((entry) => (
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
              <Text className="text-[11px] font-semibold text-[#8E9BB0]">{entry.subtitle}</Text>
              <Text className="w-12 text-right text-sm font-black text-white">{entry.rating}</Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}
