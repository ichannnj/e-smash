import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Play, Sparkles, Wifi, WifiOff } from "lucide-react-native";
import type { LeaderboardEntry, MatchView, RoomSnapshot } from "@esmash/shared";
import { apiFetch } from "../../../src/lib/api";
import { connectRoomSocket } from "../../../src/sockets/roomSocket";
import { useAuthStore } from "../../../src/stores/authStore";
import { useRoomStore } from "../../../src/stores/roomStore";

function teamLabel(match: MatchView, team: 1 | 2): string {
  const names = match.players
    .filter((p) => p.team === team)
    .map((p) => p.user?.displayName ?? "Guest");
  return names.join(" & ") || `Team ${team}`;
}

export default function RoomLobbyScreen() {
  const { id: roomId } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const { snapshot, isConnected, setSnapshot } = useRoomStore();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const roomQuery = useQuery({
    queryKey: ["room", roomId],
    queryFn: () => apiFetch<RoomSnapshot>(`/rooms/${roomId}`),
    enabled: Boolean(roomId),
  });

  const leaderboardQuery = useQuery({
    queryKey: ["stats", "session", roomId],
    queryFn: () => apiFetch<LeaderboardEntry[]>(`/stats/leaderboards/session/${roomId}?limit=3`),
    enabled: Boolean(roomId),
  });

  useEffect(() => {
    if (roomQuery.data) {
      setSnapshot(roomQuery.data);
    }
  }, [roomQuery.data, setSnapshot]);

  useEffect(() => {
    if (!roomId) return;
    return connectRoomSocket(roomId);
  }, [roomId]);

  const myParticipant = snapshot?.participants.find((p) => p.userId === user?.id);
  const isQm = myParticipant?.role === "HOST_QM" || myParticipant?.role === "CO_QM";
  const upNextMatches = (snapshot?.matches ?? []).filter((m) => m.status === "UP_NEXT");
  const firstUpNext = upNextMatches[0] ?? null;

  const runAction = async (fn: () => Promise<unknown>) => {
    setError(null);
    setBusy(true);
    try {
      await fn();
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
            <Text className="text-base font-bold text-slate-50">{snapshot?.name ?? "Room"}</Text>
            <Text className="text-xs font-bold tracking-widest text-emerald-400">
              CODE: {snapshot?.code ?? "---"}
            </Text>
          </View>
          <View className="flex-row items-center gap-1 rounded-full bg-slate-900 px-3 py-1.5">
            {isConnected ? (
              <Wifi size={14} color="#10b981" />
            ) : (
              <WifiOff size={14} color="#f43f5e" />
            )}
            <Text className="text-[11px] font-bold text-slate-300">
              {isConnected ? "LIVE" : "OFFLINE"}
            </Text>
          </View>
        </View>

        {error ? (
          <View className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5">
            <Text className="text-xs font-medium text-rose-300">{error}</Text>
          </View>
        ) : null}

        <View className="gap-2.5">
          <Text className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Courts
          </Text>
          {(snapshot?.courts ?? []).map((court) => {
            const active = court.currentMatch;
            const activeSet = active?.setsJson?.[active.setsJson.length - 1];
            return (
              <View
                key={court.id}
                className={`rounded-2xl border p-4 ${
                  active
                    ? "border-emerald-500/40 bg-slate-900"
                    : "border-dashed border-slate-800 bg-slate-900/50"
                }`}
              >
                <View className="flex-row items-center justify-between">
                  <Text className="text-sm font-bold text-slate-100">{court.label}</Text>
                  <Text
                    className={`text-xs font-bold ${
                      active ? "text-emerald-400" : "text-slate-500"
                    }`}
                  >
                    {active ? active.status : "IDLE"}
                  </Text>
                </View>

                {active ? (
                  <View className="mt-3 gap-3">
                    <View className="flex-row items-center justify-between">
                      <Text className="flex-1 text-sm font-semibold text-slate-200">
                        {teamLabel(active, 1)}
                      </Text>
                      <Text className="mx-3 text-lg font-extrabold text-emerald-400">
                        {activeSet?.team1Score ?? 0} – {activeSet?.team2Score ?? 0}
                      </Text>
                      <Text className="flex-1 text-right text-sm font-semibold text-slate-200">
                        {teamLabel(active, 2)}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => router.push(`/match/${active.id}`)}
                      className="items-center rounded-xl bg-emerald-500 py-2.5"
                    >
                      <Text className="text-xs font-bold text-slate-950">Open Live Scoreboard</Text>
                    </Pressable>
                  </View>
                ) : isQm && firstUpNext ? (
                  <Pressable
                    disabled={busy}
                    onPress={() =>
                      runAction(() =>
                        apiFetch(`/rooms/${roomId}/courts/${court.id}/launch`, {
                          method: "POST",
                          body: JSON.stringify({ matchId: firstUpNext.id }),
                        }),
                      )
                    }
                    className="mt-3 flex-row items-center justify-center gap-1.5 rounded-xl bg-lime-400 py-2.5"
                  >
                    <Play size={14} color="#020617" />
                    <Text className="text-xs font-bold text-slate-950">Launch Up-Next Match</Text>
                  </Pressable>
                ) : (
                  <Text className="mt-2 text-xs text-slate-500">Waiting for Up-Next match</Text>
                )}
              </View>
            );
          })}
        </View>

        <View className="rounded-2xl border border-slate-800 bg-slate-900 p-4 gap-3">
          <View className="flex-row items-center justify-between">
            <Text className="text-xs font-semibold uppercase tracking-wider text-sky-400">
              Up-Next Queue ({upNextMatches.length})
            </Text>
            {isQm ? (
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
                className="flex-row items-center gap-1 rounded-lg bg-emerald-500/15 px-3 py-1.5"
              >
                <Sparkles size={13} color="#10b981" />
                <Text className="text-xs font-bold text-emerald-400">Generate Match</Text>
              </Pressable>
            ) : null}
          </View>

          {firstUpNext ? (
            <View className="rounded-xl border border-slate-800 bg-slate-950 p-3.5">
              <Text className="text-xs font-semibold text-slate-400">
                {firstUpNext.matchType} · {firstUpNext.format}
              </Text>
              <Text className="mt-1 text-sm font-bold text-slate-100">
                {teamLabel(firstUpNext, 1)} vs {teamLabel(firstUpNext, 2)}
              </Text>
            </View>
          ) : (
            <Text className="text-xs text-slate-500">
              No Up-Next match queued. Need 4 waiting players for Doubles.
            </Text>
          )}
        </View>

        <View className="gap-2.5">
          <Text className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Players ({snapshot?.participants.length ?? 0})
          </Text>
          {(snapshot?.participants ?? []).map((p) => {
            const isMe = p.userId === user?.id;
            const nextStatus = p.queueStatus === "PAUSED" ? "WAITING" : "BENCHED";
            return (
              <View
                key={p.id}
                className="flex-row items-center justify-between rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-3"
              >
                <View>
                  <Text className="text-sm font-semibold text-slate-100">
                    {p.user?.displayName ?? p.guestName ?? "Player"} {isMe ? "(You)" : ""}
                  </Text>
                  <Text className="text-xs text-slate-400">
                    {p.effectiveRating} ELO · {p.gamesPlayed} played · {p.queueStatus}
                  </Text>
                </View>
                {(isMe || isQm) &&
                p.userId &&
                (p.queueStatus === "WAITING" || p.queueStatus === "PAUSED") ? (
                  <Pressable
                    disabled={busy}
                    onPress={() =>
                      runAction(() =>
                        apiFetch(`/rooms/${roomId}/queue/bench/${p.userId}`, {
                          method: "PATCH",
                          body: JSON.stringify({ status: nextStatus }),
                        }),
                      )
                    }
                    className="rounded-lg border border-slate-700 px-3 py-1.5"
                  >
                    <Text className="text-xs font-semibold text-slate-300">
                      {p.queueStatus === "PAUSED" ? "Ready" : "Bench"}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            );
          })}
        </View>

        {(leaderboardQuery.data?.length ?? 0) > 0 ? (
          <View className="rounded-2xl border border-slate-800 bg-slate-900 p-4 gap-2">
            <Text className="text-xs font-semibold uppercase tracking-wider text-amber-400">
              Session Top 3
            </Text>
            {leaderboardQuery.data!.map((entry) => (
              <View key={entry.userId} className="flex-row justify-between">
                <Text className="text-xs font-semibold text-slate-200">
                  #{entry.rank} {entry.user?.displayName ?? "Player"}
                </Text>
                <Text className="text-xs font-bold text-emerald-400">{entry.wins}W</Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}
