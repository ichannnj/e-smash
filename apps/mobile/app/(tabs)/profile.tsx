import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useAuthStore } from "../../src/stores/authStore";

export default function ProfileScreen() {
  const router = useRouter();
  const { user, signOut } = useAuthStore();
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
      router.replace("/(auth)/login");
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <ScrollView
      className="flex-1 bg-slate-950"
      contentContainerClassName="px-4 py-6 md:px-8 md:py-10"
    >
      <View className="mx-auto w-full max-w-md gap-5 md:max-w-2xl">
        <View className="rounded-2xl border border-slate-800 bg-slate-900 p-5 md:p-7">
          <Text className="text-xl font-bold text-slate-50 md:text-2xl">
            {user?.displayName ?? "Player"}
          </Text>
          <Text className="text-sm text-slate-400">@{user?.username}</Text>
          <View className="mt-4 flex-row gap-3 md:mt-6 md:gap-4">
            <View className="flex-1 rounded-xl bg-slate-950 p-3 md:p-4">
              <Text className="text-xs text-slate-400">Doubles ELO</Text>
              <Text className="mt-1 text-xl font-extrabold text-emerald-400 md:text-2xl">
                {user?.doublesRating ?? 1200}
              </Text>
            </View>
            <View className="flex-1 rounded-xl bg-slate-950 p-3 md:p-4">
              <Text className="text-xs text-slate-400">Singles ELO</Text>
              <Text className="mt-1 text-xl font-extrabold text-sky-400 md:text-2xl">
                {user?.singlesRating ?? 1200}
              </Text>
            </View>
          </View>
        </View>

        <Pressable
          disabled={signingOut}
          onPress={() => void handleSignOut()}
          className="items-center rounded-xl border border-rose-500/40 bg-rose-500/10 py-3.5 md:self-start md:px-6 disabled:opacity-50"
        >
          <Text className="text-sm font-bold text-rose-400">
            {signingOut ? "Signing out..." : "Switch Player / Sign Out"}
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}
