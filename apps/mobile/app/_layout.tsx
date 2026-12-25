import "../global.css";
import { useEffect } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { View } from "react-native";
import { attachAppStateAutoRefresh } from "../src/auth/session";
import { AlertAndSocketHost } from "../src/components/alerts/AlertAndSocketHost";
import { AlertOverlayHost } from "../src/components/alerts/AlertOverlayHost";
import { AuthLoadingScreen } from "../src/components/AuthGate";
import { queryClient } from "../src/lib/queryClient";
import { courtColors } from "../src/lib/theme";
import { useAuthStore } from "../src/stores/authStore";

export default function RootLayout() {
  const status = useAuthStore((s) => s.status);
  const initialize = useAuthStore((s) => s.initialize);

  useEffect(() => {
    void initialize();
    return attachAppStateAutoRefresh();
  }, [initialize]);

  return (
    <QueryClientProvider client={queryClient}>
      <View className="flex-1 bg-court-bg">
        <StatusBar style="light" />
        {status === "initializing" ? (
          <AuthLoadingScreen />
        ) : (
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: courtColors.bg },
            }}
          />
        )}
        <AlertAndSocketHost />
        <AlertOverlayHost />
      </View>
    </QueryClientProvider>
  );
}
