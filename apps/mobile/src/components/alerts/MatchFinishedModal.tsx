import { useEffect, useMemo, useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import type { MatchFinishedPayload } from "@esmash/shared";
import { router } from "expo-router";
import { Share2, Trophy } from "lucide-react-native";
import { apiFetch } from "../../lib/api";
import { buildMatchVictoryShareViewModel } from "../../lib/shareCard/cardModels";
import { useThemeColors } from "../../lib/theme";
import { useEscapeKey } from "../../lib/useEscapeKey";
import { useAlertStore } from "../../stores/alertStore";
import { ShareCardModal } from "../share/ShareCardModal";
import { AppButton, appButtonTextClass } from "../ui/AppButton";

function winnerLabel(payload: MatchFinishedPayload): string {
  if (payload.winningTeam === 1 || payload.winningTeam === 2) {
    return `Team ${payload.winningTeam} wins`;
  }
  return "Match complete";
}

function ratingLabel(payload: MatchFinishedPayload): string | null {
  if (payload.ratingAfter === undefined || payload.ratingAfter === null) return null;
  const delta = payload.ratingDelta;
  if (delta === undefined || delta === null) return `New rating ${payload.ratingAfter}`;
  const sign = delta >= 0 ? "+" : "";
  return `${sign}${delta} rating → ${payload.ratingAfter}`;
}

export function MatchFinishedModal() {
  const colors = useThemeColors();
  const finished = useAlertStore((state) => state.finishedModal);
  const dismissFinished = useAlertStore((state) => state.dismissFinished);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    setError(null);
    setBusy(false);
    setShareOpen(false);
  }, [finished?.matchId, finished?.status]);

  const isPending = finished?.status === "PENDING_CONFIRM";
  const canDismiss = Boolean(finished) && !isPending && !busy;

  useEscapeKey(canDismiss && !shareOpen, dismissFinished);

  const shareViewModel = useMemo(() => {
    if (!finished) return null;
    return buildMatchVictoryShareViewModel({
      matchId: finished.matchId,
      courtLabel: finished.courtLabel,
      winningTeam: finished.winningTeam,
      sets: finished.setsJson,
      ratingAfter: finished.ratingAfter,
      ratingDelta: finished.ratingDelta,
    });
  }, [finished]);

  if (!finished) return null;

  const courtLabel = finished.courtLabel ?? "Court";
  const rating = ratingLabel(finished);

  const handleConfirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/matches/${finished.matchId}/confirm`, { method: "POST" });
      const current = useAlertStore.getState().finishedModal;
      if (current?.matchId === finished.matchId && current.status === "PENDING_CONFIRM") {
        dismissFinished();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not confirm result.");
    } finally {
      setBusy(false);
    }
  };

  const handleReturnToRoom = () => {
    const roomId = finished.roomId;
    dismissFinished();
    if (roomId) router.push(`/room/${roomId}`);
  };

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={canDismiss ? dismissFinished : () => {}}
      accessibilityViewIsModal
      statusBarTranslucent
    >
      <View className="flex-1 items-center justify-center px-4">
        {canDismiss ? (
          <Pressable
            testID="match-finished-backdrop"
            accessibilityRole="button"
            accessibilityLabel="Dismiss"
            onPress={dismissFinished}
            className="absolute inset-0 bg-black/80"
          />
        ) : (
          <View testID="match-finished-backdrop" className="absolute inset-0 bg-black/80" />
        )}
        <View className="w-full max-w-md gap-4 rounded-3xl border border-court-border bg-court-surface p-5">
          <View className="items-center gap-1.5">
            <View className="h-11 w-11 items-center justify-center rounded-full bg-court-surface-accent">
              <Trophy size={22} color={colors.accent} />
            </View>
            <Text className="text-[11px] font-bold uppercase tracking-[0.2em] text-court-accent">
              {isPending ? "Confirm Result" : "Match Finished"}
            </Text>
            <Text accessibilityRole="header" className="text-xl font-black text-court-ink">
              {courtLabel} · {winnerLabel(finished)}
            </Text>
          </View>

          <View className="gap-1.5 rounded-2xl border border-court-border bg-court-bg p-3.5">
            {finished.setsJson.map((set) => (
              <View key={set.setNumber} className="flex-row items-center justify-between">
                <Text className="text-xs font-semibold text-court-muted">Set {set.setNumber}</Text>
                <Text className="text-sm font-black text-court-ink">
                  {set.team1Score} – {set.team2Score}
                </Text>
              </View>
            ))}
            {rating ? (
              <Text className="mt-1 text-center text-xs font-bold text-court-primary">
                {rating}
              </Text>
            ) : null}
          </View>

          {isPending ? (
            <Text className="text-center text-xs text-court-muted">
              Confirm now to finalize the result and update ratings.
            </Text>
          ) : null}

          {error ? (
            <Text
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              className="text-center text-xs text-court-danger"
            >
              {error}
            </Text>
          ) : null}

          {isPending ? (
            <>
              <AppButton
                loading={busy}
                loadingText="Confirming..."
                onPress={() => void handleConfirm()}
              >
                Confirm Result
              </AppButton>
              <AppButton variant="ghost" size="sm" disabled={busy} onPress={dismissFinished}>
                Later
              </AppButton>
            </>
          ) : (
            <>
              <AppButton onPress={handleReturnToRoom}>Back to Room / Queue</AppButton>
              <AppButton variant="secondary" onPress={() => setShareOpen(true)}>
                <View className="flex-row items-center gap-2">
                  <Share2 size={16} color={colors.ink} />
                  <Text className={`text-sm font-semibold ${appButtonTextClass.secondary}`}>
                    Share Victory Card
                  </Text>
                </View>
              </AppButton>
              <AppButton variant="ghost" size="sm" onPress={dismissFinished}>
                Dismiss
              </AppButton>
            </>
          )}
        </View>
      </View>

      <ShareCardModal
        visible={shareOpen}
        onClose={() => setShareOpen(false)}
        viewModel={shareViewModel}
        closeLabel="Close match victory share"
      />
    </Modal>
  );
}
