import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { Redirect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { signInWithGoogle } from "../../src/auth/session";
import { AuthLoadingScreen, AuthRetryScreen } from "../../src/components/AuthGate";
import { DevQuickSwitch } from "../../src/components/auth/DevQuickSwitch";
import { LoginHero } from "../../src/components/auth/LoginHero";
import { MagicLinkForm } from "../../src/components/auth/MagicLinkForm";
import { GoogleLogo } from "../../src/components/LoginArtwork";
import { IS_SUPABASE_CONFIGURED } from "../../src/lib/supabase";
import { useAuthStore } from "../../src/stores/authStore";

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const status = useAuthStore((s) => s.status);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);

  if (status === "initializing" || status === "resolving") {
    return <AuthLoadingScreen />;
  }
  if (status === "unavailable") {
    return <AuthRetryScreen />;
  }
  if (status === "needsOnboarding") {
    return <Redirect href="/(auth)/onboarding" />;
  }
  if (status === "ready") {
    return <Redirect href="/(tabs)" />;
  }

  const handleGoogle = async () => {
    setGoogleError(null);
    setGoogleBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setGoogleError(err instanceof Error ? err.message : "Google sign-in failed");
    } finally {
      setGoogleBusy(false);
    }
  };

  return (
    <ScrollView
      className="flex-1 bg-[#080C16]"
      contentContainerClassName="flex-grow"
      keyboardShouldPersistTaps="handled"
    >
      <View className="flex-1 lg:flex-row">
        <LoginHero topInset={insets.top} />

        <View className="flex-1 justify-center px-5 pb-8 pt-5 lg:px-12 lg:py-12">
          <View className="mx-auto w-full max-w-md">
            <MagicLinkForm />

            <Pressable
              disabled={googleBusy || !IS_SUPABASE_CONFIGURED}
              onPress={() => void handleGoogle()}
              className="mt-3 flex-row items-center justify-center gap-2.5 rounded-xl border border-[#1E293B] bg-[#0F1623] py-3.5 active:bg-slate-800 disabled:opacity-50"
            >
              <GoogleLogo size={18} />
              <Text className="text-[14.5px] font-semibold text-slate-100">
                {googleBusy ? "Opening Google..." : "Continue with Google"}
              </Text>
            </Pressable>
            {googleError ? (
              <Text className="mt-2.5 text-center text-xs text-rose-400">{googleError}</Text>
            ) : null}

            <DevQuickSwitch />

            <Text className="mt-6 text-center text-[11.5px] text-slate-500">
              Sign in to keep your queue, scores and rivalries in sync.
            </Text>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
