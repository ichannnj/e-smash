import { useEffect, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import type { RoomSnapshot } from "@esmash/shared";
import { AppButton } from "./ui/AppButton";
import { BottomSheetModal } from "./ui/BottomSheetModal";

interface RoomSettingsModalProps {
  visible: boolean;
  busy: boolean;
  room: RoomSnapshot | null;
  onClose: () => void;
  onSave: (patch: {
    name: string;
    venueName: string | null;
    preferredType: "DOUBLES" | "SINGLES";
    defaultFormat: "SINGLE_SET_21" | "SINGLE_SET_30" | "BWF_BEST_OF_3";
    visibility: "PUBLIC" | "PRIVATE";
  }) => Promise<void>;
}

const FORMAT_OPTIONS: Array<{
  value: "SINGLE_SET_21" | "SINGLE_SET_30" | "BWF_BEST_OF_3";
  label: string;
}> = [
  { value: "SINGLE_SET_21", label: "1 Set · 21 pts" },
  { value: "SINGLE_SET_30", label: "1 Set · 30 pts" },
  { value: "BWF_BEST_OF_3", label: "Best of 3 · 21 pts" },
];

export function RoomSettingsModal({
  visible,
  busy,
  room,
  onClose,
  onSave,
}: RoomSettingsModalProps) {
  const [name, setName] = useState(room?.name ?? "");
  const [venueName, setVenueName] = useState(room?.venueName ?? "");
  const [preferredType, setPreferredType] = useState<"DOUBLES" | "SINGLES">(
    room?.preferredType ?? "DOUBLES",
  );
  const [defaultFormat, setDefaultFormat] = useState<
    "SINGLE_SET_21" | "SINGLE_SET_30" | "BWF_BEST_OF_3"
  >(room?.defaultFormat ?? "SINGLE_SET_21");
  const [visibility, setVisibility] = useState<"PUBLIC" | "PRIVATE">(room?.visibility ?? "PUBLIC");

  useEffect(() => {
    if (!room || !visible) return;
    setName(room.name);
    setVenueName(room.venueName ?? "");
    setPreferredType(room.preferredType);
    setDefaultFormat(room.defaultFormat);
    setVisibility(room.visibility);
  }, [room, visible]);

  return (
    <BottomSheetModal visible={visible} onClose={onClose} title="Room & Match Settings">
      <View className="gap-1.5">
        <Text className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
          Room Name
        </Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Room name"
          placeholderTextColor="#475569"
          className="rounded-xl border border-[#1E293B] bg-[#080C16] px-3.5 py-2.5 text-sm text-white"
        />
      </View>

      <View className="gap-1.5">
        <Text className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
          Venue (Optional)
        </Text>
        <TextInput
          value={venueName}
          onChangeText={setVenueName}
          placeholder="Court / Club name"
          placeholderTextColor="#475569"
          className="rounded-xl border border-[#1E293B] bg-[#080C16] px-3.5 py-2.5 text-sm text-white"
        />
      </View>

      <View className="gap-1.5">
        <Text className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
          Next Match Mode
        </Text>
        <View className="flex-row gap-2">
          {(["DOUBLES", "SINGLES"] as const).map((mode) => {
            const active = preferredType === mode;
            return (
              <Pressable
                key={mode}
                onPress={() => setPreferredType(mode)}
                className={`flex-1 items-center rounded-xl border py-2.5 ${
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
      </View>

      <View className="gap-1.5">
        <Text className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
          Scoring & Sets
        </Text>
        <View className="flex-row flex-wrap gap-2">
          {FORMAT_OPTIONS.map((opt) => {
            const active = defaultFormat === opt.value;
            return (
              <Pressable
                key={opt.value}
                onPress={() => setDefaultFormat(opt.value)}
                className={`rounded-xl border px-3 py-2 ${
                  active ? "border-[#10B981] bg-[#0C261D]" : "border-[#1E293B] bg-[#080C16]"
                }`}
              >
                <Text
                  className={`text-xs font-bold ${active ? "text-[#10B981]" : "text-[#94A3B8]"}`}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View className="flex-row gap-2">
        {(["PUBLIC", "PRIVATE"] as const).map((vis) => {
          const active = visibility === vis;
          return (
            <Pressable
              key={vis}
              onPress={() => setVisibility(vis)}
              className={`flex-1 items-center rounded-xl border py-2.5 ${
                active ? "border-[#10B981] bg-[#0C261D]" : "border-[#1E293B] bg-[#080C16]"
              }`}
            >
              <Text className={`text-xs font-bold ${active ? "text-[#10B981]" : "text-[#94A3B8]"}`}>
                {vis}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <AppButton
        disabled={!name.trim()}
        loading={busy}
        loadingText="Saving..."
        onPress={() =>
          onSave({
            name: name.trim(),
            venueName: venueName.trim() || null,
            preferredType,
            defaultFormat,
            visibility,
          })
        }
      >
        Save Settings
      </AppButton>
    </BottomSheetModal>
  );
}
