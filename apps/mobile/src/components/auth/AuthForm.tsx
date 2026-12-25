import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { validatePassword } from "@esmash/shared";
import {
  resendSignupConfirmation,
  sendMagicLink,
  signInWithGoogle,
  signInWithPassword,
  signUpWithPassword,
  verifyEmailOtp,
} from "../../auth/session";
import { mapSupabaseAuthError } from "./authError";
import { AuthModeSwitcher, type AuthMode } from "./AuthModeSwitcher";
import { AppButton } from "../ui/AppButton";
import { usePendingAction } from "../../lib/actionLock";
import { useThemeColors } from "../../lib/theme";

export function AuthForm() {
  const router = useRouter();
  const colors = useThemeColors();
  const [mode, setMode] = useState<AuthMode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [otp, setOtp] = useState("");
  const [awaitingOtp, setAwaitingOtp] = useState<"signup" | "email" | null>(null);
  const { isPending, pending, run } = usePendingAction();
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [showResend, setShowResend] = useState(false);
  const anyPending = pending.size > 0;

  const resetFeedback = () => {
    setError(null);
    setInfo(null);
    setShowResend(false);
  };

  const handleModeChange = (next: AuthMode) => {
    setMode(next);
    setAwaitingOtp(null);
    setOtp("");
    resetFeedback();
  };

  const handlePasswordSignIn = async () => {
    resetFeedback();
    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    await run("signin", async () => {
      try {
        await signInWithPassword(email, password);
      } catch (err) {
        const mapped = mapSupabaseAuthError(err);
        setError(mapped.message);
        setShowResend(Boolean(mapped.showResendConfirmation));
      }
    });
  };

  const handlePasswordSignUp = async () => {
    resetFeedback();
    if (!email.trim()) {
      setError("Enter your email address.");
      return;
    }
    const pwCheck = validatePassword(password);
    if (!pwCheck.valid) {
      setError(pwCheck.error);
      return;
    }
    await run("signup", async () => {
      try {
        const result = await signUpWithPassword(email, password);
        if (result.needsEmailConfirmation) {
          setAwaitingOtp("signup");
          setInfo("Check your email for a 6-digit confirmation code or link.");
        }
      } catch (err) {
        const mapped = mapSupabaseAuthError(err);
        setError(mapped.message);
      }
    });
  };

  const handleSendMagicLink = async () => {
    resetFeedback();
    if (!email.trim()) {
      setError("Enter your email address.");
      return;
    }
    await run("magic", async () => {
      try {
        await sendMagicLink(email);
        setAwaitingOtp("email");
        setInfo("We sent a magic link and 6-digit code to your email.");
      } catch (err) {
        const mapped = mapSupabaseAuthError(err);
        setError(mapped.message);
      }
    });
  };

  const handleVerifyOtp = async () => {
    if (!awaitingOtp) return;
    resetFeedback();
    if (otp.trim().length < 6) {
      setError("Enter the 6-digit code from your email.");
      return;
    }
    await run("verify", async () => {
      try {
        await verifyEmailOtp(email, otp, awaitingOtp);
      } catch (err) {
        const mapped = mapSupabaseAuthError(err);
        setError(mapped.message);
      }
    });
  };

  const handleResendConfirmation = async () => {
    resetFeedback();
    await run("resend", async () => {
      try {
        await resendSignupConfirmation(email);
        setInfo("Confirmation email resent. Check your inbox.");
      } catch (err) {
        setError(mapSupabaseAuthError(err).message);
      }
    });
  };

  const handleGoogleSignIn = async () => {
    resetFeedback();
    await run("google", async () => {
      try {
        await signInWithGoogle();
      } catch (err) {
        setError(mapSupabaseAuthError(err).message);
      }
    });
  };

  const primaryKey = awaitingOtp
    ? "verify"
    : mode === "signin"
      ? "signin"
      : mode === "signup"
        ? "signup"
        : "magic";
  const primaryLabel = awaitingOtp
    ? "Verify code"
    : mode === "signin"
      ? "Sign in"
      : mode === "signup"
        ? "Create account"
        : "Send magic link";
  const primaryLoadingText = awaitingOtp
    ? "Verifying..."
    : mode === "signin"
      ? "Signing in..."
      : mode === "signup"
        ? "Creating..."
        : "Sending...";
  const handlePrimary = awaitingOtp
    ? handleVerifyOtp
    : mode === "signin"
      ? handlePasswordSignIn
      : mode === "signup"
        ? handlePasswordSignUp
        : handleSendMagicLink;

  return (
    <View className="rounded-3xl border border-court-border bg-court-surface p-6">
      {/* Mode Switcher */}
      <AuthModeSwitcher mode={mode} disabled={anyPending} onChange={handleModeChange} />

      {/* Email Input */}
      <Text className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-court-muted">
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
        importantForAutofill="yes"
        className="mb-4 rounded-xl border border-court-border bg-court-surface px-4 py-3 text-sm text-court-ink"
      />

      {/* Password Input (Sign in & Create account) */}
      {mode !== "magic" && !awaitingOtp && (
        <>
          <View className="mb-1.5 flex-row items-center justify-between">
            <Text className="text-xs font-semibold uppercase tracking-wider text-court-muted">
              Password
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={showPassword ? "Hide password" : "Show password"}
              onPress={() => setShowPassword((v) => !v)}
              className="min-h-[44px] min-w-[44px] items-end justify-center px-1 active:opacity-70"
            >
              <Text className="text-xs font-medium text-court-primary">
                {showPassword ? "Hide" : "Show"}
              </Text>
            </Pressable>
          </View>
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder={mode === "signup" ? "At least 12 characters" : "Enter your password"}
            placeholderTextColor={colors.subtle}
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            autoCorrect={false}
            textContentType={mode === "signup" ? "newPassword" : "password"}
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            importantForAutofill="yes"
            className="mb-2 rounded-xl border border-court-border bg-court-surface px-4 py-3 text-sm text-court-ink"
          />
          {mode === "signin" && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Forgot password?"
              onPress={() => router.push("/(auth)/forgot-password" as never)}
              className="mb-4 min-h-[44px] min-w-[44px] items-end justify-center px-1 active:opacity-70"
            >
              <Text className="text-xs font-medium text-court-muted underline">
                Forgot password?
              </Text>
            </Pressable>
          )}
        </>
      )}

      {/* 6-digit OTP Input */}
      {awaitingOtp && (
        <>
          <Text className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-court-muted">
            6-digit code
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
      )}

      {error && (
        <View
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          className="mb-3 rounded-xl border border-court-danger/40 bg-court-danger/10 p-3"
        >
          <Text className="text-xs text-court-danger">{error}</Text>
          {showResend && (
            <AppButton
              size="sm"
              variant="ghost"
              loading={isPending("resend")}
              loadingText="Resending..."
              disabled={anyPending && !isPending("resend")}
              onPress={() => void handleResendConfirmation()}
            >
              Resend confirmation email
            </AppButton>
          )}
        </View>
      )}

      {info && (
        <View
          accessibilityLiveRegion="polite"
          className="mb-3 rounded-xl border border-court-primary/40 bg-court-primary/10 p-3"
        >
          <Text className="text-xs text-court-primary">{info}</Text>
        </View>
      )}

      {/* Primary Action Button */}
      {awaitingOtp ? (
        <View className="gap-2">
          <AppButton
            loading={isPending(primaryKey)}
            loadingText={primaryLoadingText}
            disabled={anyPending && !isPending(primaryKey)}
            onPress={() => void handlePrimary()}
          >
            {primaryLabel}
          </AppButton>
          {awaitingOtp === "signup" && (
            <AppButton
              variant="ghost"
              loading={isPending("resend")}
              loadingText="Resending..."
              disabled={anyPending && !isPending("resend")}
              onPress={() => void handleResendConfirmation()}
            >
              Resend confirmation email
            </AppButton>
          )}
        </View>
      ) : (
        <AppButton
          className="mt-2"
          loading={isPending(primaryKey)}
          loadingText={primaryLoadingText}
          disabled={anyPending && !isPending(primaryKey)}
          onPress={() => void handlePrimary()}
        >
          {primaryLabel}
        </AppButton>
      )}

      {/* Divider + Google OAuth */}
      <View className="my-5 flex-row items-center gap-3">
        <View className="h-px flex-1 bg-court-border" />
        <Text className="text-xs text-court-subtle">or</Text>
        <View className="h-px flex-1 bg-court-border" />
      </View>

      <AppButton
        variant="secondary"
        loading={isPending("google")}
        loadingText="Connecting..."
        disabled={anyPending && !isPending("google")}
        onPress={() => void handleGoogleSignIn()}
      >
        Continue with Google
      </AppButton>
    </View>
  );
}
