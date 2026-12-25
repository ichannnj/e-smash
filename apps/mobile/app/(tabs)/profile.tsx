import { ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { AppButton } from "../../src/components/ui/AppButton";
import { PressableCard } from "../../src/components/ui/PressableCard";
import { usePendingAction } from "../../src/lib/actionLock";
import { useAuthStore } from "../../src/stores/authStore";

const PRESET_COLORS: Record<string, string> = {
  "preset:shuttle-emerald": "bg-emerald-500",
  "preset:shuttle-amber": "bg-amber-500",
  "preset:shuttle-sky": "bg-sky-500",
  "preset:racket-crimson": "bg-rose-500",
  "preset:racket-violet": "bg-violet-500",
  "preset:court-gold": "bg-yellow-500",
};

export default function ProfileScreen() {
  const router = useRouter();
  const { user, signOut } = useAuthStore();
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

  const avatarBg = (user?.avatarUrl && PRESET_COLORS[user.avatarUrl]) || "bg-emerald-600";
  const initials = (user?.displayName ?? "P").slice(0, 2).toUpperCase();

  return (
    <ScrollView
      className="flex-1 bg-slate-950"
      contentContainerClassName="px-4 py-6 md:px-8 md:py-10"
    >
      <View className="mx-auto w-full max-w-md gap-5 md:max-w-2xl">
        <View className="rounded-2xl border border-slate-800 bg-slate-900 p-5 md:p-7">
          <View className="flex-row items-center gap-4">
            <View className={`h-14 w-14 items-center justify-center rounded-full ${avatarBg}`}>
              <Text className="text-lg font-extrabold text-slate-950">{initials}</Text>
            </View>
            <View className="flex-1">
              <Text className="text-xl font-bold text-slate-50 md:text-2xl">
                {user?.displayName ?? "Player"}
              </Text>
              <Text className="text-sm text-slate-400">@{user?.username}</Text>
              {user?.email ? (
                <Text className="mt-0.5 text-xs text-slate-500">{user.email}</Text>
              ) : null}
            </View>
            {user?.skillTier ? (
              <View className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1">
                <Text className="text-xs font-semibold text-emerald-300">{user.skillTier}</Text>
              </View>
            ) : null}
          </View>

          <View className="mt-5 flex-row gap-3 md:mt-6 md:gap-4">
            <View className="flex-1 rounded-xl bg-slate-950 p-3 md:p-4">
              <Text className="text-xs text-slate-400">Doubles ELO</Text>
              <Text className="mt-1 text-xl font-extrabold text-emerald-400 md:text-2xl">
                {user?.doublesRating ?? 1200}
              </Text>
            </View>
            <View className="flex-1 rounded-xl bg-slate-950 p-3 md:p-4">
              <Text className="text-xs text-slate-400">Singles ELO</Text>
              <Text className="mt-1 text-xl font-extrabold text-sky-400 md:text-2xl">
                {user?.singlesRating ?? 1200}
              </Text>
            </View>
          </View>
        </View>

        <View className="gap-3">
          <PressableCard
            loadingText="Entering..."
            onPress={() => enter(() => router.push("/account/edit-profile" as never))}
            className="rounded-xl border border-slate-800 bg-slate-900"
          >
            <View className="px-4 py-3.5">
              <Text className="text-sm font-semibold text-slate-100">Edit Profile</Text>
              <Text className="mt-0.5 text-xs text-slate-400">
                Update display name, @username, and avatar
              </Text>
            </View>
          </PressableCard>

          <PressableCard
            loadingText="Entering..."
            onPress={() => enter(() => router.push("/account/security" as never))}
            className="rounded-xl border border-slate-800 bg-slate-900"
          >
            <View className="px-4 py-3.5">
              <Text className="text-sm font-semibold text-slate-100">Account & Security</Text>
              <Text className="mt-0.5 text-xs text-slate-400">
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
