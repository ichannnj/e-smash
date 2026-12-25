import { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import type { MatchType, MatchView, RoomParticipantView, RoomSnapshot } from "@esmash/shared";
import { AppButton } from "../ui/AppButton";

interface RoomOverrideModalProps {
  visible: boolean;
  busy: boolean;
  match: MatchView | null;
  room: RoomSnapshot | null;
  onClose: () => void;
  onSubmit: (payload: {
    matchType: MatchType;
    team1UserIds: string[];
    team2UserIds: string[];
  }) => Promise<void>;
}

function maxTeamSize(matchType: MatchType): number {
  return matchType === "DOUBLES" ? 2 : 1;
}

function playerName(participant: RoomParticipantView): string {
  return participant.user?.displayName ?? participant.guestName ?? "Guest";
}

export function RoomOverrideModal({
  visible,
  busy,
  match,
  room,
  onClose,
  onSubmit,
}: RoomOverrideModalProps) {
  const [matchType, setMatchType] = useState<MatchType>(match?.matchType ?? "DOUBLES");
  const [team1, setTeam1] = useState<string[]>([]);
  const [team2, setTeam2] = useState<string[]>([]);
  const [activeTeam, setActiveTeam] = useState<1 | 2>(1);

  useEffect(() => {
    if (!visible || !match) return;
    const participants = room?.participants ?? [];
    const selectableIds = new Set(participants.filter((p) => Boolean(p.userId)).map((p) => p.id));
    const limit = maxTeamSize(match.matchType);
    const initialTeam = (team: 1 | 2) =>
      match.players
        .filter((p) => p.team === team && selectableIds.has(p.participantId))
        .map((p) => p.participantId)
        .slice(0, limit);

    setMatchType(match.matchType);
    setTeam1(initialTeam(1));
    setTeam2(initialTeam(2));
    setActiveTeam(1);
    // Only reset when the modal opens for a different match/format.
  }, [visible, match?.id, match?.matchType]);

  const maxPerTeam = maxTeamSize(matchType);
  const participants = room?.participants ?? [];
  const selectablePlayers = participants.filter(
    (p) => Boolean(p.userId) && p.queueStatus !== "LEFT" && p.queueStatus !== "PLAYING",
  );
  const hasFullTeams = team1.length === maxPerTeam && team2.length === maxPerTeam;
  const hasUnsupportedPlayers = Boolean(match?.players.some((p) => !p.userId));

  const changeMatchType = (next: MatchType) => {
    setMatchType(next);
    const limit = maxTeamSize(next);
    setTeam1((prev) => prev.slice(0, limit));
    setTeam2((prev) => prev.slice(0, limit));
    setActiveTeam(1);
  };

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

  const submit = () => {
    const participantById = new Map(participants.map((p) => [p.id, p]));
    const toUserIds = (ids: string[]) =>
      ids.map((id) => participantById.get(id)?.userId).filter((id): id is string => Boolean(id));

    const team1UserIds = toUserIds(team1);
    const team2UserIds = toUserIds(team2);
    if (team1UserIds.length !== team1.length || team2UserIds.length !== team2.length) return;

    void onSubmit({ matchType, team1UserIds, team2UserIds });
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/80 md:justify-center md:px-4">
        <View className="mx-auto max-h-[88%] w-full max-w-md gap-4 rounded-t-3xl border-t border-court-border bg-court-surface px-5 pb-7 pt-4 md:rounded-3xl md:border md:p-6">
          <View className="flex-row items-center justify-between">
            <View>
              <Text className="text-lg font-extrabold text-white">QM Override</Text>
              <Text className="text-[11px] text-court-muted">
                Adjust the Up-Next teams before launch.
              </Text>
            </View>
            <AppButton size="sm" variant="ghost" onPress={onClose}>
              Close
            </AppButton>
          </View>

          <View className="flex-row gap-2">
            {(["DOUBLES", "SINGLES"] as const).map((mode) => {
              const active = matchType === mode;
              return (
                <Pressable
                  key={mode}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => changeMatchType(mode)}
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

          <ScrollView className="max-h-64">
            <View className="gap-1.5">
              {selectablePlayers.length === 0 ? (
                <Text className="py-4 text-center text-xs text-court-subtle">
                  No eligible players available.
                </Text>
              ) : (
                selectablePlayers.map((p) => {
                  const inTeam1 = team1.includes(p.id);
                  const inTeam2 = team2.includes(p.id);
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
                      <Text className="text-xs font-bold text-white">{playerName(p)}</Text>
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
          </ScrollView>

          {hasUnsupportedPlayers ? (
            <Text className="text-[11px] text-court-muted">
              Walk-in guests cannot be selected in a QM Override. Pick registered players for both
              teams.
            </Text>
          ) : null}

          <AppButton
            disabled={!hasFullTeams}
            loading={busy}
            loadingText="Saving..."
            onPress={submit}
          >
            Save Override
          </AppButton>
        </View>
      </View>
    </Modal>
  );
}
