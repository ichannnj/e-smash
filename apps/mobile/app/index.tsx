import { Text, View } from "react-native";
import { BWF_RULES } from "@esmash/shared";

export default function HomeScreen() {
  return (
    <View className="flex-1 items-center justify-center bg-slate-950 px-6">
      <Text className="text-3xl font-bold text-emerald-400">ESmash</Text>
      <Text className="mt-2 text-center text-sm text-slate-300">
        Badminton Queueing, Live Scoring &amp; Rivalry Platform
      </Text>
      <Text className="mt-4 text-xs text-slate-500">
        Standard Set Target: {BWF_RULES.SINGLE_SET_21.targetPoints} pts (Cap{" "}
        {BWF_RULES.SINGLE_SET_21.capPoints})
      </Text>
    </View>
  );
}
