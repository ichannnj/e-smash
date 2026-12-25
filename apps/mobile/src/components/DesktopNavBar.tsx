import { Pressable, Text, View } from "react-native";
import { usePathname, useRouter } from "expo-router";
import { Home, Swords, Trophy, User } from "lucide-react-native";
import { ShuttlecockLogo } from "./LoginArtwork";
import { courtColors } from "../lib/theme";
import { useAuthStore } from "../stores/authStore";

const NAV_ITEMS = [
  { href: "/(tabs)", match: ["/", "/(tabs)"], label: "Home", Icon: Home },
  { href: "/(tabs)/stats", match: ["/stats", "/(tabs)/stats"], label: "Beat List", Icon: Swords },
  {
    href: "/(tabs)/leaderboards",
    match: ["/leaderboards", "/(tabs)/leaderboards"],
    label: "Rankings",
    Icon: Trophy,
  },
  { href: "/(tabs)/profile", match: ["/profile", "/(tabs)/profile"], label: "Profile", Icon: User },
] as const;

export function DesktopNavBar() {
  const pathname = usePathname();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);

  return (
    <View className="border-b border-court-border/80 bg-court-surface px-6 py-3">
      <View className="mx-auto w-full max-w-6xl flex-row items-center justify-between gap-4">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="ESmash home"
          onPress={() => router.replace("/(tabs)")}
          className="min-h-[44px] min-w-[44px] flex-row items-center gap-2.5 active:opacity-80"
        >
          <ShuttlecockLogo size={26} />
          <Text className="text-lg font-black tracking-tight text-white">ESmash</Text>
        </Pressable>

        <View className="flex-row items-center gap-1.5">
          {NAV_ITEMS.map(({ href, match, label, Icon }) => {
            const active = match.some((m) => pathname === m);
            return (
              <Pressable
                key={href}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => router.replace(href)}
                className={`min-h-[44px] min-w-[44px] flex-row items-center gap-2 rounded-xl px-3.5 py-2 active:opacity-80 ${
                  active
                    ? "bg-court-primary/15 border border-court-primary/30"
                    : "hover:bg-court-border/60"
                }`}
              >
                <Icon size={16} color={active ? courtColors.primary : courtColors.muted} />
                <Text
                  className={`text-sm font-semibold ${
                    active ? "text-court-primary" : "text-white"
                  }`}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Open profile for ${user?.displayName ?? "Player"}`}
          onPress={() => router.replace("/(tabs)/profile")}
          className="min-h-[44px] min-w-[44px] flex-row items-center gap-2.5 rounded-xl border border-court-border bg-court-surface px-3 py-1.5 active:opacity-80"
        >
          <Text className="text-xs font-bold text-white">
            {user?.displayName?.split(" ")[0] ?? "Player"}
          </Text>
          <View className="rounded-md bg-court-accent/15 px-2 py-0.5">
            <Text className="text-[11px] font-bold text-court-accent">
              {user?.doublesRating ?? 1200} ELO
            </Text>
          </View>
        </Pressable>
      </View>
    </View>
  );
}
