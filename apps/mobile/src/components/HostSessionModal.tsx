import { Modal, Pressable, Switch, Text, TextInput, View } from "react-native";
import { X } from "lucide-react-native";
import type { MatchFormat, MatchType } from "@esmash/shared";

const FORMATS: Array<{ key: MatchFormat; label: string }> = [
  { key: "SINGLE_SET_21", label: "21-pt Single Set" },
  { key: "SINGLE_SET_30", label: "30-pt" },
  { key: "BWF_BEST_OF_3", label: "Best of 3" },
];

interface HostSessionModalProps {
  visible: boolean;
  onClose: () => void;
  roomName: string;
  setRoomName: (v: string) => void;
  venueName: string;
  setVenueName: (v: string) => void;
  courtCount: number;
  setCourtCount: (v: number) => void;
  defaultFormat: MatchFormat;
  setDefaultFormat: (v: MatchFormat) => void;
  preferredType: MatchType;
  setPreferredType: (v: MatchType) => void;
  visibility: "PUBLIC" | "PRIVATE";
  setVisibility: (v: "PUBLIC" | "PRIVATE") => void;
  isRanked: boolean;
  setIsRanked: (v: boolean) => void;
  busy: boolean;
  onCreate: () => void;
}

export function HostSessionModal({
  visible,
  onClose,
  roomName,
  setRoomName,
  venueName,
  setVenueName,
  courtCount,
  setCourtCount,
  defaultFormat,
  setDefaultFormat,
  preferredType,
  setPreferredType,
  visibility,
  setVisibility,
  isRanked,
  setIsRanked,
  busy,
  onCreate,
}: HostSessionModalProps) {
  return (
    <Modal visible={visible} transparent animationType="slide">
      <View className="flex-1 justify-end bg-black/75 md:justify-center md:px-4">
        <View className="mx-auto w-full max-w-md rounded-t-[28px] border-t border-slate-800 bg-[#0F1623] px-5 pb-7 pt-3 gap-4 md:max-w-lg md:rounded-3xl md:border md:p-6">
          <View className="mx-auto mb-1 h-1 w-10 rounded-full bg-slate-600/70 md:hidden" />

          <View className="flex-row items-start justify-between">
            <View>
              <Text className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#A3E635]">
                Room Setup
              </Text>
              <Text className="mt-1 text-[24px] font-black tracking-tight text-white">
                Host New Session
              </Text>
            </View>
            <Pressable onPress={onClose} className="p-1">
              <X size={20} color="#94a3b8" />
            </Pressable>
          </View>

          <View className="gap-3.5">
            <View>
              <Text className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8E9BB0]">
                Room Name
              </Text>
              <TextInput
                value={roomName}
                onChangeText={setRoomName}
                placeholder="Tuesday Smash Night"
                placeholderTextColor="#64748b"
                className="rounded-xl border border-[#1E293B] bg-[#080C16] px-4 py-3.5 text-[15px] font-medium text-white"
              />
            </View>

            <View>
              <Text className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8E9BB0]">
                Venue
              </Text>
              <TextInput
                value={venueName}
                onChangeText={setVenueName}
                placeholder="Eastside Badminton Hall"
                placeholderTextColor="#64748b"
                className="rounded-xl border border-[#1E293B] bg-[#080C16] px-4 py-3.5 text-[15px] font-medium text-white"
              />
            </View>
          </View>

          <View className="gap-2">
            <Text className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8E9BB0]">
              Court Count
            </Text>
            <View className="flex-row gap-2">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <Pressable
                  key={n}
                  onPress={() => setCourtCount(n)}
                  className={`flex-1 items-center rounded-xl border py-2.5 ${
                    courtCount === n
                      ? "border-[#10B981] bg-[#0D231C]"
                      : "border-[#1E293B] bg-[#080C16]"
                  }`}
                >
                  <Text
                    className={`text-[13px] font-bold ${
                      courtCount === n ? "text-[#A3E635]" : "text-slate-200"
                    }`}
                  >
                    {n}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View className="gap-2">
            <Text className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8E9BB0]">
              Visibility
            </Text>
            <View className="flex-row gap-2">
              {(["PUBLIC", "PRIVATE"] as const).map((v) => (
                <Pressable
                  key={v}
                  onPress={() => setVisibility(v)}
                  className={`flex-1 items-center rounded-xl border py-3 ${
                    visibility === v
                      ? "border-[#10B981] bg-[#0D231C]"
                      : "border-[#1E293B] bg-[#080C16]"
                  }`}
                >
                  <Text
                    className={`text-[12px] font-bold ${
                      visibility === v ? "text-[#A3E635]" : "text-slate-200"
                    }`}
                  >
                    {v === "PUBLIC" ? "Public (Open)" : "Private (Invite Only)"}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View className="gap-2">
            <Text className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8E9BB0]">
              Scoring Format
            </Text>
            <View className="flex-row gap-2">
              {FORMATS.map((f) => (
                <Pressable
                  key={f.key}
                  onPress={() => setDefaultFormat(f.key)}
                  className={`flex-1 items-center rounded-xl border py-3 ${
                    defaultFormat === f.key
                      ? "border-[#10B981] bg-[#0D231C]"
                      : "border-[#1E293B] bg-[#080C16]"
                  }`}
                >
                  <Text
                    className={`text-[12px] font-bold ${
                      defaultFormat === f.key ? "text-[#A3E635]" : "text-slate-200"
                    }`}
                  >
                    {f.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View className="gap-2">
            <Text className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8E9BB0]">
              Match Mode
            </Text>
            <View className="flex-row gap-2.5">
              {(["DOUBLES", "SINGLES"] as MatchType[]).map((mode) => (
                <Pressable
                  key={mode}
                  onPress={() => setPreferredType(mode)}
                  className={`flex-1 items-center rounded-xl border py-3 ${
                    preferredType === mode
                      ? "border-[#10B981] bg-[#0D231C]"
                      : "border-[#1E293B] bg-[#080C16]"
                  }`}
                >
                  <Text
                    className={`text-[13px] font-bold ${
                      preferredType === mode ? "text-[#A3E635]" : "text-slate-200"
                    }`}
                  >
                    {mode === "DOUBLES" ? "Doubles" : "Singles"}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View className="flex-row items-center justify-between pt-1">
            <View>
              <Text className="text-[15px] font-bold text-white">Ranked</Text>
              <Text className="mt-0.5 text-[12.5px] text-[#8E9BB0]">
                Match results update player ELO.
              </Text>
            </View>
            <Switch
              value={isRanked}
              onValueChange={setIsRanked}
              trackColor={{ false: "#1e293b", true: "#10b981" }}
            />
          </View>

          <Pressable
            disabled={busy}
            onPress={onCreate}
            className="mt-1 items-center rounded-xl bg-[#10B981] py-4 active:bg-[#059669]"
          >
            <Text className="text-[15px] font-bold text-[#04120D]">
              {busy ? "Creating..." : "Create Session  →"}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
