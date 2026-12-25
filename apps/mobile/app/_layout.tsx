import "../global.css";
import { useCallback, useEffect, useRef } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { Platform, View } from "react-native";
import { attachAppStateAutoRefresh } from "../src/auth/session";
import { AlertAndSocketHost } from "../src/components/alerts/AlertAndSocketHost";
import { AlertOverlayHost } from "../src/components/alerts/AlertOverlayHost";
import { AuthLoadingScreen } from "../src/components/AuthGate";
import { queryClient } from "../src/lib/queryClient";
import { courtColors } from "../src/lib/theme";
import { useAuthStore } from "../src/stores/authStore";

if (Platform.OS !== "web") {
  void SplashScreen.preventAutoHideAsync().catch(() => {});
  SplashScreen.setOptions({ duration: 300, fade: true });
}

export default function RootLayout() {
  const status = useAuthStore((s) => s.status);
  const initialize = useAuthStore((s) => s.initialize);
  const splashHiddenRef = useRef(false);

  useEffect(() => {
    void initialize();
    return attachAppStateAutoRefresh();
  }, [initialize]);

  const handleRootLayout = useCallback(() => {
    if (splashHiddenRef.current || Platform.OS === "web") return;
    splashHiddenRef.current = true;
    void SplashScreen.hideAsync().catch(() => {});
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <View className="flex-1 bg-court-bg" onLayout={handleRootLayout}>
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
