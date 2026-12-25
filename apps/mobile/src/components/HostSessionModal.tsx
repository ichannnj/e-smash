import { Pressable, Switch, Text, TextInput, View } from "react-native";
import type { MatchFormat, MatchType } from "@esmash/shared";
import { AppButton } from "./ui/AppButton";
import { BottomSheetModal } from "./ui/BottomSheetModal";
import { useThemeColors } from "../lib/theme";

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
  const colors = useThemeColors();
  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      busy={busy}
      eyebrow="Room Setup"
      title="Host New Room"
    >
      <View className="gap-3.5">
        <View>
          <Text className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-court-muted">
            Room Name
          </Text>
          <TextInput
            value={roomName}
            onChangeText={setRoomName}
            placeholder="Tuesday Smash Night"
            placeholderTextColor={colors.subtle}
            className="rounded-xl border border-court-border bg-court-bg px-4 py-3.5 text-[15px] font-medium text-court-ink"
          />
        </View>

        <View>
          <Text className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-court-muted">
            Venue
          </Text>
          <TextInput
            value={venueName}
            onChangeText={setVenueName}
            placeholder="Eastside Badminton Hall"
            placeholderTextColor={colors.subtle}
            className="rounded-xl border border-court-border bg-court-bg px-4 py-3.5 text-[15px] font-medium text-court-ink"
          />
        </View>
      </View>

      <View className="gap-2">
        <Text className="text-[11px] font-semibold uppercase tracking-[0.14em] text-court-muted">
          Court Count
        </Text>
        <View className="flex-row flex-wrap gap-2">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <Pressable
              key={n}
              accessibilityRole="button"
              accessibilityState={{ selected: courtCount === n }}
              onPress={() => setCourtCount(n)}
              className={`min-h-[44px] min-w-[44px] flex-1 items-center justify-center rounded-xl border py-2.5 ${
                courtCount === n
                  ? "border-court-primary bg-court-surface-green"
                  : "border-court-border bg-court-bg"
              }`}
            >
              <Text
                className={`text-[13px] font-bold ${
                  courtCount === n ? "text-court-accent" : "text-court-ink"
                }`}
              >
                {n}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View className="gap-2">
        <Text className="text-[11px] font-semibold uppercase tracking-[0.14em] text-court-muted">
          Visibility
        </Text>
        <View className="flex-row flex-wrap gap-2">
          {(["PUBLIC", "PRIVATE"] as const).map((v) => (
            <Pressable
              key={v}
              accessibilityRole="button"
              accessibilityState={{ selected: visibility === v }}
              onPress={() => setVisibility(v)}
              className={`min-h-[44px] min-w-[120px] flex-1 items-center justify-center rounded-xl border px-2.5 py-2.5 ${
                visibility === v
                  ? "border-court-primary bg-court-surface-green"
                  : "border-court-border bg-court-bg"
              }`}
            >
              <Text
                className={`text-center text-[12px] font-bold ${
                  visibility === v ? "text-court-accent" : "text-court-ink"
                }`}
              >
                {v === "PUBLIC" ? "Public (Open)" : "Private (Invite Only)"}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View className="gap-2">
        <Text className="text-[11px] font-semibold uppercase tracking-[0.14em] text-court-muted">
          Scoring Format
        </Text>
        <View className="flex-row flex-wrap gap-2">
          {FORMATS.map((f) => (
            <Pressable
              key={f.key}
              accessibilityRole="button"
              accessibilityState={{ selected: defaultFormat === f.key }}
              onPress={() => setDefaultFormat(f.key)}
              className={`min-h-[44px] min-w-[92px] flex-1 items-center justify-center rounded-xl border px-2 py-2.5 ${
                defaultFormat === f.key
                  ? "border-court-primary bg-court-surface-green"
                  : "border-court-border bg-court-bg"
              }`}
            >
              <Text
                className={`text-center text-[12px] font-bold ${
                  defaultFormat === f.key ? "text-court-accent" : "text-court-ink"
                }`}
              >
                {f.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View className="gap-2">
        <Text className="text-[11px] font-semibold uppercase tracking-[0.14em] text-court-muted">
          Match Mode
        </Text>
        <View className="flex-row gap-2.5">
          {(["DOUBLES", "SINGLES"] as MatchType[]).map((mode) => (
            <Pressable
              key={mode}
              accessibilityRole="button"
              accessibilityState={{ selected: preferredType === mode }}
              onPress={() => setPreferredType(mode)}
              className={`min-h-[44px] min-w-[44px] flex-1 items-center justify-center rounded-xl border py-3 ${
                preferredType === mode
                  ? "border-court-primary bg-court-surface-green"
                  : "border-court-border bg-court-bg"
              }`}
            >
              <Text
                className={`text-[13px] font-bold ${
                  preferredType === mode ? "text-court-accent" : "text-court-ink"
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
          <Text className="text-[15px] font-bold text-court-ink">Ranked</Text>
          <Text className="mt-0.5 text-[12.5px] text-court-muted">
            Match results update player ELO.
          </Text>
        </View>
        <Switch
          accessibilityRole="switch"
          accessibilityLabel="Ranked match"
          accessibilityState={{ checked: isRanked }}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          value={isRanked}
          onValueChange={setIsRanked}
          trackColor={{ false: colors.border, true: colors.primary }}
          thumbColor={colors.isDark ? colors.ink : colors.surface}
        />
      </View>

      <AppButton className="mt-1" loading={busy} loadingText="Creating..." onPress={onCreate}>
        Create Room →
      </AppButton>
    </BottomSheetModal>
  );
}
