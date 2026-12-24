import { useEffect, useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import * as ExpoLinking from "expo-linking";
import { Redirect, useRouter } from "expo-router";
import { completeAuthCallback } from "../../src/auth/session";
import { AuthLoadingScreen } from "../../src/components/AuthGate";
import { getBrowserWindow } from "../../src/lib/browser";
import { useAuthStore } from "../../src/stores/authStore";

type CallbackState = { phase: "loading" } | { phase: "done" } | { phase: "error"; message: string };

export default function AuthCallbackScreen() {
  const router = useRouter();
  const status = useAuthStore((s) => s.status);
  const [state, setState] = useState<CallbackState>({ phase: "loading" });
  const nativeUrl = ExpoLinking.useURL();
  const callbackUrl =
    Platform.OS === "web" ? (getBrowserWindow()?.location.href ?? null) : nativeUrl;

  useEffect(() => {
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
  }, [callbackUrl]);

  if (status === "ready") {
    return <Redirect href="/(tabs)" />;
  }
  if (status === "needsOnboarding") {
    return <Redirect href="/(auth)/onboarding" />;
  }
  if (state.phase === "error") {
    return (
      <View className="flex-1 items-center justify-center bg-[#080C16] px-6">
        <View className="w-full max-w-md rounded-2xl border border-[#1E293B] bg-[#0F1623] p-6">
          <Text className="text-xl font-extrabold text-white">Sign-in could not be completed</Text>
          <Text className="mt-2 text-sm text-slate-400">{state.message}</Text>
          <Pressable
            onPress={() => router.replace("/(auth)/login")}
            className="mt-5 items-center rounded-xl bg-[#10B981] py-3.5 active:bg-[#059669]"
          >
            <Text className="text-[15px] font-bold text-[#04120D]">Back to sign in</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return <AuthLoadingScreen label="Completing sign-in..." />;
}
