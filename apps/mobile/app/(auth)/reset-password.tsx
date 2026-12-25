import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { validatePassword } from "@esmash/shared";
import { completePasswordRecovery } from "../../src/auth/session";
import { mapSupabaseAuthError } from "../../src/components/auth/authError";
import { AppButton } from "../../src/components/ui/AppButton";
import { usePendingAction } from "../../src/lib/actionLock";
import { useThemeColors } from "../../src/lib/theme";
import { useAuthStore } from "../../src/stores/authStore";

export default function ResetPasswordScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const status = useAuthStore((s) => s.status);
  const setRecoveryPending = useAuthStore((s) => s.setRecoveryPending);

  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const { isPending, run } = usePendingAction();
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    setError(null);
    const check = validatePassword(password);
    if (!check.valid) {
      setError(check.error);
      return;
    }

    await run("save", async () => {
      try {
        await completePasswordRecovery(password);
        setRecoveryPending(false);
        if (status === "needsOnboarding") {
          router.replace("/(auth)/onboarding");
        } else {
          router.replace("/(tabs)");
        }
      } catch (err) {
        setError(mapSupabaseAuthError(err).message);
      }
    });
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      className="flex-1 bg-court-bg"
    >
      <ScrollView
        className="flex-1"
        contentContainerClassName="flex-grow justify-center px-5"
        contentContainerStyle={{
          paddingTop: Math.max(insets.top, 16) + 16,
          paddingBottom: Math.max(insets.bottom, 16) + 16,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="mx-auto w-full max-w-md rounded-3xl border border-court-border bg-court-surface p-6">
          <Text accessibilityRole="header" className="text-2xl font-bold text-court-ink">
            Set New Password
          </Text>
          <Text className="mt-1 text-xs text-court-muted">
            Choose a password of at least 12 characters.
          </Text>

          <View className="mb-1.5 mt-5 flex-row items-center justify-between">
            <Text className="text-xs font-semibold uppercase tracking-wider text-court-muted">
              New Password
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={showPassword ? "Hide password" : "Show password"}
              onPress={() => setShowPassword((v) => !v)}
              className="min-h-[44px] min-w-[44px] items-end justify-center px-1 active:opacity-70"
            >
              <Text className="text-xs font-medium text-court-primary">
                {showPassword ? "Hide" : "Show"}
              </Text>
            </Pressable>
          </View>
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder="At least 12 characters"
            placeholderTextColor={colors.subtle}
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="newPassword"
            autoComplete="new-password"
            className="mb-4 rounded-xl border border-court-border bg-court-surface px-4 py-3 text-sm text-court-ink"
          />

          {error ? (
            <View
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              className="mb-3 rounded-xl border border-court-danger/40 bg-court-danger/10 p-3"
            >
              <Text className="text-xs text-court-danger">{error}</Text>
            </View>
          ) : null}

          <AppButton
            loading={isPending("save")}
            loadingText="Saving..."
            onPress={() => void handleSave()}
          >
            Update Password
          </AppButton>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
