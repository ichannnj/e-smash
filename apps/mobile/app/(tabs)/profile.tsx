import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { AppButton } from "../../src/components/ui/AppButton";
import { PressableCard } from "../../src/components/ui/PressableCard";
import { SegmentedPillTabs } from "../../src/components/ui/SegmentedPillTabs";
import { usePendingAction } from "../../src/lib/actionLock";
import { useAuthStore } from "../../src/stores/authStore";
import { useThemeStore } from "../../src/stores/themeStore";

const APPEARANCE_OPTIONS = [
  { value: "dark", label: "Dark", accessibilityLabel: "Dark appearance" },
  { value: "light", label: "Light", accessibilityLabel: "Light appearance" },
  { value: "system", label: "System", accessibilityLabel: "System appearance" },
] as const;

const PRESET_COLORS: Record<string, string> = {
  "preset:shuttle-emerald": "bg-court-primary",
  "preset:shuttle-amber": "bg-court-warning",
  "preset:shuttle-sky": "bg-court-info",
  "preset:racket-crimson": "bg-court-danger",
  "preset:racket-violet": "bg-court-violet",
  "preset:court-gold": "bg-court-gold",
};

export default function ProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, signOut } = useAuthStore();
  const preference = useThemeStore((s) => s.preference);
  const setPreference = useThemeStore((s) => s.setPreference);
  const { isPending, run } = usePendingAction();

  const handleSignOut = async () => {
    await run("signout", async () => {
      try {
        await signOut();
        router.replace("/(auth)/login");
      } catch {
        // Auth state retains the current session if sign-out fails.
      }
    });
  };

  const enter = (push: () => void) => {
    push();
    return new Promise<void>((resolve) => setTimeout(resolve, 250));
  };

  const avatarBg = (user?.avatarUrl && PRESET_COLORS[user.avatarUrl]) || "bg-court-primary";
  const initials = (user?.displayName ?? "P").slice(0, 2).toUpperCase();

  return (
    <ScrollView
      className="flex-1 bg-court-bg"
      contentContainerClassName="px-4 pb-8 md:px-8 md:pb-10"
    >
      <View
        className="mx-auto w-full max-w-md gap-5 md:max-w-2xl"
        style={{ paddingTop: Math.max(insets.top, 12) + 8 }}
      >
        <View className="rounded-2xl border border-court-border bg-court-surface p-5 md:p-7">
          <View className="flex-row items-center gap-4">
            <View className={`h-14 w-14 items-center justify-center rounded-full ${avatarBg}`}>
              <Text className="text-lg font-extrabold text-court-on-primary">{initials}</Text>
            </View>
            <View className="flex-1">
              <Text
                accessibilityRole="header"
                className="text-xl font-bold text-court-ink md:text-2xl"
              >
                {user?.displayName ?? "Player"}
              </Text>
              <Text className="text-sm text-court-muted">@{user?.username}</Text>
              {user?.email ? (
                <Text className="mt-0.5 text-xs text-court-subtle">{user.email}</Text>
              ) : null}
            </View>
            {user?.skillTier ? (
              <View className="rounded-full border border-court-primary/30 bg-court-primary/10 px-3 py-1">
                <Text className="text-xs font-semibold text-court-primary">{user.skillTier}</Text>
              </View>
            ) : null}
          </View>

          <View className="mt-5 flex-row gap-3 md:mt-6 md:gap-4">
            <View className="flex-1 rounded-xl bg-court-bg p-3 md:p-4">
              <Text className="text-xs text-court-muted">Doubles ELO</Text>
              <Text className="mt-1 text-xl font-extrabold text-court-primary md:text-2xl">
                {user?.doublesRating ?? 1200}
              </Text>
            </View>
            <View className="flex-1 rounded-xl bg-court-bg p-3 md:p-4">
              <Text className="text-xs text-court-muted">Singles ELO</Text>
              <Text className="mt-1 text-xl font-extrabold text-court-info md:text-2xl">
                {user?.singlesRating ?? 1200}
              </Text>
            </View>
          </View>
        </View>

        <View className="rounded-2xl border border-court-border bg-court-surface p-4 md:p-5">
          <Text className="text-sm font-semibold text-court-ink">Appearance</Text>
          <Text className="mt-0.5 text-xs text-court-muted">
            Switch between Deep Court Night (Dark), Crisp Court Chalk (Light), and System
          </Text>
          <SegmentedPillTabs
            options={APPEARANCE_OPTIONS}
            value={preference}
            onChange={(next) => void setPreference(next)}
            accessibilityRole="radiogroup"
            accessibilityLabel="Appearance theme"
            className="mt-3 flex-row gap-1 rounded-xl bg-court-bg p-1"
            pillClassName="rounded-lg border border-court-border-green bg-court-surface-green"
            activeTextClassName="text-court-primary"
            inactiveTextClassName="text-court-muted"
          />
        </View>

        <View className="gap-3">
          <PressableCard
            accessibilityLabel="Edit Profile"
            loadingText="Entering..."
            onPress={() => enter(() => router.push("/account/edit-profile" as never))}
            className="rounded-xl border border-court-border bg-court-surface"
          >
            <View className="px-4 py-3.5">
              <Text className="text-sm font-semibold text-court-ink">Edit Profile</Text>
              <Text className="mt-0.5 text-xs text-court-muted">
                Update display name, @username, and avatar
              </Text>
            </View>
          </PressableCard>

          <PressableCard
            accessibilityLabel="Account & Security"
            loadingText="Entering..."
            onPress={() => enter(() => router.push("/account/security" as never))}
            className="rounded-xl border border-court-border bg-court-surface"
          >
            <View className="px-4 py-3.5">
              <Text className="text-sm font-semibold text-court-ink">Account & Security</Text>
              <Text className="mt-0.5 text-xs text-court-muted">
                Password, email, linked providers, sessions, and account deletion
              </Text>
            </View>
          </PressableCard>
        </View>

        <AppButton
          className="md:self-start"
          variant="destructive"
          loading={isPending("signout")}
          loadingText="Signing out..."
          onPress={() => void handleSignOut()}
        >
          Switch Player / Sign Out
        </AppButton>
      </View>
    </ScrollView>
  );
}
