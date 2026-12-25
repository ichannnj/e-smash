import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { ChevronDown, ChevronUp } from "lucide-react-native";
import { isDevAuthEnabled } from "../../lib/env";
import { usePendingAction } from "../../lib/actionLock";
import { useThemeColors } from "../../lib/theme";
import { DEV_PERSONAS, useAuthStore } from "../../stores/authStore";
import { AppButton } from "../ui/AppButton";

export function DevQuickSwitch() {
  const colors = useThemeColors();
  const signInDev = useAuthStore((s) => s.signInDev);
  const isLoading = useAuthStore((s) => s.isLoading);
  const { isPending, pending, run } = usePendingAction();
  const [open, setOpen] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const anyPending = pending.size > 0;

  if (!isDevAuthEnabled()) return null;

  const handleSignIn = async (persona: (typeof DEV_PERSONAS)[number]) => {
    setError(null);
    await run(`persona:${persona.supabaseAuthId}`, async () => {
      try {
        await signInDev(persona);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to sign in");
      }
    });
  };

  const personaRows = [DEV_PERSONAS.slice(0, 2), DEV_PERSONAS.slice(2, 4)];

  return (
    <View className="mt-4 rounded-[18px] border border-court-border bg-court-surface p-4">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((value) => !value)}
        className="min-h-[44px] flex-row items-center justify-between active:opacity-70"
      >
        <Text className="text-[13px] font-semibold text-court-ink">Dev Quick-Switch (Local)</Text>
        {open ? (
          <ChevronUp size={16} color={colors.muted} />
        ) : (
          <ChevronDown size={16} color={colors.muted} />
        )}
      </Pressable>

      {open ? (
        <View className="mt-3.5 gap-2.5">
          {personaRows.map((row, rowIndex) => (
            <View key={rowIndex} className="flex-row gap-2.5">
              {row.map((persona) => {
                const key = `persona:${persona.supabaseAuthId}`;
                return (
                  <AppButton
                    key={persona.supabaseAuthId}
                    className="flex-1"
                    size="sm"
                    variant="secondary"
                    loading={isPending(key)}
                    loadingText="Signing in..."
                    disabled={isLoading || (anyPending && !isPending(key))}
                    onPress={() => void handleSignIn(persona)}
                  >
                    {persona.label}
                  </AppButton>
                );
              })}
            </View>
          ))}
        </View>
      ) : null}

      {error ? (
        <Text
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          className="mt-2.5 text-center text-xs font-medium text-court-warning"
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}
