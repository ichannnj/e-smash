import { useEffect } from "react";
import { Modal, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { RotateCcw } from "lucide-react-native";
import { AppButton } from "../ui/AppButton";
import { hapticWarning } from "../../lib/haptics";
import { isConfirmUrgent } from "../../lib/matchScoreboard";
import { useThemeColors } from "../../lib/theme";

export interface MatchConfirmModalProps {
  visible: boolean;
  winningTeam: 1 | 2;
  winnerName: string;
  team1Score: number;
  team2Score: number;
  secondsLeft: number;
  confirming: boolean;
  undoing: boolean;
  actionsDisabled: boolean;
  canConfirm?: boolean;
  canDispute?: boolean;
  awaitingOpponentConfirm?: boolean;
  onRequestClose: () => void;
  onConfirm: () => void;
  onUndo: () => void;
}

export function MatchConfirmModal({
  visible,
  winningTeam,
  winnerName,
  team1Score,
  team2Score,
  secondsLeft,
  confirming,
  undoing,
  actionsDisabled,
  canConfirm = true,
  canDispute = true,
  awaitingOpponentConfirm = false,
  onRequestClose,
  onConfirm,
  onUndo,
}: MatchConfirmModalProps) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const urgent = isConfirmUrgent(secondsLeft);

  useEffect(() => {
    if (visible && urgent) {
      void hapticWarning();
    }
  }, [visible, urgent]);

  const countdown = Math.max(0, secondsLeft);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onRequestClose}
      accessibilityViewIsModal
    >
      <View className="flex-1 justify-end bg-black/80 md:justify-center md:px-4">
        <View
          className="mx-auto w-full max-w-md gap-4 rounded-t-3xl border-t border-court-border bg-court-surface px-5 pt-3 md:rounded-3xl md:border md:p-6"
          style={{ paddingBottom: Math.max(insets.bottom, 20) + 8 }}
        >
          <View className="h-1 w-10 self-center rounded-full bg-court-border md:hidden" />

          <View
            className={`self-start rounded-md px-2.5 py-1 ${
              urgent ? "bg-court-danger-surface" : "bg-court-warning-surface"
            }`}
          >
            <Text
              className={`text-[10px] font-bold uppercase tracking-wider ${
                urgent ? "text-court-danger" : "text-court-warning"
              }`}
            >
              {urgent ? "Final Seconds" : "Match Point Reached"}
            </Text>
          </View>

          <View className="flex-row items-baseline justify-between">
            <View>
              <Text accessibilityRole="header" className="text-2xl font-black text-court-ink">
                Team {winningTeam} Wins
              </Text>
              <Text className="mt-0.5 text-sm font-bold text-court-accent">{winnerName}</Text>
            </View>
            <Text
              accessibilityLiveRegion="polite"
              className="text-3xl font-black text-court-accent"
            >
              {team1Score}–{team2Score}
            </Text>
          </View>

          <View
            className={`gap-2 rounded-2xl border p-4 ${
              urgent
                ? "border-court-danger-border bg-court-danger-surface"
                : "border-court-border bg-court-bg"
            }`}
          >
            <Text
              className={`text-[10px] font-bold uppercase tracking-wider ${
                urgent ? "text-court-danger" : "text-court-warning"
              }`}
            >
              {urgent ? "Auto-Confirming Now" : "60s Confirmation Window"}
            </Text>
            <Text
              accessibilityLiveRegion="polite"
              className={`text-sm font-bold ${urgent ? "text-court-danger" : "text-court-ink"}`}
            >
              Auto-confirming in {countdown}s
            </Text>
            <View className="h-1.5 w-full overflow-hidden rounded-full bg-court-border">
              <View
                className={`h-full rounded-full ${urgent ? "bg-court-danger" : "bg-court-warning"}`}
                style={{
                  width: `${Math.min(100, Math.max(0, (countdown / 60) * 100))}%`,
                }}
              />
            </View>
          </View>

          {awaitingOpponentConfirm ? (
            <View className="rounded-xl border border-court-border bg-court-bg px-4 py-3">
              <Text className="text-xs font-semibold text-court-muted">
                Ranked match — awaiting an opponent or non-playing Queuemaster to confirm, or
                auto-confirming in {countdown}s.
              </Text>
            </View>
          ) : canConfirm ? (
            <AppButton
              loading={confirming}
              loadingText="Confirming..."
              disabled={actionsDisabled && !confirming}
              onPress={onConfirm}
            >
              Confirm Result Now
            </AppButton>
          ) : null}

          {canDispute ? (
            <AppButton
              variant="ghost"
              loading={undoing}
              loadingText="Undoing..."
              disabled={actionsDisabled && !undoing}
              onPress={onUndo}
            >
              <View className="flex-row items-center gap-1.5">
                <RotateCcw size={14} color={colors.danger} />
                <Text className="text-xs font-bold text-court-danger">
                  Dispute / Undo Winning Point
                </Text>
              </View>
            </AppButton>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}
