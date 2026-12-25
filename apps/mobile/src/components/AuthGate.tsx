import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { Redirect } from "expo-router";
import { useAuthStore } from "../stores/authStore";
import { AuthLoadingSkeleton } from "./skeletons/AuthLoadingSkeleton";
import { AppButton } from "./ui/AppButton";

export function AuthLoadingScreen({ label = "Checking your session..." }: { label?: string }) {
  return (
    <View accessible accessibilityLabel={label} className="flex-1 bg-court-bg">
      <AuthLoadingSkeleton />
    </View>
  );
}

export function AuthRetryScreen() {
  const retry = useAuthStore((s) => s.retry);
  const signOut = useAuthStore((s) => s.signOut);
  const error = useAuthStore((s) => s.error);

  return (
    <View className="flex-1 items-center justify-center bg-court-bg px-6">
      <View className="w-full max-w-md rounded-2xl border border-court-border bg-court-surface p-6">
        <Text accessibilityRole="header" className="text-xl font-extrabold text-white">
          We could not load your profile
        </Text>
        <Text
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          className="mt-2 text-sm text-court-muted"
        >
          {error ?? "The server may be waking up. Your session is still saved."}
        </Text>
        <AppButton className="mt-5" variant="primary" loading={false} onPress={() => void retry()}>
          Try again
        </AppButton>
        <AppButton className="mt-2.5" variant="outline" onPress={() => void signOut()}>
          Sign out
        </AppButton>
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
