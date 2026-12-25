import { useEffect, useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, Lock, RotateCcw, Unlock } from "lucide-react-native";
import type { MatchView } from "@esmash/shared";
import { CourtWireframe, ShuttlecockLogo } from "../../../src/components/LoginArtwork";
import { LiveScoreboardSkeleton } from "../../../src/components/skeletons/LiveScoreboardSkeleton";
import { AppButton, appButtonTextClass } from "../../../src/components/ui/AppButton";
import { apiFetch } from "../../../src/lib/api";
import { usePendingAction } from "../../../src/lib/actionLock";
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
  const { isPending, pending, run } = usePendingAction();
  const [secondsLeft, setSecondsLeft] = useState(60);

  const matchQuery = useQuery({
    queryKey: ["match", matchId],
    queryFn: () => apiFetch<MatchView>(`/matches/${matchId}`),
    enabled: Boolean(matchId),
    refetchInterval: 2500,
  });

  const match = matchQuery.data;
  const activeSet = match?.setsJson?.[match.setsJson.length - 1] ?? {
    setNumber: 1,
    team1Score: 0,
    team2Score: 0,
  };
  const currentSeq = match?.currentSequence ?? 0;
  const isUmpire = Boolean(match?.umpireUserId && match.umpireUserId === user?.id);

  useEffect(() => {
    if (match?.status !== "PENDING_CONFIRM" || !match.confirmDeadline) return;
    const update = () => {
      const diff = Math.max(
        0,
        Math.ceil((new Date(match.confirmDeadline!).getTime() - Date.now()) / 1000),
      );
      setSecondsLeft(diff);
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [match?.status, match?.confirmDeadline]);

  const runAction = async (key: string, fn: () => Promise<unknown>) => {
    setError(null);
    await run(key, async () => {
      try {
        await fn();
        await queryClient.invalidateQueries({ queryKey: ["match", matchId] });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Action failed");
      }
    });
  };

  if (matchQuery.isPending) {
    return (
      <ScrollView
        className="flex-1 bg-court-bg"
        contentContainerClassName="flex-grow px-4 py-6 md:px-8 md:py-10"
      >
        <LiveScoreboardSkeleton />
      </ScrollView>
    );
  }

  const anyPending = pending.size > 0;
  const servingTeam: 1 | 2 = activeSet.team1Score >= activeSet.team2Score ? 1 : 2;

  return (
    <ScrollView
      className="flex-1 bg-[#080C16]"
      contentContainerClassName="flex-grow px-4 py-6 md:px-8 md:py-10"
    >
      <View className="mx-auto w-full max-w-md gap-5 md:max-w-4xl md:gap-6">
        <View className="gap-2">
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-2">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Back"
                onPress={() => router.back()}
                className="min-h-[44px] min-w-[44px] items-center justify-center rounded-xl active:bg-[#0F1623]"
              >
                <ChevronLeft size={20} color="#F8FAFC" />
              </Pressable>
              <Text className="text-[11px] font-bold uppercase tracking-widest text-[#A3E635]">
                Live Umpire
              </Text>
            </View>
            <View
              className={`rounded-md px-2.5 py-1 ${
                match?.status === "PENDING_CONFIRM" ? "bg-[#291F0E]" : "bg-[#243B1B]"
              }`}
            >
              <Text
                className={`text-[10px] font-bold uppercase tracking-wider ${
                  match?.status === "PENDING_CONFIRM" ? "text-[#F59E0B]" : "text-[#A3E635]"
                }`}
              >
                {match?.status === "PENDING_CONFIRM" ? "PENDING" : (match?.status ?? "LIVE")}
              </Text>
            </View>
          </View>
          <View className="md:flex-row md:items-baseline md:justify-between">
            <Text className="text-3xl font-black tracking-tight text-white md:text-4xl">
              Live Match
            </Text>
            <Text className="text-sm text-[#8E9BB0]">
              {match?.matchType === "SINGLES" ? "Singles" : "Doubles"} ·{" "}
              {match?.format ? match.format.replaceAll("_", " ") : "Single Set to 21"}
            </Text>
          </View>
        </View>

        {!isUmpire ? (
          <AppButton
            variant="secondary"
            loading={isPending("claim")}
            loadingText="Claiming..."
            disabled={anyPending && !isPending("claim")}
            onPress={() =>
              void runAction("claim", async () => {
                const res = await apiFetch<{ lockToken: string }>(
                  `/matches/${matchId}/umpire/claim`,
                  { method: "POST" },
                );
                setLockToken(res.lockToken);
              })
            }
          >
            <View className="flex-row items-center gap-2">
              <Lock size={15} color="#F59E0B" />
              <Text className={`text-xs font-bold ${appButtonTextClass.secondary}`}>
                Tap to Claim Umpire Lock
              </Text>
            </View>
          </AppButton>
        ) : (
          <View className="flex-row items-center justify-between rounded-2xl border border-[#1E293B] bg-[#0F1623] px-4 py-3.5">
            <View className="flex-row items-center gap-2.5">
              <Lock size={15} color="#38BDF8" />
              <Text className="text-xs font-bold text-white">Umpire: You · Locked</Text>
            </View>
            <Text className="text-[10px] font-bold uppercase tracking-wider text-[#38BDF8]">
              Exclusive
            </Text>
          </View>
        )}

        {error ? (
          <View className="rounded-xl border border-[#6B2133] bg-[#2A1219] px-4 py-2.5">
            <Text className="text-xs text-[#F87171]">{error}</Text>
          </View>
        ) : null}

        <View className="flex-row gap-3 md:gap-6">
          <Pressable
            disabled={anyPending || match?.status !== "LIVE"}
            accessibilityRole="button"
            accessibilityState={{
              disabled: anyPending || match?.status !== "LIVE",
              busy: isPending("score:1"),
            }}
            onPress={() =>
              void runAction("score:1", () =>
                apiFetch(`/matches/${matchId}/score`, {
                  method: "POST",
                  body: JSON.stringify({ expectedSequence: currentSeq, scoringTeam: 1 }),
                }),
              )
            }
            className="relative flex-1 items-center overflow-hidden rounded-2xl border border-[#164438] bg-[#0B221B] px-3 py-6 active:bg-[#0D2A21] md:px-6 md:py-10 disabled:opacity-70"
          >
            <View className="pointer-events-none absolute inset-x-0 top-14 items-center opacity-50">
              <CourtWireframe />
            </View>
            <Text className="self-start text-[10px] font-bold uppercase tracking-widest text-[#A3E635] md:text-xs">
              Team 1
            </Text>
            <Text
              className="mt-1 self-start text-sm font-bold text-white md:text-lg"
              numberOfLines={1}
            >
              {teamNames(match, 1)}
            </Text>
            <Text className="my-6 text-7xl font-black text-[#A3E635] md:my-8 md:text-8xl">
              {activeSet.team1Score}
            </Text>
            <View className="mb-4 h-7 justify-center">
              {servingTeam === 1 ? (
                <View className="flex-row items-center gap-1.5 rounded-lg bg-[#243B1B] px-3 py-1">
                  <ShuttlecockLogo size={12} />
                  <Text className="text-[10px] font-bold uppercase tracking-widest text-[#A3E635]">
                    Serving
                  </Text>
                </View>
              ) : null}
            </View>
            <View className="min-h-[44px] w-full flex-row items-center justify-center gap-1.5 border-t border-[#164438] pt-3.5">
              {isPending("score:1") ? (
                <>
                  <ActivityIndicator size="small" color="#A3E635" />
                  <Text className="text-xs font-bold uppercase tracking-widest text-[#A3E635] md:text-sm">
                    Syncing...
                  </Text>
                </>
              ) : (
                <Text className="text-xs font-bold uppercase tracking-widest text-[#A3E635] md:text-sm">
                  +1 Point
                </Text>
              )}
            </View>
          </Pressable>

          <Pressable
            disabled={anyPending || match?.status !== "LIVE"}
            accessibilityRole="button"
            accessibilityState={{
              disabled: anyPending || match?.status !== "LIVE",
              busy: isPending("score:2"),
            }}
            onPress={() =>
              void runAction("score:2", () =>
                apiFetch(`/matches/${matchId}/score`, {
                  method: "POST",
                  body: JSON.stringify({ expectedSequence: currentSeq, scoringTeam: 2 }),
                }),
              )
            }
            className="relative flex-1 items-center overflow-hidden rounded-2xl border border-[#1E293B] bg-[#0F1623] px-3 py-6 active:bg-[#131D2E] md:px-6 md:py-10 disabled:opacity-70"
          >
            <View className="pointer-events-none absolute inset-x-0 top-14 items-center opacity-35">
              <CourtWireframe />
            </View>
            <Text className="self-start text-[10px] font-bold uppercase tracking-widest text-[#38BDF8] md:text-xs">
              Team 2
            </Text>
            <Text
              className="mt-1 self-start text-sm font-bold text-white md:text-lg"
              numberOfLines={1}
            >
              {teamNames(match, 2)}
            </Text>
            <Text className="my-6 text-7xl font-black text-white md:my-8 md:text-8xl">
              {activeSet.team2Score}
            </Text>
            <View className="mb-4 h-7 justify-center">
              {servingTeam === 2 ? (
                <View className="flex-row items-center gap-1.5 rounded-lg bg-[#0E2439] px-3 py-1">
                  <ShuttlecockLogo size={12} />
                  <Text className="text-[10px] font-bold uppercase tracking-widest text-[#38BDF8]">
                    Serving
                  </Text>
                </View>
              ) : null}
            </View>
            <View className="min-h-[44px] w-full flex-row items-center justify-center gap-1.5 border-t border-[#1E293B] pt-3.5">
              {isPending("score:2") ? (
                <>
                  <ActivityIndicator size="small" color="#38BDF8" />
                  <Text className="text-xs font-bold uppercase tracking-widest text-[#38BDF8] md:text-sm">
                    Syncing...
                  </Text>
                </>
              ) : (
                <Text className="text-xs font-bold uppercase tracking-widest text-[#38BDF8] md:text-sm">
                  +1 Point
                </Text>
              )}
            </View>
          </Pressable>
        </View>

        <View className="items-center rounded-2xl border border-[#1E293B] bg-[#0F1623] py-3.5">
          <Text className="text-xs font-medium tracking-wide text-[#8E9BB0] md:text-sm">
            Set {match?.currentSet ?? 1} · Target 21 · Cap 30 · Sync Seq #{currentSeq}
          </Text>
        </View>

        {isUmpire ? (
          <View className="gap-2.5 md:flex-row">
            <AppButton
              className="md:flex-1"
              variant="destructive"
              loading={isPending("undo")}
              loadingText="Undoing..."
              disabled={
                (anyPending && !isPending("undo")) ||
                currentSeq === 0 ||
                match?.status === "COMPLETED"
              }
              onPress={() =>
                void runAction("undo", () =>
                  apiFetch(`/matches/${matchId}/undo`, {
                    method: "POST",
                    body: JSON.stringify({ expectedSequence: currentSeq }),
                  }),
                )
              }
            >
              <View className="flex-row items-center gap-2">
                <RotateCcw size={15} color="#F87171" />
                <Text className={`text-sm font-bold ${appButtonTextClass.destructive}`}>
                  Undo Last Point
                </Text>
              </View>
            </AppButton>

            <AppButton
              className="md:flex-1"
              variant="secondary"
              loading={isPending("release")}
              loadingText="Releasing..."
              disabled={anyPending && !isPending("release")}
              onPress={() =>
                void runAction("release", async () => {
                  await apiFetch(`/matches/${matchId}/umpire/release`, {
                    method: "POST",
                    body: JSON.stringify({ lockToken: lockToken ?? undefined }),
                  });
                  setLockToken(null);
                })
              }
            >
              <View className="flex-row items-center gap-2">
                <Unlock size={15} color="#8E9BB0" />
                <Text className={`text-sm font-bold ${appButtonTextClass.secondary}`}>
                  Release Umpire
                </Text>
              </View>
            </AppButton>
          </View>
        ) : null}
      </View>

      <Modal
        visible={isUmpire && match?.status === "PENDING_CONFIRM"}
        transparent
        animationType="slide"
      >
        <View className="flex-1 justify-end bg-black/80 md:justify-center md:px-4">
          <View className="mx-auto w-full max-w-md gap-4 rounded-t-3xl border-t border-[#1E293B] bg-[#0F1623] px-5 pb-7 pt-3 md:rounded-3xl md:border md:p-6">
            <View className="h-1 w-10 self-center rounded-full bg-[#334155] md:hidden" />

            <View className="self-start rounded-md bg-[#291F0E] px-2.5 py-1">
              <Text className="text-[10px] font-bold uppercase tracking-wider text-[#F59E0B]">
                Match Point Reached
              </Text>
            </View>

            <View className="flex-row items-baseline justify-between">
              <View>
                <Text className="text-2xl font-black text-white">
                  Team {match?.winningTeam ?? 1} Wins
                </Text>
                <Text className="mt-0.5 text-sm font-bold text-[#A3E635]">
                  {teamNames(match, (match?.winningTeam as 1 | 2) ?? 1)}
                </Text>
              </View>
              <Text className="text-3xl font-black text-[#A3E635]">
                {activeSet.team1Score}–{activeSet.team2Score}
              </Text>
            </View>

            <View className="gap-2 rounded-2xl border border-[#1E293B] bg-[#080C16] p-4">
              <Text className="text-[10px] font-bold uppercase tracking-wider text-[#F59E0B]">
                60s Confirmation Window
              </Text>
              <Text className="text-sm font-bold text-white">
                Auto-confirming in {secondsLeft}s
              </Text>
              <View className="h-1.5 w-full overflow-hidden rounded-full bg-[#1E293B]">
                <View
                  className="h-full rounded-full bg-[#F59E0B]"
                  style={{ width: `${Math.min(100, Math.max(0, (secondsLeft / 60) * 100))}%` }}
                />
              </View>
            </View>

            <AppButton
              loading={isPending("confirm")}
              loadingText="Confirming..."
              disabled={anyPending && !isPending("confirm")}
              onPress={() =>
                void runAction("confirm", () =>
                  apiFetch(`/matches/${matchId}/confirm`, { method: "POST" }),
                )
              }
            >
              Confirm Result Now
            </AppButton>

            <AppButton
              variant="ghost"
              loading={isPending("undo-winning")}
              loadingText="Undoing..."
              disabled={anyPending && !isPending("undo-winning")}
              onPress={() =>
                void runAction("undo-winning", () =>
                  apiFetch(`/matches/${matchId}/undo`, {
                    method: "POST",
                    body: JSON.stringify({ expectedSequence: currentSeq }),
                  }),
                )
              }
            >
              <View className="flex-row items-center gap-1.5">
                <RotateCcw size={14} color="#F87171" />
                <Text className="text-xs font-bold text-[#F87171]">Undo Winning Point</Text>
              </View>
            </AppButton>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}
