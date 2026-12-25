import { useEffect, useState } from "react";
import { Platform, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as ExpoLinking from "expo-linking";
import { Redirect, useRouter } from "expo-router";
import { completeAuthCallback } from "../../src/auth/session";
import { AuthLoadingScreen } from "../../src/components/AuthGate";
import { AppButton } from "../../src/components/ui/AppButton";
import { getBrowserWindow } from "../../src/lib/browser";
import { useAuthStore } from "../../src/stores/authStore";

type CallbackState = { phase: "loading" } | { phase: "done" } | { phase: "error"; message: string };

export default function AuthCallbackScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const status = useAuthStore((s) => s.status);
  const [state, setState] = useState<CallbackState>({ phase: "loading" });
  const nativeUrl = ExpoLinking.useURL();
  const callbackUrl =
    Platform.OS === "web" ? (getBrowserWindow()?.location.href ?? null) : nativeUrl;

  useEffect(() => {
    if (status === "ready" || status === "needsOnboarding") {
      return;
    }
    if (!callbackUrl) {
      setState({ phase: "error", message: "No authentication callback was provided" });
      return;
    }

    let active = true;
    setState({ phase: "loading" });
    completeAuthCallback(callbackUrl)
      .then(() => {
        if (active) setState({ phase: "done" });
      })
      .catch((error: unknown) => {
        if (!active) return;
        setState({
          phase: "error",
          message: error instanceof Error ? error.message : "Could not complete sign-in",
        });
      });

    return () => {
      active = false;
    };
  }, [callbackUrl, status]);

  if (status === "ready") {
    return <Redirect href="/(tabs)" />;
  }
  if (status === "needsOnboarding") {
    return <Redirect href="/(auth)/onboarding" />;
  }
  if (state.phase === "error") {
    return (
      <View
        className="flex-1 items-center justify-center bg-court-bg px-6"
        style={{
          paddingTop: Math.max(insets.top, 16),
          paddingBottom: Math.max(insets.bottom, 16),
        }}
      >
        <View className="w-full max-w-md rounded-2xl border border-court-border bg-court-surface p-6">
          <Text accessibilityRole="header" className="text-xl font-extrabold text-court-ink">
            Sign-in could not be completed
          </Text>
          <Text
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            className="mt-2 text-sm text-court-muted"
          >
            {state.message}
          </Text>
          <AppButton className="mt-5" onPress={() => router.replace("/(auth)/login")}>
            Back to sign in
          </AppButton>
        </View>
      </View>
    );
  }

  return <AuthLoadingScreen label="Completing sign-in..." />;
}
