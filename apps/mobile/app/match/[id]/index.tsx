import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2, Lock, RotateCcw, Unlock } from "lucide-react-native";
import type { MatchView } from "@esmash/shared";
import { apiFetch } from "../../../src/lib/api";
import { useAuthStore } from "../../../src/stores/authStore";

function teamNames(match: MatchView | undefined, team: 1 | 2): string {
  if (!match) return `Team ${team}`;
  return (
    match.players
      .filter((p) => p.team === team)
      .map((p) => p.user?.displayName ?? "Guest")
      .join(" & ") || `Team ${team}`
  );
}

export default function LiveScoreboardScreen() {
  const { id: matchId } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const [lockToken, setLockToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const matchQuery = useQuery({
    queryKey: ["match", matchId],
    queryFn: () => apiFetch<MatchView>(`/matches/${matchId}`),
    enabled: Boolean(matchId),
    refetchInterval: 3000,
  });

  const match = matchQuery.data;
  const activeSet = match?.setsJson?.[match.setsJson.length - 1] ?? {
    setNumber: 1,
    team1Score: 0,
    team2Score: 0,
  };
  const currentSeq = match?.currentSequence ?? 0;
  const isUmpire = Boolean(match?.umpireUserId && match.umpireUserId === user?.id);

  const runAction = async (fn: () => Promise<unknown>) => {
    setError(null);
    setBusy(true);
    try {
      await fn();
      await queryClient.invalidateQueries({ queryKey: ["match", matchId] });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView className="flex-1 bg-slate-950" contentContainerClassName="px-4 py-6">
      <View className="mx-auto w-full max-w-md gap-5">
        <View className="flex-row items-center justify-between">
          <Pressable onPress={() => router.back()} className="rounded-xl bg-slate-900 p-2.5">
            <ArrowLeft size={18} color="#f8fafc" />
          </Pressable>
          <View className="items-center">
            <Text className="text-sm font-bold text-slate-100">
              {match?.matchType ?? "DOUBLES"} · Set {match?.currentSet ?? 1}
            </Text>
            <Text className="text-xs text-slate-400">Seq #{currentSeq}</Text>
          </View>
          <View className="rounded-full bg-slate-900 px-3 py-1.5">
            <Text className="text-xs font-bold text-emerald-400">{match?.status ?? "LIVE"}</Text>
          </View>
        </View>

        {!isUmpire ? (
          <Pressable
            disabled={busy}
            onPress={() =>
              runAction(async () => {
                const res = await apiFetch<{ lockToken: string }>(
                  `/matches/${matchId}/umpire/claim`,
                  {
                    method: "POST",
                  },
                );
                setLockToken(res.lockToken);
              })
            }
            className="flex-row items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 py-3"
          >
            <Lock size={16} color="#f59e0b" />
            <Text className="text-sm font-bold text-amber-400">Claim Umpire Lock</Text>
          </Pressable>
        ) : (
          <View className="flex-row items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5">
            <Text className="text-xs font-bold text-emerald-400">Umpire: You · Locked</Text>
            <Pressable
              disabled={busy}
              onPress={() =>
                runAction(async () => {
                  await apiFetch(`/matches/${matchId}/umpire/release`, {
                    method: "POST",
                    body: JSON.stringify({ lockToken: lockToken ?? undefined }),
                  });
                  setLockToken(null);
                })
              }
              className="flex-row items-center gap-1"
            >
              <Unlock size={14} color="#94a3b8" />
              <Text className="text-xs font-semibold text-slate-300">Release</Text>
            </Pressable>
          </View>
        )}

        {error ? (
          <View className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5">
            <Text className="text-xs text-rose-300">{error}</Text>
          </View>
        ) : null}

        <View className="flex-row gap-3">
          <Pressable
            disabled={busy || match?.status !== "LIVE"}
            onPress={() =>
              runAction(() =>
                apiFetch(`/matches/${matchId}/score`, {
                  method: "POST",
                  body: JSON.stringify({ expectedSequence: currentSeq, scoringTeam: 1 }),
                }),
              )
            }
            className="flex-1 items-center rounded-2xl border border-emerald-500/40 bg-slate-900 py-10 active:bg-slate-800"
          >
            <Text className="px-2 text-center text-xs font-bold text-slate-300">
              {teamNames(match, 1)}
            </Text>
            <Text className="my-4 text-7xl font-black text-emerald-400">
              {activeSet.team1Score}
            </Text>
            <Text className="text-xs font-bold uppercase tracking-wider text-emerald-300">
              +1 Point
            </Text>
          </Pressable>

          <Pressable
            disabled={busy || match?.status !== "LIVE"}
            onPress={() =>
              runAction(() =>
                apiFetch(`/matches/${matchId}/score`, {
                  method: "POST",
                  body: JSON.stringify({ expectedSequence: currentSeq, scoringTeam: 2 }),
                }),
              )
            }
            className="flex-1 items-center rounded-2xl border border-sky-500/40 bg-slate-900 py-10 active:bg-slate-800"
          >
            <Text className="px-2 text-center text-xs font-bold text-slate-300">
              {teamNames(match, 2)}
            </Text>
            <Text className="my-4 text-7xl font-black text-sky-400">{activeSet.team2Score}</Text>
            <Text className="text-xs font-bold uppercase tracking-wider text-sky-300">
              +1 Point
            </Text>
          </Pressable>
        </View>

        <Pressable
          disabled={busy || currentSeq === 0 || match?.status === "COMPLETED"}
          onPress={() =>
            runAction(() =>
              apiFetch(`/matches/${matchId}/undo`, {
                method: "POST",
                body: JSON.stringify({ expectedSequence: currentSeq }),
              }),
            )
          }
          className="flex-row items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 py-3.5"
        >
          <RotateCcw size={16} color="#f8fafc" />
          <Text className="text-sm font-bold text-slate-100">Undo Last Point</Text>
        </Pressable>

        {match?.status === "PENDING_CONFIRM" ? (
          <View className="rounded-2xl border border-amber-500/50 bg-amber-500/10 p-5 gap-3">
            <Text className="text-base font-extrabold text-amber-300">
              Match Point Reached · Team {match.winningTeam} Wins!
            </Text>
            <Text className="text-xs text-slate-300">
              60s Confirmation Window active (BullMQ auto-confirm). Confirm now to update ELO &
              Leaderboards.
            </Text>
            <Pressable
              disabled={busy}
              onPress={() =>
                runAction(() =>
                  apiFetch(`/matches/${matchId}/confirm`, {
                    method: "POST",
                  }),
                )
              }
              className="flex-row items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3.5"
            >
              <CheckCircle2 size={18} color="#020617" />
              <Text className="text-sm font-bold text-slate-950">Confirm Result Now</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}
