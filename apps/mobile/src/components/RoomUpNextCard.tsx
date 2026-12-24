import { Pressable, Text, View } from "react-native";
import { Pencil } from "lucide-react-native";
import type { CourtView, MatchView } from "@esmash/shared";
import { apiFetch } from "../lib/api";

function teamPlayers(match: MatchView, team: 1 | 2): string[] {
  const names = match.players
    .filter((p) => p.team === team)
    .map((p) => p.user?.displayName?.split(" ")[0] ?? "Guest");
  return names.length > 0 ? names : [`Team ${team}`];
}

function teamAvg(match: MatchView, team: 1 | 2): number {
  const list = match.players.filter((p) => p.team === team);
  if (list.length === 0) return 1200;
  return Math.round(list.reduce((sum, p) => sum + p.ratingBefore, 0) / list.length);
}

interface RoomUpNextCardProps {
  roomId: string;
  firstUpNext: MatchView | null;
  idleCourt?: CourtView;
  isQm: boolean;
  busy: boolean;
  runAction: (fn: () => Promise<unknown>) => Promise<void>;
  onManualQueue?: () => void;
}

export function RoomUpNextCard({
  roomId,
  firstUpNext,
  idleCourt,
  isQm,
  busy,
  runAction,
  onManualQueue,
}: RoomUpNextCardProps) {
  return (
    <View className="gap-3.5 rounded-2xl border border-[#164438] bg-[#0B221B] p-4">
      <View className="flex-row items-center justify-between">
        <Text className="text-[11px] font-bold uppercase tracking-widest text-[#A3E635]">
          Up Next · Skill Balanced
        </Text>
        <View className="rounded-md bg-[#163329] px-2.5 py-1">
          <Text className="text-[10px] font-bold uppercase tracking-wider text-[#10B981]">
            Wait Fair
          </Text>
        </View>
      </View>

      {firstUpNext ? (
        <View className="gap-2.5">
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-2">
              <Text className="text-[11px] font-bold uppercase tracking-wider text-[#8E9BB0]">
                Team 1
              </Text>
              <Text className="text-xs font-bold text-[#10B981]">
                {teamAvg(firstUpNext, 1)} avg
              </Text>
            </View>
            <View className="flex-row items-center gap-2">
              <Text className="text-[11px] font-bold uppercase tracking-wider text-[#8E9BB0]">
                Team 2
              </Text>
              <Text className="text-xs font-bold text-[#10B981]">
                {teamAvg(firstUpNext, 2)} avg
              </Text>
            </View>
          </View>

          <View className="flex-row items-center justify-between gap-2">
            <View className="flex-1 flex-row flex-wrap gap-1.5">
              {teamPlayers(firstUpNext, 1).map((name, idx) => (
                <View
                  key={`${name}-${idx}`}
                  className="flex-1 items-center rounded-xl border border-[#1E293B] bg-[#080C16] px-2.5 py-2"
                >
                  <Text className="text-xs font-bold text-white" numberOfLines={1}>
                    {name}
                  </Text>
                </View>
              ))}
            </View>
            <Text className="text-[10px] font-bold uppercase text-[#64748B]">VS</Text>
            <View className="flex-1 flex-row flex-wrap gap-1.5">
              {teamPlayers(firstUpNext, 2).map((name, idx) => (
                <View
                  key={`${name}-${idx}`}
                  className="flex-1 items-center rounded-xl border border-[#1E293B] bg-[#080C16] px-2.5 py-2"
                >
                  <Text className="text-xs font-bold text-white" numberOfLines={1}>
                    {name}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        </View>
      ) : (
        <Text className="text-xs text-[#8E9BB0]">
          No Up-Next match queued. Generate one when 4+ players are waiting.
        </Text>
      )}

      {isQm ? (
        <View className="gap-2.5">
          <View className="flex-row gap-2">
            <Pressable
              disabled={busy}
              onPress={() =>
                runAction(() =>
                  apiFetch(`/rooms/${roomId}/queue/generate`, {
                    method: "POST",
                    body: JSON.stringify({}),
                  }),
                )
              }
              className="flex-1 items-center rounded-xl border border-[#1E293B] bg-[#0F1623] py-2.5"
            >
              <Text className="text-xs font-bold text-white">Generate Match</Text>
            </Pressable>
            {onManualQueue ? (
              <Pressable
                disabled={busy}
                onPress={onManualQueue}
                className="items-center rounded-xl border border-[#1E293B] bg-[#0F1623] px-3.5 py-2.5"
              >
                <Text className="text-xs font-bold text-[#94A3B8]">Manual</Text>
              </Pressable>
            ) : null}
            {firstUpNext ? (
              <>
                <Pressable className="flex-row items-center justify-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#0F1623] px-3.5 py-2.5">
                  <Pencil size={12} color="#8E9BB0" />
                  <Text className="text-xs font-bold text-white">Override</Text>
                </Pressable>
                <Pressable
                  disabled={busy}
                  onPress={() =>
                    runAction(() =>
                      apiFetch(`/rooms/${roomId}/queue/up-next/${firstUpNext.id}`, {
                        method: "DELETE",
                      }),
                    )
                  }
                  className="items-center justify-center rounded-xl border border-[#6B2133] bg-[#2A1219] px-3.5 py-2.5"
                >
                  <Text className="text-xs font-bold text-[#F87171]">Cancel</Text>
                </Pressable>
              </>
            ) : null}
          </View>

          {firstUpNext && idleCourt ? (
            <Pressable
              disabled={busy}
              onPress={() =>
                runAction(() =>
                  apiFetch(`/rooms/${roomId}/courts/${idleCourt.id}/launch`, {
                    method: "POST",
                    body: JSON.stringify({ matchId: firstUpNext.id }),
                  }),
                )
              }
              className="items-center rounded-xl bg-[#10B981] py-3"
            >
              <Text className="text-sm font-bold text-[#04120D]">
                Launch to {idleCourt.label} →
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
