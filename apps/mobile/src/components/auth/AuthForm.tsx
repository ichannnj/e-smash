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

type AuthMode = "signin" | "signup" | "magic";

export function AuthForm() {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [otp, setOtp] = useState("");
  const [awaitingOtp, setAwaitingOtp] = useState<"signup" | "email" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [showResend, setShowResend] = useState(false);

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
    setBusy(true);
    try {
      await signInWithPassword(email, password);
    } catch (err) {
      const mapped = mapSupabaseAuthError(err);
      setError(mapped.message);
      setShowResend(Boolean(mapped.showResendConfirmation));
    } finally {
      setBusy(false);
    }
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
    setBusy(true);
    try {
      const result = await signUpWithPassword(email, password);
      if (result.needsEmailConfirmation) {
        setAwaitingOtp("signup");
        setInfo("Check your email for a 6-digit confirmation code or link.");
      }
    } catch (err) {
      const mapped = mapSupabaseAuthError(err);
      setError(mapped.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSendMagicLink = async () => {
    resetFeedback();
    if (!email.trim()) {
      setError("Enter your email address.");
      return;
    }
    setBusy(true);
    try {
      await sendMagicLink(email);
      setAwaitingOtp("email");
      setInfo("We sent a magic link and 6-digit code to your email.");
    } catch (err) {
      const mapped = mapSupabaseAuthError(err);
      setError(mapped.message);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!awaitingOtp) return;
    resetFeedback();
    if (otp.trim().length < 6) {
      setError("Enter the 6-digit code from your email.");
      return;
    }
    setBusy(true);
    try {
      await verifyEmailOtp(email, otp, awaitingOtp);
    } catch (err) {
      const mapped = mapSupabaseAuthError(err);
      setError(mapped.message);
    } finally {
      setBusy(false);
    }
  };

  const handleResendConfirmation = async () => {
    resetFeedback();
    setBusy(true);
    try {
      await resendSignupConfirmation(email);
      setInfo("Confirmation email resent. Check your inbox.");
    } catch (err) {
      setError(mapSupabaseAuthError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    resetFeedback();
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(mapSupabaseAuthError(err).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="rounded-3xl border border-slate-800 bg-[#0F172A] p-6">
      {/* Mode Switcher */}
      <View className="mb-5 flex-row rounded-xl bg-slate-900 p-1">
        {(
          [
            ["signin", "Sign in"],
            ["signup", "Create account"],
            ["magic", "Magic link"],
          ] as const
        ).map(([key, label]) => {
          const active = mode === key;
          return (
            <Pressable
              key={key}
              onPress={() => handleModeChange(key)}
              className={`flex-1 rounded-lg py-2 ${active ? "bg-emerald-500" : ""}`}
            >
              <Text
                className={`text-center text-xs font-semibold ${
                  active ? "text-slate-950" : "text-slate-400"
                }`}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Email Input */}
      <Text className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
        Email
      </Text>
      <TextInput
        value={email}
        onChangeText={setEmail}
        placeholder="you@example.com"
        placeholderTextColor="#64748B"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        textContentType="emailAddress"
        autoComplete="email"
        importantForAutofill="yes"
        className="mb-4 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm text-white"
      />

      {/* Password Input (Sign in & Create account) */}
      {mode !== "magic" && !awaitingOtp && (
        <>
          <View className="mb-1.5 flex-row items-center justify-between">
            <Text className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Password
            </Text>
            <Pressable onPress={() => setShowPassword((v) => !v)}>
              <Text className="text-xs font-medium text-emerald-400">
                {showPassword ? "Hide" : "Show"}
              </Text>
            </Pressable>
          </View>
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder={mode === "signup" ? "At least 12 characters" : "Enter your password"}
            placeholderTextColor="#64748B"
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            autoCorrect={false}
            textContentType={mode === "signup" ? "newPassword" : "password"}
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            importantForAutofill="yes"
            className="mb-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm text-white"
          />
          {mode === "signin" && (
            <Pressable
              onPress={() => router.push("/(auth)/forgot-password" as never)}
              className="mb-4 self-end"
            >
              <Text className="text-xs font-medium text-slate-400 underline">Forgot password?</Text>
            </Pressable>
          )}
        </>
      )}

      {/* 6-digit OTP Input */}
      {awaitingOtp && (
        <>
          <Text className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
            6-digit code
          </Text>
          <TextInput
            value={otp}
            onChangeText={setOtp}
            placeholder="123456"
            placeholderTextColor="#64748B"
            keyboardType="number-pad"
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            maxLength={6}
            className="mb-4 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-center text-base tracking-widest text-white"
          />
        </>
      )}

      {error && (
        <View className="mb-3 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3">
          <Text className="text-xs text-rose-300">{error}</Text>
          {showResend && (
            <Pressable onPress={handleResendConfirmation} disabled={busy} className="mt-2">
              <Text className="text-xs font-semibold text-emerald-400 underline">
                Resend confirmation email
              </Text>
            </Pressable>
          )}
        </View>
      )}

      {info && (
        <View className="mb-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3">
          <Text className="text-xs text-emerald-300">{info}</Text>
        </View>
      )}

      {/* Primary Action Button */}
      {awaitingOtp ? (
        <View className="gap-2">
          <Pressable
            onPress={handleVerifyOtp}
            disabled={busy}
            className="rounded-xl bg-emerald-500 py-3.5"
          >
            <Text className="text-center text-sm font-bold text-slate-950">
              {busy ? "Verifying..." : "Verify code"}
            </Text>
          </Pressable>
          {awaitingOtp === "signup" && (
            <Pressable onPress={handleResendConfirmation} disabled={busy} className="py-2">
              <Text className="text-center text-xs font-medium text-slate-400 underline">
                Resend confirmation email
              </Text>
            </Pressable>
          )}
        </View>
      ) : (
        <Pressable
          onPress={
            mode === "signin"
              ? handlePasswordSignIn
              : mode === "signup"
                ? handlePasswordSignUp
                : handleSendMagicLink
          }
          disabled={busy}
          className="mt-2 rounded-xl bg-emerald-500 py-3.5"
        >
          <Text className="text-center text-sm font-bold text-slate-950">
            {busy
              ? "Please wait..."
              : mode === "signin"
                ? "Sign in"
                : mode === "signup"
                  ? "Create account"
                  : "Send magic link"}
          </Text>
        </Pressable>
      )}

      {/* Divider + Google OAuth */}
      <View className="my-5 flex-row items-center gap-3">
        <View className="h-px flex-1 bg-slate-800" />
        <Text className="text-xs text-slate-500">or</Text>
        <View className="h-px flex-1 bg-slate-800" />
      </View>

      <Pressable
        onPress={handleGoogleSignIn}
        disabled={busy}
        className="rounded-xl border border-slate-700 bg-slate-900 py-3.5"
      >
        <Text className="text-center text-sm font-semibold text-white">Continue with Google</Text>
      </Pressable>
    </View>
  );
}
