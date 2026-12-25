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
import {
  AVATAR_PRESETS,
  canonicalizeDisplayName,
  canonicalizeUsername,
  validateAvatarUrl,
  type UserProfile,
} from "@esmash/shared";
import { AuthGate } from "../../src/components/AuthGate";
import { AppButton } from "../../src/components/ui/AppButton";
import { apiFetch } from "../../src/lib/api";
import { usePendingAction } from "../../src/lib/actionLock";
import { useThemeColors } from "../../src/lib/theme";
import { useAuthStore } from "../../src/stores/authStore";

const PRESET_SWATCHES: Record<string, string> = {
  "preset:shuttle-emerald": "bg-court-primary",
  "preset:shuttle-amber": "bg-court-warning",
  "preset:shuttle-sky": "bg-court-info",
  "preset:racket-crimson": "bg-court-danger",
  "preset:racket-violet": "bg-court-violet",
  "preset:court-gold": "bg-court-gold",
};

function EditProfileContent() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const user = useAuthStore((s) => s.user);
  const resolve = useAuthStore((s) => s.resolve);

  const [displayName, setDisplayName] = useState(user?.displayName ?? "");
  const [username, setUsername] = useState(user?.username ?? "");
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl ?? "");
  const { isPending, run } = usePendingAction();
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    setError(null);
    const dn = canonicalizeDisplayName(displayName);
    if (!dn.ok) {
      setError(dn.error);
      return;
    }
    const un = canonicalizeUsername(username);
    if (!un.ok) {
      setError(un.error);
      return;
    }
    const av = validateAvatarUrl(avatarUrl);
    if (!av.ok) {
      setError(av.error);
      return;
    }

    await run("save", async () => {
      try {
        await apiFetch<UserProfile>("/auth/me", {
          method: "PATCH",
          body: JSON.stringify({
            displayName: dn.value,
            username: un.value,
            avatarUrl: av.value,
          }),
        });
        await resolve();
        router.back();
      } catch (err) {
        const status =
          typeof err === "object" && err !== null && "status" in err
            ? Number((err as { status?: unknown }).status)
            : 0;
        if (status === 409) {
          setError("That username is already taken. Try another one.");
        } else {
          setError(err instanceof Error ? err.message : "Could not update profile.");
        }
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
        contentContainerClassName="px-4"
        contentContainerStyle={{
          paddingTop: Math.max(insets.top, 12) + 8,
          paddingBottom: Math.max(insets.bottom, 16) + 16,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="mx-auto w-full max-w-md gap-4">
          <Text accessibilityRole="header" className="text-2xl font-bold text-court-ink">
            Edit Profile
          </Text>

          <View className="rounded-2xl border border-court-border bg-court-surface p-5 gap-4">
            <View>
              <Text className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-court-muted">
                Display Name
              </Text>
              <TextInput
                value={displayName}
                onChangeText={setDisplayName}
                placeholder="Your name"
                placeholderTextColor={colors.subtle}
                className="rounded-xl border border-court-border bg-court-bg px-4 py-3 text-sm text-court-ink"
              />
            </View>

            <View>
              <Text className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-court-muted">
                Username
              </Text>
              <TextInput
                value={username}
                onChangeText={setUsername}
                placeholder="username"
                placeholderTextColor={colors.subtle}
                autoCapitalize="none"
                autoCorrect={false}
                className="rounded-xl border border-court-border bg-court-bg px-4 py-3 text-sm text-court-ink"
              />
            </View>

            <View>
              <Text className="mb-2 text-xs font-semibold uppercase tracking-wider text-court-muted">
                Avatar Preset
              </Text>
              <View className="flex-row flex-wrap gap-3">
                {AVATAR_PRESETS.map((preset) => {
                  const selected = avatarUrl === preset;
                  return (
                    <Pressable
                      key={preset}
                      accessibilityRole="button"
                      accessibilityLabel={`Avatar preset ${preset.replace("preset:", "").replace(/-/g, " ")}`}
                      accessibilityState={{ selected }}
                      onPress={() => setAvatarUrl(preset)}
                      className={`h-11 w-11 min-h-[44px] min-w-[44px] rounded-full active:opacity-70 ${
                        PRESET_SWATCHES[preset] ?? "bg-court-border"
                      } ${selected ? "border-2 border-court-ink" : "opacity-75"}`}
                    />
                  );
                })}
              </View>
            </View>

            <View>
              <Text className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-court-muted">
                Or Custom HTTPS Avatar URL
              </Text>
              <TextInput
                value={avatarUrl}
                onChangeText={setAvatarUrl}
                placeholder="https://example.com/avatar.png"
                placeholderTextColor={colors.subtle}
                autoCapitalize="none"
                autoCorrect={false}
                className="rounded-xl border border-court-border bg-court-bg px-4 py-3 text-sm text-court-ink"
              />
            </View>

            {error ? (
              <View
                accessibilityRole="alert"
                accessibilityLiveRegion="polite"
                className="rounded-xl border border-court-danger/40 bg-court-danger/10 p-3"
              >
                <Text className="text-xs text-court-danger">{error}</Text>
              </View>
            ) : null}

            <AppButton
              loading={isPending("save")}
              loadingText="Saving..."
              onPress={() => void handleSave()}
            >
              Save Changes
            </AppButton>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export default function EditProfileScreen() {
  return (
    <AuthGate>
      <EditProfileContent />
    </AuthGate>
  );
}
