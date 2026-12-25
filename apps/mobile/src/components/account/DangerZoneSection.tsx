import { Text, TextInput, View } from "react-native";
import { HoldToConfirmButton } from "../ui/HoldToConfirmButton";
import { useThemeColors } from "../../lib/theme";

interface DangerZoneSectionProps {
  deleteConfirm: string;
  onChangeDeleteConfirm: (value: string) => void;
  loading: boolean;
  disabled: boolean;
  onDelete: () => void;
}

export function DangerZoneSection({
  deleteConfirm,
  onChangeDeleteConfirm,
  loading,
  disabled,
  onDelete,
}: DangerZoneSectionProps) {
  const colors = useThemeColors();
  return (
    <View className="rounded-2xl border border-court-danger/40 bg-court-danger-surface/20 p-5 gap-3">
      <Text accessibilityRole="header" className="text-base font-bold text-court-danger">
        Danger Zone
      </Text>
      <Text className="text-xs text-court-muted">
        Permanently delete your account. Type DELETE below to confirm.
      </Text>
      <TextInput
        value={deleteConfirm}
        onChangeText={onChangeDeleteConfirm}
        placeholder="Type DELETE"
        placeholderTextColor={colors.subtle}
        autoCapitalize="characters"
        className="rounded-xl border border-court-danger/40 bg-court-bg px-4 py-3 text-sm text-court-ink"
      />
      <HoldToConfirmButton
        variant="destructive"
        label="Hold to Delete Account"
        holdLabel="Deleting..."
        loading={loading}
        loadingText="Deleting..."
        disabled={disabled}
        onConfirm={onDelete}
      />
    </View>
  );
}
