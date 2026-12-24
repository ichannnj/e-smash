import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { Redirect } from "expo-router";
import { useAuthStore } from "../stores/authStore";

export function AuthLoadingScreen({ label = "Checking your session..." }: { label?: string }) {
  return (
    <View className="flex-1 items-center justify-center gap-3 bg-[#080C16] px-6">
      <ActivityIndicator size="large" color="#10B981" />
      <Text className="text-[13px] text-slate-400">{label}</Text>
    </View>
  );
}

export function AuthRetryScreen() {
  const retry = useAuthStore((s) => s.retry);
  const signOut = useAuthStore((s) => s.signOut);
  const error = useAuthStore((s) => s.error);

  return (
    <View className="flex-1 items-center justify-center bg-[#080C16] px-6">
      <View className="w-full max-w-md rounded-2xl border border-[#1E293B] bg-[#0F1623] p-6">
        <Text className="text-xl font-extrabold text-white">We could not load your profile</Text>
        <Text className="mt-2 text-sm text-slate-400">
          {error ?? "The server may be waking up. Your session is still saved."}
        </Text>
        <Pressable
          onPress={() => void retry()}
          className="mt-5 items-center rounded-xl bg-[#10B981] py-3.5 active:bg-[#059669]"
        >
          <Text className="text-[15px] font-bold text-[#04120D]">Try again</Text>
        </Pressable>
        <Pressable
          onPress={() => void signOut()}
          className="mt-2.5 items-center rounded-xl border border-[#1E293B] py-3 active:bg-slate-800"
        >
          <Text className="text-sm font-semibold text-slate-300">Sign out</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function AuthGate({ children }: { children: ReactNode }) {
  const status = useAuthStore((s) => s.status);

  if (status === "initializing" || status === "resolving") {
    return <AuthLoadingScreen />;
  }
  if (status === "unavailable") {
    return <AuthRetryScreen />;
  }
  if (status === "signedOut") {
    return <Redirect href="/(auth)/login" />;
  }
  if (status === "needsOnboarding") {
    return <Redirect href="/(auth)/onboarding" />;
  }
  return children;
}
