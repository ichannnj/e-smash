import { Redirect } from "expo-router";
import { useAuthStore } from "../src/stores/authStore";

export default function IndexGate() {
  const accessToken = useAuthStore((s) => s.accessToken);
  const needsOnboarding = useAuthStore((s) => s.needsOnboarding);

  if (!accessToken) {
    return <Redirect href="/(auth)/login" />;
  }
  if (needsOnboarding) {
    return <Redirect href="/(auth)/onboarding" />;
  }
  return <Redirect href="/(tabs)" />;
}
