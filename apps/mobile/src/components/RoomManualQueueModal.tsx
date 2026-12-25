import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { RoomSnapshot } from "@esmash/shared";
import { AppButton } from "./ui/AppButton";
import { BottomSheetModal } from "./ui/BottomSheetModal";

interface RoomManualQueueModalProps {
  visible: boolean;
  busy: boolean;
  room: RoomSnapshot | null;
  onClose: () => void;
  onSubmit: (payload: {
    matchType: "DOUBLES" | "SINGLES";
    team1ParticipantIds: string[];
    team2ParticipantIds: string[];
  }) => Promise<void>;
}

export function RoomManualQueueModal({
  visible,
  busy,
  room,
  onClose,
  onSubmit,
}: RoomManualQueueModalProps) {
  const [matchType, setMatchType] = useState<"DOUBLES" | "SINGLES">(
    room?.preferredType ?? "DOUBLES",
  );
  const [team1, setTeam1] = useState<string[]>([]);
  const [team2, setTeam2] = useState<string[]>([]);
  const [activeTeam, setActiveTeam] = useState<1 | 2>(1);

  useEffect(() => {
    if (!visible) return;
    setMatchType(room?.preferredType ?? "DOUBLES");
    setTeam1([]);
    setTeam2([]);
    setActiveTeam(1);
  }, [visible, room?.preferredType]);

  const maxPerTeam = matchType === "DOUBLES" ? 2 : 1;
  const activePlayers = (room?.participants ?? []).filter((p) => p.queueStatus === "WAITING");
  const hasFullTeams = team1.length === maxPerTeam && team2.length === maxPerTeam;

  const togglePlayer = (participantId: string) => {
    if (team1.includes(participantId)) {
      setTeam1((prev) => prev.filter((id) => id !== participantId));
      return;
    }
    if (team2.includes(participantId)) {
      setTeam2((prev) => prev.filter((id) => id !== participantId));
      return;
    }
    if (activeTeam === 1 && team1.length < maxPerTeam) {
      const next = [...team1, participantId];
      setTeam1(next);
      if (next.length >= maxPerTeam && team2.length < maxPerTeam) setActiveTeam(2);
      return;
    }
    if (activeTeam === 2 && team2.length < maxPerTeam) {
      setTeam2((prev) => [...prev, participantId]);
    }
  };

  return (
    <BottomSheetModal visible={visible} onClose={onClose} busy={busy} title="Manual Queue">
      <View className="flex-row gap-2">
        {(["DOUBLES", "SINGLES"] as const).map((mode) => {
          const active = matchType === mode;
          return (
            <Pressable
              key={mode}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => {
                setMatchType(mode);
                setTeam1([]);
                setTeam2([]);
                setActiveTeam(1);
              }}
              className={`min-h-[44px] min-w-[44px] flex-1 items-center justify-center rounded-xl border py-2 ${
                active
                  ? "border-court-primary bg-court-surface-green"
                  : "border-court-border bg-court-bg"
              }`}
            >
              <Text
                className={`text-xs font-bold ${active ? "text-court-primary" : "text-court-muted"}`}
              >
                {mode === "DOUBLES" ? "2v2 Doubles" : "1v1 Singles"}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View className="flex-row gap-2">
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: activeTeam === 1 }}
          onPress={() => setActiveTeam(1)}
          className={`min-h-[44px] min-w-[44px] flex-1 justify-center rounded-xl border p-2.5 ${
            activeTeam === 1
              ? "border-court-primary bg-court-surface-green"
              : "border-court-border bg-court-bg"
          }`}
        >
          <Text className="text-[11px] font-bold text-court-muted">
            TEAM 1 ({team1.length}/{maxPerTeam})
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: activeTeam === 2 }}
          onPress={() => setActiveTeam(2)}
          className={`min-h-[44px] min-w-[44px] flex-1 justify-center rounded-xl border p-2.5 ${
            activeTeam === 2
              ? "border-court-primary bg-court-surface-green"
              : "border-court-border bg-court-bg"
          }`}
        >
          <Text className="text-[11px] font-bold text-court-muted">
            TEAM 2 ({team2.length}/{maxPerTeam})
          </Text>
        </Pressable>
      </View>

      <View className="gap-1.5">
        {activePlayers.length === 0 ? (
          <Text className="py-4 text-center text-xs text-court-subtle">
            No active players available.
          </Text>
        ) : (
          activePlayers.map((p) => {
            const inTeam1 = team1.includes(p.id);
            const inTeam2 = team2.includes(p.id);
            const name = p.user?.displayName ?? p.guestName ?? "Guest";
            return (
              <Pressable
                key={p.id}
                accessibilityRole="button"
                accessibilityState={{ selected: inTeam1 || inTeam2 }}
                onPress={() => togglePlayer(p.id)}
                className={`min-h-[44px] min-w-[44px] flex-row items-center justify-between rounded-xl border px-3.5 py-2.5 ${
                  inTeam1 || inTeam2
                    ? "border-court-primary bg-court-surface-green"
                    : "border-court-border bg-court-bg"
                }`}
              >
                <Text className="text-xs font-bold text-court-ink">{name}</Text>
                {inTeam1 ? (
                  <Text className="text-[11px] font-bold text-court-primary">Team 1</Text>
                ) : inTeam2 ? (
                  <Text className="text-[11px] font-bold text-court-info">Team 2</Text>
                ) : (
                  <Text className="text-[11px] text-court-subtle">Tap to add</Text>
                )}
              </Pressable>
            );
          })
        )}
      </View>

      <AppButton
        disabled={!hasFullTeams}
        loading={busy}
        loadingText="Queuing..."
        onPress={() =>
          onSubmit({
            matchType,
            team1ParticipantIds: team1,
            team2ParticipantIds: team2,
          })
        }
      >
        Queue Match
      </AppButton>
    </BottomSheetModal>
  );
}
