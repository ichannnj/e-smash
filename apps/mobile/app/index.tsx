import { useEffect } from "react";
import { Redirect, useGlobalSearchParams } from "expo-router";
import { AuthLoadingScreen, AuthRetryScreen } from "../src/components/AuthGate";
import { useAuthStore } from "../src/stores/authStore";
import { usePendingDeepEntryStore } from "../src/stores/pendingDeepEntryStore";

export default function IndexGate() {
  const status = useAuthStore((s) => s.status);
  const params = useGlobalSearchParams<{ join?: string | string[]; club?: string | string[] }>();
  const captureFromParams = usePendingDeepEntryStore((s) => s.captureFromParams);

  useEffect(() => {
    captureFromParams(params);
  }, [captureFromParams, params]);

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
