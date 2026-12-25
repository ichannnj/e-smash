import { useEffect, useState } from "react";
import { Pressable, Switch, Text, TextInput, View } from "react-native";
import type { RoomSnapshot } from "@esmash/shared";
import { AppButton } from "./ui/AppButton";
import { BottomSheetModal } from "./ui/BottomSheetModal";
import { useThemeColors } from "../lib/theme";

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
    requireCourtCheckIn: boolean;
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
  const colors = useThemeColors();
  const [name, setName] = useState(room?.name ?? "");
  const [venueName, setVenueName] = useState(room?.venueName ?? "");
  const [preferredType, setPreferredType] = useState<"DOUBLES" | "SINGLES">(
    room?.preferredType ?? "DOUBLES",
  );
  const [defaultFormat, setDefaultFormat] = useState<
    "SINGLE_SET_21" | "SINGLE_SET_30" | "BWF_BEST_OF_3"
  >(room?.defaultFormat ?? "SINGLE_SET_21");
  const [visibility, setVisibility] = useState<"PUBLIC" | "PRIVATE">(room?.visibility ?? "PUBLIC");
  const [requireCourtCheckIn, setRequireCourtCheckIn] = useState(room?.requireCourtCheckIn ?? true);

  useEffect(() => {
    if (!room || !visible) return;
    setName(room.name);
    setVenueName(room.venueName ?? "");
    setPreferredType(room.preferredType);
    setDefaultFormat(room.defaultFormat);
    setVisibility(room.visibility);
    setRequireCourtCheckIn(room.requireCourtCheckIn);
  }, [room, visible]);

  return (
    <BottomSheetModal visible={visible} onClose={onClose} busy={busy} title="Room & Match Settings">
      <View className="gap-1.5">
        <Text className="text-[11px] font-bold uppercase tracking-wider text-court-subtle">
          Room Name
        </Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Room name"
          placeholderTextColor={colors.subtle}
          className="rounded-xl border border-court-border bg-court-bg px-3.5 py-2.5 text-sm text-court-ink"
        />
      </View>

      <View className="gap-1.5">
        <Text className="text-[11px] font-bold uppercase tracking-wider text-court-subtle">
          Venue (Optional)
        </Text>
        <TextInput
          value={venueName}
          onChangeText={setVenueName}
          placeholder="Court / Club name"
          placeholderTextColor={colors.subtle}
          className="rounded-xl border border-court-border bg-court-bg px-3.5 py-2.5 text-sm text-court-ink"
        />
      </View>

      <View className="gap-1.5">
        <Text className="text-[11px] font-bold uppercase tracking-wider text-court-subtle">
          Next Match Mode
        </Text>
        <View className="flex-row flex-wrap gap-2">
          {(["DOUBLES", "SINGLES"] as const).map((mode) => {
            const active = preferredType === mode;
            return (
              <Pressable
                key={mode}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setPreferredType(mode)}
                className={`min-h-[44px] min-w-[110px] flex-1 items-center justify-center rounded-xl border px-2.5 py-2.5 ${
                  active
                    ? "border-court-primary bg-court-surface-green"
                    : "border-court-border bg-court-bg"
                }`}
              >
                <Text
                  className={`text-center text-xs font-bold ${active ? "text-court-primary" : "text-court-muted"}`}
                >
                  {mode === "DOUBLES" ? "2v2 Doubles" : "1v1 Singles"}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View className="gap-1.5">
        <Text className="text-[11px] font-bold uppercase tracking-wider text-court-subtle">
          Scoring & Sets
        </Text>
        <View className="flex-row flex-wrap gap-2">
          {FORMAT_OPTIONS.map((opt) => {
            const active = defaultFormat === opt.value;
            return (
              <Pressable
                key={opt.value}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setDefaultFormat(opt.value)}
                className={`min-h-[44px] min-w-[44px] justify-center rounded-xl border px-3 py-2 ${
                  active
                    ? "border-court-primary bg-court-surface-green"
                    : "border-court-border bg-court-bg"
                }`}
              >
                <Text
                  className={`text-xs font-bold ${active ? "text-court-primary" : "text-court-muted"}`}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View className="flex-row flex-wrap gap-2">
        {(["PUBLIC", "PRIVATE"] as const).map((vis) => {
          const active = visibility === vis;
          return (
            <Pressable
              key={vis}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setVisibility(vis)}
              className={`min-h-[44px] min-w-[110px] flex-1 items-center justify-center rounded-xl border px-2.5 py-2.5 ${
                active
                  ? "border-court-primary bg-court-surface-green"
                  : "border-court-border bg-court-bg"
              }`}
            >
              <Text
                className={`text-center text-xs font-bold ${active ? "text-court-primary" : "text-court-muted"}`}
              >
                {vis}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View className="flex-row items-center justify-between gap-3 rounded-xl border border-court-border bg-court-bg px-3.5 py-3">
        <View className="flex-1 gap-0.5">
          <Text className="text-xs font-bold text-court-ink">Require Court Check-In</Text>
          <Text className="text-[11px] text-court-muted">
            Called players must Lock In before the match starts.
          </Text>
        </View>
        <Switch
          accessibilityLabel="Require Court Check-In"
          value={requireCourtCheckIn}
          onValueChange={setRequireCourtCheckIn}
          trackColor={{ false: colors.border, true: colors.primary }}
          thumbColor={colors.isDark ? colors.ink : colors.surface}
        />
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
            requireCourtCheckIn,
          })
        }
      >
        Save Settings
      </AppButton>
    </BottomSheetModal>
  );
}
