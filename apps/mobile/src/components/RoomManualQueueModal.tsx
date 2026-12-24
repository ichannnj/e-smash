import { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import type { RoomSnapshot } from "@esmash/shared";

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

  const canSubmit = team1.length === maxPerTeam && team2.length === maxPerTeam && !busy;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/80 md:justify-center md:px-4">
        <View className="mx-auto max-h-[85%] w-full max-w-md gap-4 rounded-t-3xl border-t border-[#1E293B] bg-[#0F1623] px-5 pb-7 pt-4 md:rounded-3xl md:border md:p-6">
          <View className="flex-row items-center justify-between">
            <Text className="text-lg font-extrabold text-white">Manual Queue</Text>
            <Pressable onPress={onClose} className="px-2 py-1">
              <Text className="text-xs font-bold text-[#94A3B8]">Close</Text>
            </Pressable>
          </View>

          <View className="flex-row gap-2">
            {(["DOUBLES", "SINGLES"] as const).map((mode) => {
              const active = matchType === mode;
              return (
                <Pressable
                  key={mode}
                  onPress={() => {
                    setMatchType(mode);
                    setTeam1([]);
                    setTeam2([]);
                    setActiveTeam(1);
                  }}
                  className={`flex-1 items-center rounded-xl border py-2 ${
                    active ? "border-[#10B981] bg-[#0C261D]" : "border-[#1E293B] bg-[#080C16]"
                  }`}
                >
                  <Text
                    className={`text-xs font-bold ${active ? "text-[#10B981]" : "text-[#94A3B8]"}`}
                  >
                    {mode === "DOUBLES" ? "2v2 Doubles" : "1v1 Singles"}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View className="flex-row gap-2">
            <Pressable
              onPress={() => setActiveTeam(1)}
              className={`flex-1 rounded-xl border p-2.5 ${
                activeTeam === 1 ? "border-[#10B981] bg-[#0C261D]" : "border-[#1E293B] bg-[#080C16]"
              }`}
            >
              <Text className="text-[11px] font-bold text-[#94A3B8]">
                TEAM 1 ({team1.length}/{maxPerTeam})
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setActiveTeam(2)}
              className={`flex-1 rounded-xl border p-2.5 ${
                activeTeam === 2 ? "border-[#10B981] bg-[#0C261D]" : "border-[#1E293B] bg-[#080C16]"
              }`}
            >
              <Text className="text-[11px] font-bold text-[#94A3B8]">
                TEAM 2 ({team2.length}/{maxPerTeam})
              </Text>
            </Pressable>
          </View>

          <ScrollView className="max-h-60">
            <View className="gap-1.5">
              {activePlayers.length === 0 ? (
                <Text className="py-4 text-center text-xs text-[#64748B]">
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
                      onPress={() => togglePlayer(p.id)}
                      className={`flex-row items-center justify-between rounded-xl border px-3.5 py-2.5 ${
                        inTeam1 || inTeam2
                          ? "border-[#10B981] bg-[#0C261D]"
                          : "border-[#1E293B] bg-[#080C16]"
                      }`}
                    >
                      <Text className="text-xs font-bold text-white">{name}</Text>
                      {inTeam1 ? (
                        <Text className="text-[11px] font-bold text-[#10B981]">Team 1</Text>
                      ) : inTeam2 ? (
                        <Text className="text-[11px] font-bold text-[#38BDF8]">Team 2</Text>
                      ) : (
                        <Text className="text-[11px] text-[#64748B]">Tap to add</Text>
                      )}
                    </Pressable>
                  );
                })
              )}
            </View>
          </ScrollView>

          <Pressable
            disabled={!canSubmit}
            onPress={() =>
              onSubmit({
                matchType,
                team1ParticipantIds: team1,
                team2ParticipantIds: team2,
              })
            }
            className={`items-center rounded-2xl py-3.5 ${
              canSubmit ? "bg-[#10B981]" : "bg-[#1E293B]"
            }`}
          >
            <Text
              className={`text-sm font-bold ${canSubmit ? "text-[#04120D]" : "text-[#64748B]"}`}
            >
              Queue Match
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
