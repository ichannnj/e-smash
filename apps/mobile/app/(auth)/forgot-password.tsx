import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { requestPasswordReset, verifyRecoveryOtp } from "../../src/auth/session";
import { mapSupabaseAuthError } from "../../src/components/auth/authError";
import { AppButton } from "../../src/components/ui/AppButton";
import { usePendingAction } from "../../src/lib/actionLock";
import { useThemeColors } from "../../src/lib/theme";
import { useAuthStore } from "../../src/stores/authStore";

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const setRecoveryPending = useAuthStore((s) => s.setRecoveryPending);

  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [step, setStep] = useState<"request" | "verify">("request");
  const { isPending, pending, run } = usePendingAction();
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const anyPending = pending.size > 0;

  const handleRequest = async () => {
    setError(null);
    setInfo(null);
    if (!email.trim()) {
      setError("Enter your email address.");
      return;
    }
    await run("request", async () => {
      try {
        await requestPasswordReset(email);
      } catch {
        // Uniform anti-enumeration response regardless of whether the email exists.
      }
      setStep("verify");
      setInfo("If an account exists for that email, we sent reset instructions.");
    });
  };

  const handleVerifyOtp = async () => {
    setError(null);
    if (otp.trim().length < 6) {
      setError("Enter the 6-digit recovery code from your email.");
      return;
    }
    await run("verify", async () => {
      try {
        await verifyRecoveryOtp(email, otp);
        setRecoveryPending(true);
        router.replace("/(auth)/reset-password" as never);
      } catch (err) {
        setError(mapSupabaseAuthError(err).message);
      }
    });
  };

  const primaryKey = step === "request" ? "request" : "verify";

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      className="flex-1 bg-court-bg"
    >
      <ScrollView
        className="flex-1"
        contentContainerClassName="flex-grow justify-center px-5"
        contentContainerStyle={{
          paddingTop: Math.max(insets.top, 16) + 16,
          paddingBottom: Math.max(insets.bottom, 16) + 16,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="mx-auto w-full max-w-md rounded-3xl border border-court-border bg-court-surface p-6">
          <Text accessibilityRole="header" className="text-2xl font-bold text-court-ink">
            Reset Password
          </Text>
          <Text className="mt-1 text-xs text-court-muted">
            Enter your email to receive a 6-digit recovery code or reset link.
          </Text>

          <Text className="mb-1.5 mt-5 text-xs font-semibold uppercase tracking-wider text-court-muted">
            Email
          </Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            placeholderTextColor={colors.subtle}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="emailAddress"
            autoComplete="email"
            className="mb-4 rounded-xl border border-court-border bg-court-surface px-4 py-3 text-sm text-court-ink"
          />

          {step === "verify" ? (
            <>
              <Text className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-court-muted">
                6-digit recovery code
              </Text>
              <TextInput
                value={otp}
                onChangeText={setOtp}
                placeholder="123456"
                placeholderTextColor={colors.subtle}
                keyboardType="number-pad"
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="oneTimeCode"
                autoComplete="one-time-code"
                maxLength={6}
                className="mb-4 rounded-xl border border-court-border bg-court-surface px-4 py-3 text-center text-base tracking-widest text-court-ink"
              />
            </>
          ) : null}

          {error ? (
            <View
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              className="mb-3 rounded-xl border border-court-danger/40 bg-court-danger/10 p-3"
            >
              <Text className="text-xs text-court-danger">{error}</Text>
            </View>
          ) : null}

          {info ? (
            <View
              accessibilityLiveRegion="polite"
              className="mb-3 rounded-xl border border-court-primary/40 bg-court-primary/10 p-3"
            >
              <Text className="text-xs text-court-primary">{info}</Text>
            </View>
          ) : null}

          <AppButton
            loading={isPending(primaryKey)}
            loadingText={step === "request" ? "Sending..." : "Verifying..."}
            disabled={anyPending && !isPending(primaryKey)}
            onPress={() => void (step === "request" ? handleRequest() : handleVerifyOtp())}
          >
            {step === "request" ? "Send reset code" : "Verify code"}
          </AppButton>

          <AppButton
            className="mt-4"
            variant="ghost"
            disabled={anyPending}
            onPress={() => router.back()}
          >
            Back to Sign in
          </AppButton>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
