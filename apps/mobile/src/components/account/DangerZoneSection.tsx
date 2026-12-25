import { Text, TextInput, View } from "react-native";
import { AppButton } from "../ui/AppButton";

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
  return (
    <View className="rounded-2xl border border-rose-500/40 bg-rose-950/20 p-5 gap-3">
      <Text className="text-base font-bold text-rose-300">Danger Zone</Text>
      <Text className="text-xs text-slate-400">
        Permanently delete your account. Type DELETE below to confirm.
      </Text>
      <TextInput
        value={deleteConfirm}
        onChangeText={onChangeDeleteConfirm}
        placeholder="Type DELETE"
        placeholderTextColor="#64748B"
        autoCapitalize="characters"
        className="rounded-xl border border-rose-500/40 bg-slate-950 px-4 py-3 text-sm text-white"
      />
      <AppButton
        variant="destructive"
        loading={loading}
        loadingText="Deleting..."
        disabled={disabled}
        onPress={onDelete}
      >
        Delete Account
      </AppButton>
    </View>
  );
}
