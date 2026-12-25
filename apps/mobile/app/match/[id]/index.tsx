import { useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, RotateCcw, Unlock } from "lucide-react-native";
import type { MatchView } from "@esmash/shared";
import { LiveScoreboardSkeleton } from "../../../src/components/skeletons/LiveScoreboardSkeleton";
import { MatchConfirmModal } from "../../../src/components/match/MatchConfirmModal";
import { ScoreTapCard } from "../../../src/components/match/ScoreTapCard";
import { UmpireStatusBanner } from "../../../src/components/match/UmpireStatusBanner";
import { AppButton, appButtonTextClass } from "../../../src/components/ui/AppButton";
import { apiFetch } from "../../../src/lib/api";
import { usePendingAction } from "../../../src/lib/actionLock";
import { activeSetScore, matchRules, teamDisplayName } from "../../../src/lib/matchScoreboard";
import { useAuthStore } from "../../../src/stores/authStore";

export default function LiveScoreboardScreen() {
  const { id: matchId } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const [lockToken, setLockToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { isPending, pending, run } = usePendingAction();
  const [secondsLeft, setSecondsLeft] = useState(60);
  const [refreshing, setRefreshing] = useState(false);
  const [confirmDismissed, setConfirmDismissed] = useState(false);

  const matchQuery = useQuery({
    queryKey: ["match", matchId],
    queryFn: () => apiFetch<MatchView>(`/matches/${matchId}`),
    enabled: Boolean(matchId),
    refetchInterval: 2500,
  });

  const match = matchQuery.data;
  const activeSet = activeSetScore(match);
  const rules = matchRules(match);
  const currentSeq = match?.currentSequence ?? 0;
  const isUmpire = Boolean(match?.umpireUserId && match.umpireUserId === user?.id);
  const anyPending = pending.size > 0;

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

  useEffect(() => {
    setConfirmDismissed(false);
  }, [match?.status, match?.confirmDeadline]);

  const refresh = async () => {
    setRefreshing(true);
    try {
      await matchQuery.refetch();
    } finally {
      setRefreshing(false);
    }
  };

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

  const refreshControl = (
    <RefreshControl
      refreshing={refreshing}
      onRefresh={() => void refresh()}
      tintColor="#A3E635"
      colors={["#A3E635"]}
    />
  );

  if (matchQuery.isPending) {
    return (
      <ScrollView
        className="flex-1 bg-court-bg"
        contentContainerClassName="flex-grow px-4 py-6 md:px-8 md:py-10"
        refreshControl={refreshControl}
      >
        <LiveScoreboardSkeleton />
      </ScrollView>
    );
  }

  if (!match) {
    const isError = matchQuery.isError;
    const message = isError
      ? matchQuery.error instanceof Error
        ? matchQuery.error.message
        : "Unable to load match."
      : "This match may have been removed or is not available to your account.";
    return (
      <ScrollView
        className="flex-1 bg-court-bg"
        contentContainerClassName="flex-grow justify-center px-4 py-6 md:px-8 md:py-10"
        refreshControl={refreshControl}
      >
        <View
          className={`mx-auto w-full max-w-md gap-4 rounded-2xl border p-5 ${
            isError ? "border-[#6B2133] bg-[#2A1219]" : "border-[#1E293B] bg-[#0F1623]"
          }`}
        >
          <Text className="text-lg font-bold text-white">
            {isError ? "Couldn't load match" : "Match unavailable"}
          </Text>
          <Text className={`text-sm ${isError ? "text-[#F87171]" : "text-[#8E9BB0]"}`}>
            {message}
          </Text>
          {isError ? (
            <AppButton
              loading={matchQuery.isFetching}
              loadingText="Retrying..."
              onPress={() => void refresh()}
            >
              Retry
            </AppButton>
          ) : (
            <AppButton variant="secondary" onPress={() => router.back()}>
              Go Back
            </AppButton>
          )}
        </View>
      </ScrollView>
    );
  }

  const statusLabel = match.status === "PENDING_CONFIRM" ? "PENDING" : (match.status ?? "LIVE");
  const displayError =
    error ??
    (matchQuery.isError
      ? matchQuery.error instanceof Error
        ? matchQuery.error.message
        : "Unable to refresh match."
      : null);
  const confirmVisible = isUmpire && match.status === "PENDING_CONFIRM" && !confirmDismissed;
  const scoreDisabled = !isUmpire || anyPending || match.status !== "LIVE";

  return (
    <ScrollView
      className="flex-1 bg-[#080C16]"
      contentContainerClassName="flex-grow px-4 py-6 md:px-8 md:py-10"
      refreshControl={refreshControl}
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
                {isUmpire ? "Live Umpire" : "Live Spectator"}
              </Text>
            </View>
            <View
              className={`rounded-md px-2.5 py-1 ${
                match.status === "PENDING_CONFIRM" ? "bg-[#291F0E]" : "bg-[#243B1B]"
              }`}
            >
              <Text
                className={`text-[10px] font-bold uppercase tracking-wider ${
                  match.status === "PENDING_CONFIRM" ? "text-[#F59E0B]" : "text-[#A3E635]"
                }`}
              >
                {statusLabel}
              </Text>
            </View>
          </View>
          <View className="md:flex-row md:items-baseline md:justify-between">
            <Text className="text-3xl font-black tracking-tight text-white md:text-4xl">
              Live Match
            </Text>
            <Text className="text-sm text-[#8E9BB0]">
              {match.matchType === "SINGLES" ? "Singles" : "Doubles"} ·{" "}
              {match.format.replaceAll("_", " ")}
            </Text>
          </View>
        </View>

        <UmpireStatusBanner
          isUmpire={isUmpire}
          claiming={isPending("claim")}
          claimDisabled={anyPending && !isPending("claim")}
          onClaim={() =>
            void runAction("claim", async () => {
              const res = await apiFetch<{ lockToken: string }>(
                `/matches/${matchId}/umpire/claim`,
                { method: "POST" },
              );
              setLockToken(res.lockToken);
            })
          }
        />

        {isUmpire && match.status === "PENDING_CONFIRM" && confirmDismissed ? (
          <AppButton variant="secondary" onPress={() => setConfirmDismissed(false)}>
            Review Result · {secondsLeft}s
          </AppButton>
        ) : null}

        {displayError ? (
          <View className="flex-row items-center justify-between gap-3 rounded-xl border border-[#6B2133] bg-[#2A1219] px-4 py-2.5">
            <Text className="flex-1 text-xs text-[#F87171]">{displayError}</Text>
            {matchQuery.isError ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Retry loading match"
                onPress={() => void refresh()}
                className="min-h-[44px] justify-center rounded-lg px-2 active:bg-[#351720]"
              >
                <Text className="text-xs font-bold text-[#F87171]">Retry</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        <View className="flex-row gap-3 md:gap-6">
          <ScoreTapCard
            team={1}
            teamName={teamDisplayName(match, 1)}
            score={activeSet.team1Score}
            isServing={match.servingTeam === 1}
            isReadOnly={!isUmpire}
            isLoading={isPending("score:1")}
            disabled={scoreDisabled}
            onScore={() => {
              if (!isUmpire) return;
              void runAction("score:1", () =>
                apiFetch(`/matches/${matchId}/score`, {
                  method: "POST",
                  body: JSON.stringify({ expectedSequence: currentSeq, scoringTeam: 1 }),
                }),
              );
            }}
          />
          <ScoreTapCard
            team={2}
            teamName={teamDisplayName(match, 2)}
            score={activeSet.team2Score}
            isServing={match.servingTeam === 2}
            isReadOnly={!isUmpire}
            isLoading={isPending("score:2")}
            disabled={scoreDisabled}
            onScore={() => {
              if (!isUmpire) return;
              void runAction("score:2", () =>
                apiFetch(`/matches/${matchId}/score`, {
                  method: "POST",
                  body: JSON.stringify({ expectedSequence: currentSeq, scoringTeam: 2 }),
                }),
              );
            }}
          />
        </View>

        <View className="items-center rounded-2xl border border-[#1E293B] bg-[#0F1623] py-3.5">
          <Text className="text-xs font-medium tracking-wide text-[#8E9BB0] md:text-sm">
            Set {match.currentSet} · Target {rules.targetPoints} · Cap {rules.capPoints}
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
                match.status === "COMPLETED"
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

      <MatchConfirmModal
        visible={confirmVisible}
        winningTeam={(match.winningTeam as 1 | 2) ?? 1}
        winnerName={teamDisplayName(match, (match.winningTeam as 1 | 2) ?? 1)}
        team1Score={activeSet.team1Score}
        team2Score={activeSet.team2Score}
        secondsLeft={secondsLeft}
        confirming={isPending("confirm")}
        undoing={isPending("undo-winning")}
        actionsDisabled={anyPending}
        onRequestClose={() => setConfirmDismissed(true)}
        onConfirm={() =>
          void runAction("confirm", () =>
            apiFetch(`/matches/${matchId}/confirm`, { method: "POST" }),
          )
        }
        onUndo={() =>
          void runAction("undo-winning", () =>
            apiFetch(`/matches/${matchId}/undo`, {
              method: "POST",
              body: JSON.stringify({ expectedSequence: currentSeq }),
            }),
          )
        }
      />
    </ScrollView>
  );
}
