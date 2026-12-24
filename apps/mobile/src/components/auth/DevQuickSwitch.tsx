import { useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { ChevronDown, ChevronUp } from "lucide-react-native";
import { isDevAuthEnabled } from "../../lib/env";
import { DEV_PERSONAS, useAuthStore } from "../../stores/authStore";

export function DevQuickSwitch() {
  const signInDev = useAuthStore((s) => s.signInDev);
  const isLoading = useAuthStore((s) => s.isLoading);
  const [open, setOpen] = useState(true);
  const [error, setError] = useState<string | null>(null);

  if (!isDevAuthEnabled()) return null;

  const handleSignIn = async (persona: (typeof DEV_PERSONAS)[number]) => {
    setError(null);
    try {
      await signInDev(persona);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to sign in");
    }
  };

  const personaRows = [DEV_PERSONAS.slice(0, 2), DEV_PERSONAS.slice(2, 4)];

  return (
    <View className="mt-4 rounded-[18px] border border-[#1C2536] bg-[#0B101B] p-4">
      <Pressable
        onPress={() => setOpen((value) => !value)}
        className="flex-row items-center justify-between"
      >
        <Text className="text-[13px] font-semibold text-slate-200">Dev Quick-Switch (Local)</Text>
        {open ? <ChevronUp size={16} color="#94A3B8" /> : <ChevronDown size={16} color="#94A3B8" />}
      </Pressable>

      {open ? (
        <View className="mt-3.5 gap-2.5">
          {personaRows.map((row, rowIndex) => (
            <View key={rowIndex} className="flex-row gap-2.5">
              {row.map((persona) => (
                <Pressable
                  key={persona.supabaseAuthId}
                  disabled={isLoading}
                  onPress={() => void handleSignIn(persona)}
                  className="flex-1 items-center justify-center rounded-xl border border-[#1E293B] bg-[#0E1524] px-3 py-2.5 active:bg-slate-800"
                >
                  <Text className="text-[12.5px] font-medium text-slate-200">{persona.label}</Text>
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
        <Text className="mt-2.5 text-center text-xs font-medium text-amber-400">{error}</Text>
      ) : null}
    </View>
  );
}
