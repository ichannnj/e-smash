import { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { UserIdentity } from "@supabase/supabase-js";
import { validatePassword } from "@esmash/shared";
import {
  getUserIdentities,
  linkGoogleIdentity,
  requestReauthentication,
  signOutScope,
  unlinkUserIdentity,
  updateUserEmail,
  updateUserPassword,
} from "../../src/auth/session";
import { AuthGate } from "../../src/components/AuthGate";
import { DangerZoneSection } from "../../src/components/account/DangerZoneSection";
import { LinkedIdentitiesSection } from "../../src/components/account/LinkedIdentitiesSection";
import { mapSupabaseAuthError } from "../../src/components/auth/authError";
import { AppButton } from "../../src/components/ui/AppButton";
import { apiFetch } from "../../src/lib/api";
import { usePendingAction } from "../../src/lib/actionLock";
import { useThemeColors } from "../../src/lib/theme";
import { useAuthStore } from "../../src/stores/authStore";

function SecurityContent() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const signOut = useAuthStore((s) => s.signOut);

  const [identities, setIdentities] = useState<UserIdentity[]>([]);
  const [newPassword, setNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [nonce, setNonce] = useState("");
  const [needsNonce, setNeedsNonce] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const { isPending, pending, run } = usePendingAction();
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const anyPending = pending.size > 0;

  const loadIdentities = async () => {
    try {
      const list = await getUserIdentities();
      setIdentities(list);
    } catch {
      // Ignore if session is dev-token without Supabase identities
    }
  };

  useEffect(() => {
    void loadIdentities();
  }, []);

  const clearFeedback = () => {
    setError(null);
    setInfo(null);
  };

  const handleRequestNonce = async () => {
    clearFeedback();
    await run("nonce", async () => {
      try {
        await requestReauthentication();
        setNeedsNonce(true);
        setInfo("We sent a 6-digit verification code to your email.");
      } catch (err) {
        setError(mapSupabaseAuthError(err).message);
      }
    });
  };

  const handleUpdatePassword = async () => {
    clearFeedback();
    const check = validatePassword(newPassword);
    if (!check.valid) {
      setError(check.error);
      return;
    }
    await run("password", async () => {
      try {
        await updateUserPassword(newPassword, needsNonce ? nonce : undefined);
        setNewPassword("");
        setNonce("");
        setNeedsNonce(false);
        setInfo("Password updated.");
      } catch (err) {
        const code =
          typeof err === "object" && err !== null && "code" in err
            ? String((err as { code?: unknown }).code ?? "")
            : "";
        if (code === "reauthentication_needed") {
          await handleRequestNonce();
          return;
        }
        setError(mapSupabaseAuthError(err).message);
      }
    });
  };

  const handleUpdateEmail = async () => {
    clearFeedback();
    if (!newEmail.trim()) {
      setError("Enter a new email address.");
      return;
    }
    await run("email", async () => {
      try {
        await updateUserEmail(newEmail);
        setNewEmail("");
        setInfo(
          "Confirmation links sent to both your current and new email addresses. Confirm both to complete the change.",
        );
      } catch (err) {
        setError(mapSupabaseAuthError(err).message);
      }
    });
  };

  const handleLinkGoogle = async () => {
    clearFeedback();
    await run("link-google", async () => {
      try {
        await linkGoogleIdentity();
        await loadIdentities();
        setInfo("Google account linked.");
      } catch (err) {
        setError(mapSupabaseAuthError(err).message);
      }
    });
  };

  const handleUnlink = async (identity: UserIdentity) => {
    clearFeedback();
    if (identities.length <= 1) {
      setError("You cannot unlink your only sign-in method.");
      return;
    }
    await run(`unlink:${identity.id}`, async () => {
      try {
        await unlinkUserIdentity(identity);
        await loadIdentities();
        setInfo(`Unlinked ${identity.provider}.`);
      } catch (err) {
        setError(mapSupabaseAuthError(err).message);
      }
    });
  };

  const handleSignOutScope = async (scope: "others" | "global") => {
    clearFeedback();
    const key = scope === "global" ? "signout-global" : "signout-others";
    await run(key, async () => {
      try {
        await signOutScope(scope);
        if (scope === "global") {
          await signOut();
          router.replace("/(auth)/login");
        } else {
          setInfo("Signed out of all other devices.");
        }
      } catch (err) {
        setError(mapSupabaseAuthError(err).message);
      }
    });
  };

  const handleDeleteAccount = async () => {
    clearFeedback();
    if (deleteConfirm.trim() !== "DELETE") {
      setError('Type "DELETE" to confirm account deletion.');
      return;
    }
    await run("delete", async () => {
      try {
        await apiFetch("/auth/me", { method: "DELETE" });
        await signOut();
        router.replace("/(auth)/login");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not delete account.");
      }
    });
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      className="flex-1 bg-court-bg"
    >
      <ScrollView
        className="flex-1"
        contentContainerClassName="px-4"
        contentContainerStyle={{
          paddingTop: Math.max(insets.top, 12) + 8,
          paddingBottom: Math.max(insets.bottom, 16) + 16,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="mx-auto w-full max-w-md gap-5">
          <Text accessibilityRole="header" className="text-2xl font-bold text-court-ink">
            Account & Security
          </Text>

          {error ? (
            <View
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              className="rounded-xl border border-court-danger/40 bg-court-danger/10 p-3"
            >
              <Text className="text-xs text-court-danger">{error}</Text>
            </View>
          ) : null}

          {info ? (
            <View
              accessibilityLiveRegion="polite"
              className="rounded-xl border border-court-primary/40 bg-court-primary/10 p-3"
            >
              <Text className="text-xs text-court-primary">{info}</Text>
            </View>
          ) : null}

          {/* Password */}
          <View className="rounded-2xl border border-court-border bg-court-surface p-5 gap-3">
            <View className="flex-row items-center justify-between">
              <Text accessibilityRole="header" className="text-base font-bold text-court-ink">
                Change / Set Password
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
              value={newPassword}
              onChangeText={setNewPassword}
              placeholder="New password (min 12 chars)"
              placeholderTextColor={colors.subtle}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="newPassword"
              autoComplete="new-password"
              className="rounded-xl border border-court-border bg-court-bg px-4 py-3 text-sm text-court-ink"
            />
            {needsNonce ? (
              <TextInput
                value={nonce}
                onChangeText={setNonce}
                placeholder="6-digit verification code"
                placeholderTextColor={colors.subtle}
                keyboardType="number-pad"
                maxLength={6}
                className="rounded-xl border border-court-border bg-court-bg px-4 py-3 text-sm text-court-ink"
              />
            ) : null}
            <AppButton
              loading={isPending("password")}
              loadingText="Updating..."
              disabled={anyPending && !isPending("password")}
              onPress={() => void handleUpdatePassword()}
            >
              Update Password
            </AppButton>
          </View>

          {/* Email */}
          <View className="rounded-2xl border border-court-border bg-court-surface p-5 gap-3">
            <Text accessibilityRole="header" className="text-base font-bold text-court-ink">
              Change Email
            </Text>
            <Text className="text-xs text-court-muted">
              Requires confirming links sent to both your current and new email addresses.
            </Text>
            <TextInput
              value={newEmail}
              onChangeText={setNewEmail}
              placeholder="new@example.com"
              placeholderTextColor={colors.subtle}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              className="rounded-xl border border-court-border bg-court-bg px-4 py-3 text-sm text-court-ink"
            />
            <AppButton
              variant="secondary"
              loading={isPending("email")}
              loadingText="Sending..."
              disabled={anyPending && !isPending("email")}
              onPress={() => void handleUpdateEmail()}
            >
              Send Email Change
            </AppButton>
          </View>

          {/* Linked Providers */}
          <LinkedIdentitiesSection
            identities={identities}
            anyPending={anyPending}
            isPending={isPending}
            onLinkGoogle={() => void handleLinkGoogle()}
            onUnlink={(identity) => void handleUnlink(identity)}
          />

          {/* Sessions */}
          <View className="rounded-2xl border border-court-border bg-court-surface p-5 gap-3">
            <Text accessibilityRole="header" className="text-base font-bold text-court-ink">
              Sessions
            </Text>
            <AppButton
              variant="secondary"
              loading={isPending("signout-others")}
              loadingText="Signing out..."
              disabled={anyPending && !isPending("signout-others")}
              onPress={() => void handleSignOutScope("others")}
            >
              Sign out other devices
            </AppButton>
            <AppButton
              variant="destructive"
              loading={isPending("signout-global")}
              loadingText="Signing out..."
              disabled={anyPending && !isPending("signout-global")}
              onPress={() => void handleSignOutScope("global")}
            >
              Sign out everywhere
            </AppButton>
          </View>

          {/* Danger Zone */}
          <DangerZoneSection
            deleteConfirm={deleteConfirm}
            onChangeDeleteConfirm={setDeleteConfirm}
            loading={isPending("delete")}
            disabled={anyPending && !isPending("delete")}
            onDelete={() => void handleDeleteAccount()}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export default function SecurityScreen() {
  return (
    <AuthGate>
      <SecurityContent />
    </AuthGate>
  );
}
