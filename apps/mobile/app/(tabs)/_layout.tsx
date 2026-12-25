import { useWindowDimensions, View } from "react-native";
import { Tabs } from "expo-router";
import { Home, Swords, Trophy, User } from "lucide-react-native";
import { AuthGate } from "../../src/components/AuthGate";
import { DesktopNavBar } from "../../src/components/DesktopNavBar";
import { useThemeColors } from "../../src/lib/theme";

export default function TabsLayout() {
  const { width } = useWindowDimensions();
  const colors = useThemeColors();
  const isDesktop = width >= 768;

  return (
    <AuthGate>
      <View className="flex-1 bg-court-bg">
        {isDesktop ? <DesktopNavBar /> : null}
        <Tabs
          screenOptions={{
            headerShown: false,
            tabBarStyle: isDesktop
              ? { display: "none" }
              : {
                  backgroundColor: colors.surface,
                  borderTopColor: colors.border,
                  height: 66,
                  paddingBottom: 8,
                  paddingTop: 6,
                },
            tabBarActiveTintColor: colors.accent,
            tabBarInactiveTintColor: colors.muted,
          }}
        >
          <Tabs.Screen
            name="index"
            options={{
              title: "Home",
              tabBarIcon: ({ color, size, focused }) => (
                <View
                  className={focused ? "rounded-xl bg-court-surface-accent px-3 py-1" : "px-3 py-1"}
                >
                  <Home size={size - 2} color={color} />
                </View>
              ),
            }}
          />
          <Tabs.Screen
            name="stats"
            options={{
              title: "Stats",
              tabBarIcon: ({ color, size, focused }) => (
                <View
                  className={focused ? "rounded-xl bg-court-surface-accent px-3 py-1" : "px-3 py-1"}
                >
                  <Swords size={size - 2} color={color} />
                </View>
              ),
            }}
          />
          <Tabs.Screen
            name="leaderboards"
            options={{
              title: "Rankings",
              tabBarIcon: ({ color, size, focused }) => (
                <View
                  className={focused ? "rounded-xl bg-court-surface-accent px-3 py-1" : "px-3 py-1"}
                >
                  <Trophy size={size - 2} color={color} />
                </View>
              ),
            }}
          />
          <Tabs.Screen
            name="profile"
            options={{
              title: "Profile",
              tabBarIcon: ({ color, size, focused }) => (
                <View
                  className={focused ? "rounded-xl bg-court-surface-accent px-3 py-1" : "px-3 py-1"}
                >
                  <User size={size - 2} color={color} />
                </View>
              ),
            }}
          />
        </Tabs>
      </View>
    </AuthGate>
  );
}
