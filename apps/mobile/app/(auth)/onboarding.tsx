import { useEffect, useRef, useState } from "react";
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { Redirect, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { SkillTier } from "@esmash/shared";
import { profileSeedFromIdentity } from "../../src/auth/profileSeed";
import { AuthLoadingScreen, AuthRetryScreen } from "../../src/components/AuthGate";
import { AppButton } from "../../src/components/ui/AppButton";
import { ApiError } from "../../src/lib/api";
import { usePendingAction } from "../../src/lib/actionLock";
import { useThemeColors } from "../../src/lib/theme";
import { useAuthStore } from "../../src/stores/authStore";

const TIERS: Array<{ tier: SkillTier; label: string; elo: number; desc: string }> = [
  { tier: "BEGINNER", label: "Beginner", elo: 1000, desc: "New to the court" },
  { tier: "INTERMEDIATE", label: "Intermediate", elo: 1200, desc: "Comfortable in rallies" },
  { tier: "ADVANCED", label: "Advanced", elo: 1450, desc: "Compete regularly" },
  { tier: "PRO", label: "Pro", elo: 1700, desc: "Tournament-level play" },
];

export default function OnboardingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const onboard = useAuthStore((s) => s.onboard);
  const status = useAuthStore((s) => s.status);
  const identity = useAuthStore((s) => s.identity);
  const seed = profileSeedFromIdentity(identity);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState(seed.displayName);
  const [skillTier, setSkillTier] = useState<SkillTier>("ADVANCED");
  const [error, setError] = useState<string | null>(null);
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const { isPending, pending, run } = usePendingAction();
  const displayNameTouched = useRef(false);
  const anyPending = pending.size > 0;

  useEffect(() => {
    if (!displayNameTouched.current && !displayName && seed.displayName) {
      setDisplayName(seed.displayName);
    }
  }, [displayName, seed.displayName]);

  const handleSubmit = async () => {
    setError(null);
    setUsernameError(null);
    if (!username.trim() || !displayName.trim()) {
      setError("Username and display name are required");
      return;
    }
    await run("onboard", async () => {
      try {
        await onboard({
          username: username.trim().replace(/^@/, ""),
          displayName: displayName.trim(),
          skillTier,
          avatarUrl: seed.avatarUrl || undefined,
        });
        router.replace("/(tabs)");
      } catch (err) {
        if (err instanceof ApiError && err.status === 409) {
          setUsernameError("Username is already taken");
        } else {
          setError(err instanceof Error ? err.message : "Onboarding failed");
        }
      }
    });
  };

  if (status === "initializing" || status === "resolving") {
    return <AuthLoadingScreen />;
  }
  if (status === "unavailable") {
    return <AuthRetryScreen />;
  }
  if (status === "signedOut") {
    return <Redirect href="/(auth)/login" />;
  }
  if (status === "ready") {
    return <Redirect href="/(tabs)" />;
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      className="flex-1 bg-court-bg"
    >
      <ScrollView
        className="flex-1"
        contentContainerClassName="flex-grow justify-center px-5 pb-8 md:px-8"
        keyboardShouldPersistTaps="handled"
      >
        <View
          className="mx-auto w-full max-w-md gap-6 md:max-w-3xl"
          style={{ paddingTop: Math.max(insets.top, 16) + 12 }}
        >
          <View className="flex-row items-center gap-4">
            {seed.avatarUrl ? (
              <Image
                source={{ uri: seed.avatarUrl }}
                accessibilityLabel="Profile avatar from sign-in provider"
                className="h-14 w-14 rounded-full"
              />
            ) : null}
            <View className="flex-1">
              <Text className="text-[11px] font-semibold uppercase tracking-[0.2em] text-court-accent">
                Player Setup / 01
              </Text>
              <Text
                accessibilityRole="header"
                className="mt-2 text-[32px] font-black tracking-tight text-court-ink md:text-4xl"
              >
                Build your profile
              </Text>
              <Text className="mt-1.5 text-[14px] text-court-muted">
                Choose a starting tier. Match results adjust your ELO.
              </Text>
            </View>
          </View>

          <View className="gap-6 md:flex-row md:items-start md:gap-8">
            <View className="gap-4 md:flex-1">
              <View>
                <Text className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-court-muted">
                  Display Name
                </Text>
                <TextInput
                  value={displayName}
                  onChangeText={(value) => {
                    displayNameTouched.current = true;
                    setDisplayName(value);
                  }}
                  placeholder="Alex Rivera"
                  placeholderTextColor={colors.muted}
                  className="rounded-xl border border-court-border bg-court-bg px-4 py-3.5 text-[15px] font-medium text-court-ink"
                />
              </View>

              <View>
                <Text className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-court-muted">
                  Username
                </Text>
                <TextInput
                  value={username}
                  onChangeText={(value) => {
                    setUsername(value);
                    setUsernameError(null);
                  }}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="@alexrally"
                  placeholderTextColor={colors.muted}
                  className="rounded-xl border border-court-border bg-court-bg px-4 py-3.5 text-[15px] font-medium text-court-ink"
                />
                {usernameError ? (
                  <Text
                    accessibilityRole="alert"
                    accessibilityLiveRegion="polite"
                    className="mt-1.5 text-xs text-court-danger"
                  >
                    {usernameError}
                  </Text>
                ) : null}
              </View>

              {error ? (
                <Text
                  accessibilityRole="alert"
                  accessibilityLiveRegion="polite"
                  className="text-xs text-court-danger"
                >
                  {error}
                </Text>
              ) : null}

              <View className="hidden md:flex pt-2 gap-3">
                <AppButton
                  loading={isPending("onboard")}
                  loadingText="Saving..."
                  disabled={anyPending && !isPending("onboard")}
                  onPress={() => void handleSubmit()}
                >
                  Enter the Court →
                </AppButton>
                <Text className="text-center text-[12.5px] text-court-muted">
                  You can update your profile anytime.
                </Text>
              </View>
            </View>

            <View className="gap-3 md:flex-1">
              <View className="flex-row items-center justify-between">
                <Text
                  accessibilityRole="header"
                  className="text-[20px] font-extrabold text-court-ink"
                >
                  Skill tier
                </Text>
                <Text className="text-[11px] font-semibold uppercase tracking-[0.18em] text-court-info">
                  Starting ELO
                </Text>
              </View>

              {TIERS.map((item) => {
                const selected = skillTier === item.tier;
                return (
                  <Pressable
                    key={item.tier}
                    accessibilityRole="button"
                    accessibilityLabel={`${item.label} tier, ${item.elo} ELO`}
                    accessibilityState={{ selected }}
                    onPress={() => setSkillTier(item.tier)}
                    className={`min-h-[44px] min-w-[44px] flex-row items-center justify-between rounded-[16px] border px-4 py-4 ${
                      selected
                        ? "border-court-primary bg-court-surface-green"
                        : "border-court-border bg-court-surface"
                    }`}
                  >
                    <View className="flex-row items-center gap-3.5">
                      <View
                        className={`h-6 w-6 items-center justify-center rounded-full border-[1.5px] ${
                          selected ? "border-court-accent" : "border-court-muted"
                        }`}
                      >
                        {selected ? (
                          <View className="h-3 w-3 rounded-full bg-court-accent" />
                        ) : null}
                      </View>
                      <View>
                        <Text className="text-[16px] font-bold text-court-ink">{item.label}</Text>
                        <Text className="mt-0.5 text-[13px] text-court-muted">{item.desc}</Text>
                      </View>
                    </View>
                    <View
                      className={`rounded-lg px-3 py-1.5 ${
                        selected ? "bg-court-surface-accent" : "bg-court-surface-info"
                      }`}
                    >
                      <Text
                        className={`text-[11.5px] font-bold tracking-wider ${
                          selected ? "text-court-accent" : "text-court-info"
                        }`}
                      >
                        {item.elo} ELO
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View className="gap-3.5 pt-2 md:hidden">
            <AppButton
              loading={isPending("onboard")}
              loadingText="Saving..."
              disabled={anyPending && !isPending("onboard")}
              onPress={() => void handleSubmit()}
            >
              Enter the Court →
            </AppButton>

            <Text className="text-center text-[12.5px] text-court-muted">
              You can update your profile anytime.
            </Text>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
