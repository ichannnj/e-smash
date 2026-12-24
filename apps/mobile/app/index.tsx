import { Redirect } from "expo-router";
import { AuthLoadingScreen, AuthRetryScreen } from "../src/components/AuthGate";
import { useAuthStore } from "../src/stores/authStore";

export default function IndexGate() {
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
  return <Redirect href="/(tabs)" />;
}
