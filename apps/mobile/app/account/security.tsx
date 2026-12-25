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
import { useAuthStore } from "../../src/stores/authStore";

function SecurityContent() {
  const router = useRouter();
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
      className="flex-1 bg-slate-950"
    >
      <ScrollView
        className="flex-1"
        contentContainerClassName="px-4 py-6"
        keyboardShouldPersistTaps="handled"
      >
        <View className="mx-auto w-full max-w-md gap-5">
          <Text className="text-2xl font-bold text-slate-50">Account & Security</Text>

          {error ? (
            <View className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3">
              <Text className="text-xs text-rose-300">{error}</Text>
            </View>
          ) : null}

          {info ? (
            <View className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3">
              <Text className="text-xs text-emerald-300">{info}</Text>
            </View>
          ) : null}

          {/* Password */}
          <View className="rounded-2xl border border-slate-800 bg-slate-900 p-5 gap-3">
            <View className="flex-row items-center justify-between">
              <Text className="text-base font-bold text-slate-100">Change / Set Password</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => setShowPassword((v) => !v)}
                className="min-h-[44px] justify-center px-1 active:opacity-70"
              >
                <Text className="text-xs font-medium text-emerald-400">
                  {showPassword ? "Hide" : "Show"}
                </Text>
              </Pressable>
            </View>
            <TextInput
              value={newPassword}
              onChangeText={setNewPassword}
              placeholder="New password (min 12 chars)"
              placeholderTextColor="#64748B"
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="newPassword"
              autoComplete="new-password"
              className="rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white"
            />
            {needsNonce ? (
              <TextInput
                value={nonce}
                onChangeText={setNonce}
                placeholder="6-digit verification code"
                placeholderTextColor="#64748B"
                keyboardType="number-pad"
                maxLength={6}
                className="rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white"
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
          <View className="rounded-2xl border border-slate-800 bg-slate-900 p-5 gap-3">
            <Text className="text-base font-bold text-slate-100">Change Email</Text>
            <Text className="text-xs text-slate-400">
              Requires confirming links sent to both your current and new email addresses.
            </Text>
            <TextInput
              value={newEmail}
              onChangeText={setNewEmail}
              placeholder="new@example.com"
              placeholderTextColor="#64748B"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              className="rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white"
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
          <View className="rounded-2xl border border-slate-800 bg-slate-900 p-5 gap-3">
            <Text className="text-base font-bold text-slate-100">Sessions</Text>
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
