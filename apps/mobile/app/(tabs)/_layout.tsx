import { useWindowDimensions, View } from "react-native";
import { Tabs } from "expo-router";
import { Home, Swords, Trophy, User } from "lucide-react-native";
import { AuthGate } from "../../src/components/AuthGate";
import { DesktopNavBar } from "../../src/components/DesktopNavBar";

export default function TabsLayout() {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 768;

  return (
    <AuthGate>
      <View className="flex-1 bg-[#080C16]">
        {isDesktop ? <DesktopNavBar /> : null}
        <Tabs
          screenOptions={{
            headerShown: false,
            tabBarStyle: isDesktop
              ? { display: "none" }
              : {
                  backgroundColor: "#0A0F1C",
                  borderTopColor: "#1E293B",
                  height: 66,
                  paddingBottom: 8,
                  paddingTop: 6,
                },
            tabBarActiveTintColor: "#A3E635",
            tabBarInactiveTintColor: "#8E9BB0",
          }}
        >
          <Tabs.Screen
            name="index"
            options={{
              title: "Home",
              tabBarIcon: ({ color, size, focused }) => (
                <View className={focused ? "rounded-xl bg-[#243B1B] px-3 py-1" : "px-3 py-1"}>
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
                <View className={focused ? "rounded-xl bg-[#243B1B] px-3 py-1" : "px-3 py-1"}>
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
                <View className={focused ? "rounded-xl bg-[#243B1B] px-3 py-1" : "px-3 py-1"}>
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
                <View className={focused ? "rounded-xl bg-[#243B1B] px-3 py-1" : "px-3 py-1"}>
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
