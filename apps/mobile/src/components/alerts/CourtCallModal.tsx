import { useEffect, useState } from "react";
import { Modal, Text, View } from "react-native";
import type { CourtCallEventPayload, RoomSnapshot } from "@esmash/shared";
import { Clock } from "lucide-react-native";
import { apiFetch } from "../../lib/api";
import { useThemeColors } from "../../lib/theme";
import { useAlertStore } from "../../stores/alertStore";
import { useRoomStore } from "../../stores/roomStore";
import { AppButton } from "../ui/AppButton";

function secondsUntil(deadline: string): number {
  return Math.max(0, Math.ceil((new Date(deadline).getTime() - Date.now()) / 1000));
}

function TeamColumn({ players, team }: { players: CourtCallEventPayload["players"]; team: 1 | 2 }) {
  const members = players.filter((player) => player.team === team);
  return (
    <View className="flex-1 gap-1.5 rounded-2xl border border-court-border bg-court-bg p-3">
      <Text className="text-[10px] font-bold uppercase tracking-wider text-court-muted">
        Team {team}
      </Text>
      {members.map((player) => (
        <View key={player.participantId} className="flex-row items-center justify-between gap-2">
          <Text className="flex-1 text-xs font-bold text-court-ink" numberOfLines={1}>
            {player.displayName}
          </Text>
          {player.lockedInAt ? (
            <Text className="text-[10px] font-bold text-court-primary">✓</Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}

export function CourtCallModal() {
  const colors = useThemeColors();
  const courtCall = useAlertStore((state) => state.courtCall);
  const dismissCourtCall = useAlertStore((state) => state.dismissCourtCall);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    if (!courtCall) return;
    const deadline = courtCall.callDeadline;
    const update = () => setSecondsLeft(secondsUntil(deadline));
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [courtCall?.matchId, courtCall?.callAttempt, courtCall?.callDeadline]);

  useEffect(() => {
    setError(null);
    setBusy(false);
  }, [courtCall?.matchId, courtCall?.callAttempt]);

  if (!courtCall) return null;

  const lockedCount = courtCall.players.filter((player) => player.lockedInAt).length;
  const urgent = secondsLeft > 0 && secondsLeft <= 10;

  const handleLockIn = async () => {
    setBusy(true);
    setError(null);
    try {
      const snapshot = await apiFetch<RoomSnapshot>(`/matches/${courtCall.matchId}/lock-in`, {
        method: "POST",
      });
      if (snapshot?.id) useRoomStore.getState().setSnapshot(snapshot);
      const current = useAlertStore.getState().courtCall;
      if (current?.matchId === courtCall.matchId && current.callAttempt === courtCall.callAttempt) {
        dismissCourtCall();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not lock in. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={dismissCourtCall}
      accessibilityViewIsModal
      statusBarTranslucent
    >
      <View className="flex-1 items-center justify-center bg-black/80 px-4">
        <View className="w-full max-w-md gap-4 rounded-3xl border border-court-border bg-court-surface p-5">
          <View className="items-center gap-1">
            <Text className="text-[11px] font-bold uppercase tracking-[0.2em] text-court-accent">
              Court Call
            </Text>
            <Text accessibilityRole="header" className="text-2xl font-black text-court-ink">
              {courtCall.courtLabel}
            </Text>
            <View
              className={`mt-1 flex-row items-center gap-1.5 rounded-full px-3 py-1 ${
                urgent ? "bg-court-danger-surface" : "bg-court-surface-accent"
              }`}
            >
              <Clock size={13} color={urgent ? colors.danger : colors.accent} />
              <Text
                accessibilityLiveRegion="polite"
                className={`text-xs font-bold ${
                  urgent ? "text-court-danger" : "text-court-accent"
                }`}
              >
                {secondsLeft > 0 ? `${secondsLeft}s left` : "Time is up"}
              </Text>
            </View>
          </View>

          <View className="flex-row items-stretch gap-2">
            <TeamColumn players={courtCall.players} team={1} />
            <TeamColumn players={courtCall.players} team={2} />
          </View>

          <Text className="text-center text-xs text-court-muted">
            {lockedCount}/{courtCall.players.length} players checked in · All players must lock in
            to start
          </Text>

          {error ? (
            <Text
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              className="text-center text-xs text-court-danger"
            >
              {error}
            </Text>
          ) : null}

          <AppButton
            size="lg"
            loading={busy}
            loadingText="Locking In..."
            onPress={() => void handleLockIn()}
          >
            Lock In · I&apos;m at Court
          </AppButton>
          <AppButton variant="ghost" size="sm" disabled={busy} onPress={dismissCourtCall}>
            Dismiss
          </AppButton>
        </View>
      </View>
    </Modal>
  );
}
