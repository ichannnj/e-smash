import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { ChevronUp, Mail, Zap } from "lucide-react-native";
import { DEV_PERSONAS, useAuthStore } from "../../src/stores/authStore";

export default function LoginScreen() {
  const router = useRouter();
  const { signInDev, isLoading } = useAuthStore();
  const [email, setEmail] = useState("");
  const [devOpen, setDevOpen] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const handleDevSignIn = async (persona: (typeof DEV_PERSONAS)[number]) => {
    setError(null);
    try {
      await signInDev(persona);
      router.replace("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to sign in");
    }
  };

  return (
    <ScrollView
      className="flex-1 bg-slate-950"
      contentContainerClassName="flex-grow justify-center px-5 py-8"
    >
      <View className="mx-auto w-full max-w-md gap-5">
        <View className="rounded-3xl border border-emerald-500/20 bg-emerald-950/20 px-5 py-6">
          <Text className="text-[11px] font-bold uppercase tracking-widest text-emerald-400">
            The Badminton Clubhouse
          </Text>
          <View className="mt-4 h-12 w-12 items-center justify-center rounded-2xl bg-lime-400/15">
            <Zap size={26} color="#a3e635" />
          </View>
          <Text className="mt-3 text-4xl font-black tracking-tight text-slate-50">ESmash</Text>
          <Text className="mt-1.5 text-sm leading-5 text-slate-400">
            Queue Smarter. Score Live.{"\n"}Own the Court.
          </Text>
        </View>

        <View className="rounded-2xl border border-slate-800 bg-slate-900 p-5 gap-3.5">
          <View>
            <Text className="text-xl font-bold text-slate-50">Sign in</Text>
            <Text className="mt-0.5 text-xs text-slate-400">Your next match starts here.</Text>
          </View>

          <View>
            <Text className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Email
            </Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholder="you@example.com"
              placeholderTextColor="#64748b"
              className="rounded-xl border border-slate-800 bg-slate-950 px-4 py-3 text-sm text-slate-100"
            />
          </View>

          <Pressable
            onPress={() => setError("Use Dev Quick-Switch below for local testing on dev.")}
            className="flex-row items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3.5 active:bg-emerald-600"
          >
            <Mail size={16} color="#020617" />
            <Text className="text-sm font-bold text-slate-950">Send magic link</Text>
          </Pressable>

          <Pressable
            onPress={() => setError("Use Dev Quick-Switch below for local testing on dev.")}
            className="items-center rounded-xl border border-slate-800 bg-slate-950 py-3.5 active:bg-slate-800"
          >
            <Text className="text-sm font-semibold text-slate-100">Continue with Google</Text>
          </Pressable>
        </View>

        <View className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <Pressable
            onPress={() => setDevOpen((v) => !v)}
            className="flex-row items-center justify-between"
          >
            <Text className="text-xs font-semibold text-slate-200">Dev Quick-Switch (Local)</Text>
            <ChevronUp size={16} color="#94a3b8" />
          </Pressable>

          {devOpen ? (
            <View className="mt-3 flex-row flex-wrap gap-2">
              {DEV_PERSONAS.map((persona) => (
                <Pressable
                  key={persona.supabaseAuthId}
                  disabled={isLoading}
                  onPress={() => handleDevSignIn(persona)}
                  className="w-[48%] items-center rounded-xl border border-slate-800 bg-slate-950 py-2.5 active:bg-slate-800"
                >
                  <Text className="text-xs font-semibold text-slate-200">{persona.label}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          {isLoading ? (
            <View className="mt-3 items-center">
              <ActivityIndicator color="#10b981" />
            </View>
          ) : null}

          {error ? (
            <Text className="mt-2.5 text-center text-xs font-medium text-amber-400">{error}</Text>
          ) : null}
        </View>

        <Text className="text-center text-[11px] text-slate-500">
          Sign in to keep your queue, scores and rivalries in sync.
        </Text>
      </View>
    </ScrollView>
  );
}
