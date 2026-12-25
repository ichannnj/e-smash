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
            second.isMe ? "border-[#10B981] bg-[#0C261D]" : "border-[#1E293B] bg-[#0F1623]"
          }`}
        >
          <PodiumRank rankLabel="#2" rankClassName="text-[#10B981]" isMe={second.isMe} />
          <PlayerAvatar size={44} />
          <Text className="mt-1 text-sm font-bold text-white md:text-base" numberOfLines={1}>
            {second.name}
          </Text>
          <Text className="text-xs font-bold text-[#10B981] md:text-sm">{second.rating} ELO</Text>
          <Text className="text-[11px] text-[#8E9BB0]">{second.subtitle}</Text>
        </View>
      ) : null}

      <View
        className={`flex-1 items-center gap-1.5 rounded-2xl border px-3.5 py-5 md:px-5 md:py-7 ${
          first.isMe ? "border-[#10B981] bg-[#0C261D]" : "border-[#4A3718] bg-[#1D1710]"
        }`}
      >
        <PodiumRank rankLabel="#1" rankClassName="text-[#F59E0B]" isMe={first.isMe} />
        <PlayerAvatar size={50} />
        <Text className="mt-1 text-base font-bold text-white md:text-lg" numberOfLines={1}>
          {first.name}
        </Text>
        <Text className="text-xs font-bold text-[#F59E0B] md:text-sm">{first.rating} ELO</Text>
        <Text className="text-[11px] text-[#8E9BB0]">{first.subtitle}</Text>
      </View>

      {third ? (
        <View
          className={`flex-1 items-center gap-1.5 rounded-2xl border p-3.5 md:p-5 ${
            third.isMe ? "border-[#10B981] bg-[#0C261D]" : "border-[#1E293B] bg-[#0F1623]"
          }`}
        >
          <PodiumRank rankLabel="#3" rankClassName="text-[#8E9BB0]" isMe={third.isMe} />
          <PlayerAvatar size={44} />
          <Text className="mt-1 text-sm font-bold text-white md:text-base" numberOfLines={1}>
            {third.name}
          </Text>
          <Text className="text-xs font-bold text-[#8E9BB0] md:text-sm">{third.rating} ELO</Text>
          <Text className="text-[11px] text-[#8E9BB0]">{third.subtitle}</Text>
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
        <Text className="rounded bg-[#10B981] px-1.5 py-0.5 text-[9px] font-black text-[#04120D]">
          YOU
        </Text>
      ) : null}
    </View>
  );
}
