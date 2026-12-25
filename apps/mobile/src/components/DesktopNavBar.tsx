import { Pressable, Text, View } from "react-native";
import { usePathname, useRouter } from "expo-router";
import { Home, Swords, Trophy, User } from "lucide-react-native";
import { ShuttlecockLogo } from "./LoginArtwork";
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
    <View className="border-b border-slate-800/80 bg-[#0B111E] px-6 py-3">
      <View className="mx-auto w-full max-w-6xl flex-row items-center justify-between gap-4">
        <Pressable
          accessibilityRole="button"
          onPress={() => router.replace("/(tabs)")}
          className="min-h-[44px] flex-row items-center gap-2.5 active:opacity-80"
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
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => router.replace(href)}
                className={`min-h-[44px] flex-row items-center gap-2 rounded-xl px-3.5 py-2 active:opacity-80 ${
                  active
                    ? "bg-emerald-500/15 border border-emerald-500/30"
                    : "hover:bg-slate-800/60"
                }`}
              >
                <Icon size={16} color={active ? "#10b981" : "#94a3b8"} />
                <Text
                  className={`text-sm font-semibold ${
                    active ? "text-emerald-400" : "text-slate-300"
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
          onPress={() => router.replace("/(tabs)/profile")}
          className="min-h-[44px] flex-row items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900 px-3 py-1.5 active:opacity-80"
        >
          <Text className="text-xs font-bold text-slate-100">
            {user?.displayName?.split(" ")[0] ?? "Player"}
          </Text>
          <View className="rounded-md bg-lime-400/15 px-2 py-0.5">
            <Text className="text-[11px] font-bold text-lime-400">
              {user?.doublesRating ?? 1200} ELO
            </Text>
          </View>
        </Pressable>
      </View>
    </View>
  );
}
