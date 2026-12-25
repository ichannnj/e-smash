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
        <Text className="text-[10px] font-bold uppercase tracking-widest text-court-subtle">
          Rank / Player
        </Text>
        <View className="flex-row items-center gap-6">
          <Text className="text-[10px] font-bold uppercase tracking-widest text-court-subtle">
            Record
          </Text>
          <Text className="w-12 text-right text-[10px] font-bold uppercase tracking-widest text-court-subtle">
            ELO
          </Text>
        </View>
      </View>
      <View className="gap-2.5 md:flex-row md:flex-wrap">
        {rows.map((entry) => (
          <View
            key={entry.key}
            className="flex-row items-center justify-between rounded-2xl border border-court-border bg-court-surface px-4 py-3 md:w-[49%]"
          >
            <View className="flex-row items-center gap-3">
              <Text className="w-7 text-xs font-bold text-court-subtle">#{entry.rank}</Text>
              <PlayerAvatar size={32} />
              <View>
                <Text className="text-sm font-bold text-court-ink" numberOfLines={2}>
                  {entry.name}
                </Text>
                {entry.isGuest ? (
                  <Text className="text-[10px] font-bold uppercase text-court-info">Guest</Text>
                ) : null}
              </View>
            </View>
            <View className="flex-row items-center gap-4">
              <Text className="text-[11px] font-semibold text-court-muted">{entry.subtitle}</Text>
              <Text className="w-12 text-right text-sm font-black tabular-nums text-court-ink">
                {entry.rating}
              </Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}
