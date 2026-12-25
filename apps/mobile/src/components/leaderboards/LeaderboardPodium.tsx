import { Text, View } from "react-native";
import { PlayerAvatar } from "../LoginArtwork";
import type { LeaderboardDisplayRow } from "./types";

interface LeaderboardPodiumProps {
  entries: LeaderboardDisplayRow[];
}

export function LeaderboardPodium({ entries }: LeaderboardPodiumProps) {
  const first = entries[0];
  const second = entries[1];
  const third = entries[2];

  if (!first) return null;

  return (
    <View className="flex-row items-end gap-2.5 md:gap-4">
      {second ? (
        <View
          className={`flex-1 items-center gap-1.5 rounded-2xl border p-3.5 md:p-5 ${
            second.isMe
              ? "border-court-primary bg-court-surface-green"
              : "border-court-border bg-court-surface"
          }`}
        >
          <PodiumRank rankLabel="#2" rankClassName="text-court-primary" isMe={second.isMe} />
          <PlayerAvatar size={44} />
          <Text className="mt-1 text-sm font-bold text-court-ink md:text-base" numberOfLines={2}>
            {second.name}
          </Text>
          <Text className="text-xs font-bold text-court-primary md:text-sm">
            {second.rating} ELO
          </Text>
          <Text className="text-[11px] text-court-muted">{second.subtitle}</Text>
        </View>
      ) : null}

      <View
        className={`flex-1 items-center gap-1.5 rounded-2xl border px-3.5 py-5 md:px-5 md:py-7 ${
          first.isMe
            ? "border-court-primary bg-court-surface-green"
            : "border-court-warning-border bg-court-warning-surface"
        }`}
      >
        <PodiumRank rankLabel="#1" rankClassName="text-court-warning" isMe={first.isMe} />
        <PlayerAvatar size={50} />
        <Text className="mt-1 text-base font-bold text-court-ink md:text-lg" numberOfLines={2}>
          {first.name}
        </Text>
        <Text className="text-xs font-bold text-court-warning md:text-sm">{first.rating} ELO</Text>
        <Text className="text-[11px] text-court-muted">{first.subtitle}</Text>
      </View>

      {third ? (
        <View
          className={`flex-1 items-center gap-1.5 rounded-2xl border p-3.5 md:p-5 ${
            third.isMe
              ? "border-court-primary bg-court-surface-green"
              : "border-court-border bg-court-surface"
          }`}
        >
          <PodiumRank rankLabel="#3" rankClassName="text-court-muted" isMe={third.isMe} />
          <PlayerAvatar size={44} />
          <Text className="mt-1 text-sm font-bold text-court-ink md:text-base" numberOfLines={2}>
            {third.name}
          </Text>
          <Text className="text-xs font-bold text-court-muted md:text-sm">{third.rating} ELO</Text>
          <Text className="text-[11px] text-court-muted">{third.subtitle}</Text>
        </View>
      ) : null}
    </View>
  );
}

function PodiumRank({
  rankLabel,
  rankClassName,
  isMe,
}: {
  rankLabel: string;
  rankClassName: string;
  isMe?: boolean;
}) {
  return (
    <View className="flex-row items-center gap-1.5">
      <Text className={`text-xs font-bold ${rankClassName}`}>{rankLabel}</Text>
      {isMe ? (
        <Text className="rounded bg-court-primary px-1.5 py-0.5 text-[9px] font-black text-court-on-primary">
          YOU
        </Text>
      ) : null}
    </View>
  );
}
