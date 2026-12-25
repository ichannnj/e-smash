import { Pressable, Switch, Text, TextInput, View } from "react-native";
import type { MatchFormat, MatchType } from "@esmash/shared";
import { AppButton } from "./ui/AppButton";
import { BottomSheetModal } from "./ui/BottomSheetModal";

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
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      eyebrow="Room Setup"
      title="Host New Room"
    >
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
                courtCount === n ? "border-[#10B981] bg-[#0D231C]" : "border-[#1E293B] bg-[#080C16]"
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
                visibility === v ? "border-[#10B981] bg-[#0D231C]" : "border-[#1E293B] bg-[#080C16]"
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

      <AppButton className="mt-1" loading={busy} loadingText="Creating..." onPress={onCreate}>
        Create Room →
      </AppButton>
    </BottomSheetModal>
  );
}
