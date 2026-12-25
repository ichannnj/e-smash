import { useEffect, useState } from "react";
import { Text, TextInput, View } from "react-native";
import { sendMagicLink, verifyEmailOtp } from "../../auth/session";
import { IS_SUPABASE_CONFIGURED } from "../../lib/supabase";
import { AppButton } from "../ui/AppButton";
import { usePendingAction } from "../../lib/actionLock";
import { useThemeColors } from "../../lib/theme";

function messageFrom(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong";
}

export function MagicLinkForm() {
  const colors = useThemeColors();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const { isPending, pending, run } = usePendingAction();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const anyPending = pending.size > 0;

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const handleSend = async () => {
    setError(null);
    setNotice(null);
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes("@")) {
      setError("Enter a valid email address");
      return;
    }
    await run("send", async () => {
      try {
        await sendMagicLink(trimmed);
        setSent(true);
        setCooldown(60);
        setCode("");
      } catch (err) {
        setError(messageFrom(err));
      }
    });
  };

  const handleResend = async () => {
    if (cooldown > 0) return;
    setError(null);
    setNotice(null);
    await run("resend", async () => {
      try {
        await sendMagicLink(email.trim());
        setCooldown(60);
        setNotice("A fresh sign-in email is on its way.");
      } catch (err) {
        setError(messageFrom(err));
      }
    });
  };

  const handleVerify = async () => {
    setError(null);
    setNotice(null);
    if (code.length !== 6) {
      setError("Enter the 6-digit code from your email");
      return;
    }
    await run("verify", async () => {
      try {
        await verifyEmailOtp(email.trim(), code);
      } catch (err) {
        setError(messageFrom(err));
      }
    });
  };

  const handleChangeEmail = () => {
    setSent(false);
    setCode("");
    setCooldown(0);
    setError(null);
    setNotice(null);
  };

  return (
    <View className="rounded-[20px] border border-court-border bg-court-surface p-5 lg:p-6">
      <Text
        accessibilityRole="header"
        className="text-[26px] font-extrabold tracking-tight text-court-ink"
      >
        {sent ? "Check your email" : "Sign in"}
      </Text>
      <Text className="mt-1 text-[13.5px] text-court-muted">
        {sent
          ? `We sent a sign-in link and 6-digit code to ${email.trim()}.`
          : "Your next match starts here."}
      </Text>

      {!IS_SUPABASE_CONFIGURED ? (
        <Text
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          className="mt-4 rounded-xl border border-court-warning/30 bg-court-warning-surface px-3.5 py-3 text-xs text-court-warning"
        >
          Supabase Auth is not configured for this build. Set the Supabase public URL and key.
        </Text>
      ) : null}

      {!sent ? (
        <>
          <View className="mt-5">
            <Text className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-court-muted">
              Email
            </Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="you@example.com"
              placeholderTextColor={colors.muted}
              className="rounded-xl border border-court-border bg-court-bg px-4 py-3.5 text-[15px] text-court-ink"
            />
          </View>

          <AppButton
            className="mt-4"
            loading={isPending("send")}
            loadingText="Sending..."
            disabled={!IS_SUPABASE_CONFIGURED || (anyPending && !isPending("send"))}
            onPress={() => void handleSend()}
          >
            Send magic link
          </AppButton>
        </>
      ) : (
        <>
          <View className="mt-5">
            <Text className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-court-muted">
              6-digit code
            </Text>
            <TextInput
              value={code}
              onChangeText={(value) => setCode(value.replace(/\D/g, "").slice(0, 6))}
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="123456"
              placeholderTextColor={colors.muted}
              className="rounded-xl border border-court-border bg-court-bg px-4 py-3.5 text-center text-[22px] font-bold tracking-[0.35em] text-court-ink"
            />
          </View>

          <AppButton
            className="mt-4"
            loading={isPending("verify")}
            loadingText="Verifying..."
            disabled={
              code.length !== 6 || !IS_SUPABASE_CONFIGURED || (anyPending && !isPending("verify"))
            }
            onPress={() => void handleVerify()}
          >
            Verify code
          </AppButton>

          <AppButton
            className="mt-3"
            variant="secondary"
            loading={isPending("resend")}
            loadingText="Sending..."
            disabled={cooldown > 0 || (anyPending && !isPending("resend"))}
            onPress={() => void handleResend()}
          >
            <Text className="text-[13.5px] font-semibold text-court-ink">
              {cooldown > 0 ? `Resend email in ${cooldown}s` : "Resend email"}
            </Text>
          </AppButton>

          <AppButton
            className="mt-3"
            variant="ghost"
            disabled={anyPending}
            onPress={handleChangeEmail}
          >
            <Text className="text-xs font-medium text-court-muted">Use a different email</Text>
          </AppButton>
        </>
      )}

      {notice ? (
        <Text
          accessibilityLiveRegion="polite"
          className="mt-3 text-center text-xs text-court-primary"
        >
          {notice}
        </Text>
      ) : null}
      {error ? (
        <Text
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          className="mt-3 text-center text-xs text-court-danger"
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}
