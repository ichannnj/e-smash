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
    <View className="flex-row items-end gap-1.5 sm:gap-2.5 md:gap-4">
      {second ? (
        <View
          className={`min-w-0 flex-1 items-center gap-1 rounded-2xl border px-2 py-3 sm:gap-1.5 sm:p-3.5 md:p-5 ${
            second.isMe
              ? "border-court-primary bg-court-surface-green"
              : "border-court-border bg-court-surface"
          }`}
        >
          <PodiumRank rankLabel="#2" rankClassName="text-court-primary" isMe={second.isMe} />
          <PlayerAvatar size={40} />
          <Text
            className="mt-1 text-center text-xs font-bold text-court-ink sm:text-sm md:text-base"
            numberOfLines={2}
          >
            {second.name}
          </Text>
          <Text className="text-center text-[11px] font-bold tabular-nums text-court-primary sm:text-xs md:text-sm">
            {second.rating} ELO
          </Text>
          <Text className="text-center text-[10px] text-court-muted sm:text-[11px]">
            {second.subtitle}
          </Text>
        </View>
      ) : null}

      <View
        className={`min-w-0 flex-1 items-center gap-1 rounded-2xl border px-2 py-4 sm:gap-1.5 sm:px-3.5 sm:py-5 md:px-5 md:py-7 ${
          first.isMe
            ? "border-court-primary bg-court-surface-green"
            : "border-court-warning-border bg-court-warning-surface"
        }`}
      >
        <PodiumRank rankLabel="#1" rankClassName="text-court-warning" isMe={first.isMe} />
        <PlayerAvatar size={46} />
        <Text
          className="mt-1 text-center text-sm font-bold text-court-ink sm:text-base md:text-lg"
          numberOfLines={2}
        >
          {first.name}
        </Text>
        <Text className="text-center text-[11px] font-bold tabular-nums text-court-warning sm:text-xs md:text-sm">
          {first.rating} ELO
        </Text>
        <Text className="text-center text-[10px] text-court-muted sm:text-[11px]">
          {first.subtitle}
        </Text>
      </View>

      {third ? (
        <View
          className={`min-w-0 flex-1 items-center gap-1 rounded-2xl border px-2 py-3 sm:gap-1.5 sm:p-3.5 md:p-5 ${
            third.isMe
              ? "border-court-primary bg-court-surface-green"
              : "border-court-border bg-court-surface"
          }`}
        >
          <PodiumRank rankLabel="#3" rankClassName="text-court-muted" isMe={third.isMe} />
          <PlayerAvatar size={40} />
          <Text
            className="mt-1 text-center text-xs font-bold text-court-ink sm:text-sm md:text-base"
            numberOfLines={2}
          >
            {third.name}
          </Text>
          <Text className="text-center text-[11px] font-bold tabular-nums text-court-muted sm:text-xs md:text-sm">
            {third.rating} ELO
          </Text>
          <Text className="text-center text-[10px] text-court-muted sm:text-[11px]">
            {third.subtitle}
          </Text>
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
        <Text className="rounded bg-court-primary px-1.5 py-0.5 text-[10px] font-black text-court-on-primary">
          YOU
        </Text>
      ) : null}
    </View>
  );
}
