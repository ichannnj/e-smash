import { useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import type { SkillTier } from "@esmash/shared";
import { useAuthStore } from "../../src/stores/authStore";

const TIERS: Array<{ tier: SkillTier; label: string; elo: number; desc: string }> = [
  { tier: "BEGINNER", label: "Beginner", elo: 1000, desc: "New to the court" },
  { tier: "INTERMEDIATE", label: "Intermediate", elo: 1200, desc: "Comfortable in rallies" },
  { tier: "ADVANCED", label: "Advanced", elo: 1450, desc: "Compete regularly" },
  { tier: "PRO", label: "Pro", elo: 1700, desc: "Tournament-level play" },
];

export default function OnboardingScreen() {
  const router = useRouter();
  const onboard = useAuthStore((s) => s.onboard);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [skillTier, setSkillTier] = useState<SkillTier>("ADVANCED");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async () => {
    setError(null);
    if (!username.trim() || !displayName.trim()) {
      setError("Username and display name are required");
      return;
    }
    setSaving(true);
    try {
      await onboard({
        username: username.trim().replace(/^@/, ""),
        displayName: displayName.trim(),
        skillTier,
      });
      router.replace("/(tabs)");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Onboarding failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView className="flex-1 bg-slate-950" contentContainerClassName="px-5 py-8">
      <View className="mx-auto w-full max-w-md gap-5">
        <View>
          <Text className="text-[11px] font-bold uppercase tracking-widest text-lime-400">
            Player Setup / 01
          </Text>
          <Text className="mt-1 text-3xl font-extrabold text-slate-50">Build your profile</Text>
          <Text className="mt-1 text-xs text-slate-400">
            Choose a starting tier. Match results adjust your ELO.
          </Text>
        </View>

        <View className="gap-3.5">
          <View>
            <Text className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Display Name
            </Text>
            <TextInput
              value={displayName}
              onChangeText={setDisplayName}
              placeholder="Alex Rivera"
              placeholderTextColor="#64748b"
              className="rounded-xl border border-slate-800 bg-slate-900 px-4 py-3 text-sm text-slate-100"
            />
          </View>

          <View>
            <Text className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Username
            </Text>
            <TextInput
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              placeholder="@alexrally"
              placeholderTextColor="#64748b"
              className="rounded-xl border border-slate-800 bg-slate-900 px-4 py-3 text-sm text-slate-100"
            />
          </View>
        </View>

        <View className="gap-2.5">
          <View className="flex-row items-center justify-between">
            <Text className="text-lg font-bold text-slate-50">Skill tier</Text>
            <Text className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
              Starting ELO
            </Text>
          </View>

          {TIERS.map((item) => {
            const selected = skillTier === item.tier;
            return (
              <Pressable
                key={item.tier}
                onPress={() => setSkillTier(item.tier)}
                className={`flex-row items-center justify-between rounded-2xl border p-4 ${
                  selected
                    ? "border-emerald-500 bg-emerald-500/10"
                    : "border-slate-800 bg-slate-900"
                }`}
              >
                <View className="flex-row items-center gap-3">
                  <View
                    className={`h-5 w-5 items-center justify-center rounded-full border ${
                      selected ? "border-lime-400" : "border-slate-600"
                    }`}
                  >
                    {selected ? <View className="h-2.5 w-2.5 rounded-full bg-lime-400" /> : null}
                  </View>
                  <View>
                    <Text className="text-sm font-bold text-slate-100">{item.label}</Text>
                    <Text className="text-xs text-slate-400">{item.desc}</Text>
                  </View>
                </View>
                <View
                  className={`rounded-lg px-2.5 py-1 ${
                    selected ? "bg-lime-400/15" : "bg-sky-500/10"
                  }`}
                >
                  <Text
                    className={`text-xs font-bold ${selected ? "text-lime-400" : "text-sky-400"}`}
                  >
                    {item.elo} ELO
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        {error ? <Text className="text-xs text-rose-400">{error}</Text> : null}

        <Pressable
          disabled={saving}
          onPress={handleSubmit}
          className="items-center rounded-xl bg-emerald-500 py-4 active:bg-emerald-600"
        >
          <Text className="text-sm font-bold text-slate-950">
            {saving ? "Saving..." : "Enter the Court →"}
          </Text>
        </Pressable>

        <Text className="text-center text-[11px] text-slate-500">
          You can update your profile anytime.
        </Text>
      </View>
    </ScrollView>
  );
}
