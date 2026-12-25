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
import { useAuthStore } from "../../src/stores/authStore";

const PRESET_SWATCHES: Record<string, string> = {
  "preset:shuttle-emerald": "bg-emerald-500",
  "preset:shuttle-amber": "bg-amber-500",
  "preset:shuttle-sky": "bg-sky-500",
  "preset:racket-crimson": "bg-rose-500",
  "preset:racket-violet": "bg-violet-500",
  "preset:court-gold": "bg-yellow-500",
};

function EditProfileContent() {
  const router = useRouter();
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
      className="flex-1 bg-slate-950"
    >
      <ScrollView
        className="flex-1"
        contentContainerClassName="px-4 py-6"
        keyboardShouldPersistTaps="handled"
      >
        <View className="mx-auto w-full max-w-md gap-4">
          <Text className="text-2xl font-bold text-slate-50">Edit Profile</Text>

          <View className="rounded-2xl border border-slate-800 bg-slate-900 p-5 gap-4">
            <View>
              <Text className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Display Name
              </Text>
              <TextInput
                value={displayName}
                onChangeText={setDisplayName}
                placeholder="Your name"
                placeholderTextColor="#64748B"
                className="rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white"
              />
            </View>

            <View>
              <Text className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Username
              </Text>
              <TextInput
                value={username}
                onChangeText={setUsername}
                placeholder="username"
                placeholderTextColor="#64748B"
                autoCapitalize="none"
                autoCorrect={false}
                className="rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white"
              />
            </View>

            <View>
              <Text className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Avatar Preset
              </Text>
              <View className="flex-row flex-wrap gap-3">
                {AVATAR_PRESETS.map((preset) => {
                  const selected = avatarUrl === preset;
                  return (
                    <Pressable
                      key={preset}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => setAvatarUrl(preset)}
                      className={`h-11 w-11 rounded-full active:opacity-70 ${
                        PRESET_SWATCHES[preset] ?? "bg-slate-600"
                      } ${selected ? "border-2 border-white" : "opacity-75"}`}
                    />
                  );
                })}
              </View>
            </View>

            <View>
              <Text className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Or Custom HTTPS Avatar URL
              </Text>
              <TextInput
                value={avatarUrl}
                onChangeText={setAvatarUrl}
                placeholder="https://example.com/avatar.png"
                placeholderTextColor="#64748B"
                autoCapitalize="none"
                autoCorrect={false}
                className="rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white"
              />
            </View>

            {error ? (
              <View className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3">
                <Text className="text-xs text-rose-300">{error}</Text>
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
