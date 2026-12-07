import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChevronDown, ChevronUp } from "lucide-react-native";
import { CourtWireframe, GoogleLogo, ShuttlecockLogo } from "../../src/components/LoginArtwork";
import { DEV_PERSONAS, useAuthStore } from "../../src/stores/authStore";

export default function LoginScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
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

  const personaRows = [DEV_PERSONAS.slice(0, 2), DEV_PERSONAS.slice(2, 4)];

  return (
    <ScrollView
      className="flex-1 bg-[#080C16]"
      contentContainerClassName="flex-grow"
      keyboardShouldPersistTaps="handled"
    >
      <View className="flex-1 lg:flex-row">
        {/* Full-bleed Hero Banner (Top on mobile, Left split panel on desktop) */}
        <View
          className="relative overflow-hidden border-b border-[#16382E] bg-[#0B1D19] px-6 pb-7 lg:w-[46%] lg:justify-center lg:border-b-0 lg:border-r lg:px-14 lg:py-12"
          style={{ paddingTop: Math.max(insets.top, 16) + 22 }}
        >
          <View className="pointer-events-none absolute inset-0">
            <CourtWireframe />
          </View>

          <View className="mx-auto w-full max-w-md lg:max-w-lg">
            <Text className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#1FD18B]">
              The Badminton Clubhouse
            </Text>

            <View className="mt-5 lg:mt-8">
              <ShuttlecockLogo size={46} />
            </View>

            <Text className="mt-3 text-[52px] font-black leading-[56px] tracking-tight text-white lg:text-[64px] lg:leading-[68px]">
              ESmash
            </Text>

            <Text className="mt-2.5 text-[17px] font-medium leading-[23px] text-[#A6B1C2] lg:mt-4 lg:text-[20px] lg:leading-[28px]">
              Queue Smarter. Score Live.{"\n"}Own the Court.
            </Text>
          </View>
        </View>

        {/* Body Content (Stacked below hero on mobile, Centered right panel on desktop) */}
        <View className="flex-1 justify-center px-5 pb-8 pt-5 lg:px-12 lg:py-12">
          <View className="mx-auto w-full max-w-md">
            {/* Primary Sign-In Card */}
            <View className="rounded-[20px] border border-[#1E293B] bg-[#0F1623] p-5 lg:p-6">
              <View>
                <Text className="text-[26px] font-extrabold tracking-tight text-white">
                  Sign in
                </Text>
                <Text className="mt-1 text-[13.5px] text-slate-400">
                  Your next match starts here.
                </Text>
              </View>

              <View className="mt-5">
                <Text className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                  Email
                </Text>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="you@example.com"
                  placeholderTextColor="#CBD5E1"
                  className="rounded-xl border border-[#1E293B] bg-[#090D16] px-4 py-3.5 text-[15px] text-slate-100"
                />
              </View>

              <Pressable
                onPress={() => setError("Use Dev Quick-Switch below for local testing on dev.")}
                className="mt-4 items-center justify-center rounded-xl bg-[#10B981] py-3.5 active:bg-[#059669]"
              >
                <Text className="text-[15px] font-bold text-[#04120D]">Send magic link</Text>
              </Pressable>

              <Pressable
                onPress={() => setError("Use Dev Quick-Switch below for local testing on dev.")}
                className="mt-3 flex-row items-center justify-center gap-2.5 rounded-xl border border-[#1E293B] bg-[#0B101B] py-3.5 active:bg-slate-800"
              >
                <GoogleLogo size={18} />
                <Text className="text-[14.5px] font-semibold text-slate-100">
                  Continue with Google
                </Text>
              </Pressable>
            </View>

            {/* Dev Quick-Switch Card */}
            <View className="mt-4 rounded-[18px] border border-[#1C2536] bg-[#0B101B] p-4">
              <Pressable
                onPress={() => setDevOpen((v) => !v)}
                className="flex-row items-center justify-between"
              >
                <Text className="text-[13px] font-semibold text-slate-200">
                  Dev Quick-Switch (Local)
                </Text>
                {devOpen ? (
                  <ChevronUp size={16} color="#94A3B8" />
                ) : (
                  <ChevronDown size={16} color="#94A3B8" />
                )}
              </Pressable>

              {devOpen ? (
                <View className="mt-3.5 gap-2.5">
                  {personaRows.map((row, rowIndex) => (
                    <View key={rowIndex} className="flex-row gap-2.5">
                      {row.map((persona) => (
                        <Pressable
                          key={persona.supabaseAuthId}
                          disabled={isLoading}
                          onPress={() => handleDevSignIn(persona)}
                          className="flex-1 items-center justify-center rounded-xl border border-[#1E293B] bg-[#0E1524] px-3 py-2.5 active:bg-slate-800"
                        >
                          <Text className="text-[12.5px] font-medium text-slate-200">
                            {persona.label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  ))}
                </View>
              ) : null}

              {isLoading ? (
                <View className="mt-3 items-center">
                  <ActivityIndicator color="#10B981" />
                </View>
              ) : null}

              {error ? (
                <Text className="mt-2.5 text-center text-xs font-medium text-amber-400">
                  {error}
                </Text>
              ) : null}
            </View>

            <Text className="mt-6 text-center text-[11.5px] text-slate-500">
              Sign in to keep your queue, scores and rivalries in sync.
            </Text>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
