import "../global.css";
import { useCallback, useEffect, useRef } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { Platform, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { attachAppStateAutoRefresh } from "../src/auth/session";
import { AlertAndSocketHost } from "../src/components/alerts/AlertAndSocketHost";
import { AlertOverlayHost } from "../src/components/alerts/AlertOverlayHost";
import { AuthLoadingScreen } from "../src/components/AuthGate";
import { queryClient } from "../src/lib/queryClient";
import { useThemeColors } from "../src/lib/theme";
import { useAuthStore } from "../src/stores/authStore";
import { useThemeStore } from "../src/stores/themeStore";

if (Platform.OS !== "web") {
  void SplashScreen.preventAutoHideAsync().catch(() => {});
  SplashScreen.setOptions({ duration: 300, fade: true });
}

export default function RootLayout() {
  const status = useAuthStore((s) => s.status);
  const initialize = useAuthStore((s) => s.initialize);
  const hydrateTheme = useThemeStore((s) => s.hydrate);
  const colors = useThemeColors();
  const splashHiddenRef = useRef(false);

  useEffect(() => {
    void hydrateTheme();
    void initialize();
    return attachAppStateAutoRefresh();
  }, [hydrateTheme, initialize]);

  const handleRootLayout = useCallback(() => {
    if (splashHiddenRef.current || Platform.OS === "web") return;
    splashHiddenRef.current = true;
    void SplashScreen.hideAsync().catch(() => {});
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <View className="flex-1 bg-court-bg" onLayout={handleRootLayout}>
          <StatusBar style={colors.isDark ? "light" : "dark"} />
          {status === "initializing" ? (
            <AuthLoadingScreen />
          ) : (
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: colors.bg },
              }}
            />
          )}
          <AlertAndSocketHost />
          <AlertOverlayHost />
        </View>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
