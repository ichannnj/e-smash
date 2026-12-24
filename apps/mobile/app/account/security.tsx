import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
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
import { mapSupabaseAuthError } from "../../src/components/auth/authError";
import { apiFetch } from "../../src/lib/api";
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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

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
    setBusy(true);
    try {
      await requestReauthentication();
      setNeedsNonce(true);
      setInfo("We sent a 6-digit verification code to your email.");
    } catch (err) {
      setError(mapSupabaseAuthError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const handleUpdatePassword = async () => {
    clearFeedback();
    const check = validatePassword(newPassword);
    if (!check.valid) {
      setError(check.error);
      return;
    }
    setBusy(true);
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
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateEmail = async () => {
    clearFeedback();
    if (!newEmail.trim()) {
      setError("Enter a new email address.");
      return;
    }
    setBusy(true);
    try {
      await updateUserEmail(newEmail);
      setNewEmail("");
      setInfo(
        "Confirmation links sent to both your current and new email addresses. Confirm both to complete the change.",
      );
    } catch (err) {
      setError(mapSupabaseAuthError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const handleLinkGoogle = async () => {
    clearFeedback();
    setBusy(true);
    try {
      await linkGoogleIdentity();
      await loadIdentities();
      setInfo("Google account linked.");
    } catch (err) {
      setError(mapSupabaseAuthError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const handleUnlink = async (identity: UserIdentity) => {
    clearFeedback();
    if (identities.length <= 1) {
      setError("You cannot unlink your only sign-in method.");
      return;
    }
    setBusy(true);
    try {
      await unlinkUserIdentity(identity);
      await loadIdentities();
      setInfo(`Unlinked ${identity.provider}.`);
    } catch (err) {
      setError(mapSupabaseAuthError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const handleSignOutScope = async (scope: "others" | "global") => {
    clearFeedback();
    setBusy(true);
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
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAccount = async () => {
    clearFeedback();
    if (deleteConfirm.trim() !== "DELETE") {
      setError('Type "DELETE" to confirm account deletion.');
      return;
    }
    setBusy(true);
    try {
      await apiFetch("/auth/me", { method: "DELETE" });
      await signOut();
      router.replace("/(auth)/login");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete account.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView className="flex-1 bg-slate-950" contentContainerClassName="px-4 py-6">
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
            <Pressable onPress={() => setShowPassword((v) => !v)}>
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
          <Pressable
            onPress={() => void handleUpdatePassword()}
            disabled={busy}
            className="rounded-xl bg-emerald-500 py-3"
          >
            <Text className="text-center text-sm font-bold text-slate-950">Update Password</Text>
          </Pressable>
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
          <Pressable
            onPress={() => void handleUpdateEmail()}
            disabled={busy}
            className="rounded-xl border border-slate-700 bg-slate-800 py-3"
          >
            <Text className="text-center text-sm font-semibold text-white">Send Email Change</Text>
          </Pressable>
        </View>

        {/* Linked Providers */}
        <View className="rounded-2xl border border-slate-800 bg-slate-900 p-5 gap-3">
          <Text className="text-base font-bold text-slate-100">Linked Sign-In Methods</Text>
          {identities.map((id) => (
            <View
              key={id.id}
              className="flex-row items-center justify-between rounded-xl bg-slate-950 px-3 py-2.5"
            >
              <Text className="text-sm font-medium capitalize text-slate-200">{id.provider}</Text>
              <Pressable onPress={() => void handleUnlink(id)} disabled={busy}>
                <Text className="text-xs font-semibold text-rose-400">Unlink</Text>
              </Pressable>
            </View>
          ))}
          <Pressable
            onPress={() => void handleLinkGoogle()}
            disabled={busy}
            className="rounded-xl border border-slate-700 bg-slate-800 py-3"
          >
            <Text className="text-center text-sm font-semibold text-white">
              Link Google Account
            </Text>
          </Pressable>
        </View>

        {/* Sessions */}
        <View className="rounded-2xl border border-slate-800 bg-slate-900 p-5 gap-3">
          <Text className="text-base font-bold text-slate-100">Sessions</Text>
          <Pressable
            onPress={() => void handleSignOutScope("others")}
            disabled={busy}
            className="rounded-xl border border-slate-700 bg-slate-800 py-3"
          >
            <Text className="text-center text-sm font-semibold text-white">
              Sign out other devices
            </Text>
          </Pressable>
          <Pressable
            onPress={() => void handleSignOutScope("global")}
            disabled={busy}
            className="rounded-xl border border-amber-500/40 bg-amber-500/10 py-3"
          >
            <Text className="text-center text-sm font-semibold text-amber-300">
              Sign out everywhere
            </Text>
          </Pressable>
        </View>

        {/* Danger Zone */}
        <View className="rounded-2xl border border-rose-500/40 bg-rose-950/20 p-5 gap-3">
          <Text className="text-base font-bold text-rose-300">Danger Zone</Text>
          <Text className="text-xs text-slate-400">
            Permanently delete your account. Type DELETE below to confirm.
          </Text>
          <TextInput
            value={deleteConfirm}
            onChangeText={setDeleteConfirm}
            placeholder="Type DELETE"
            placeholderTextColor="#64748B"
            autoCapitalize="characters"
            className="rounded-xl border border-rose-500/40 bg-slate-950 px-4 py-3 text-sm text-white"
          />
          <Pressable
            onPress={() => void handleDeleteAccount()}
            disabled={busy}
            className="rounded-xl bg-rose-600 py-3"
          >
            <Text className="text-center text-sm font-bold text-white">Delete Account</Text>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
}

export default function SecurityScreen() {
  return (
    <AuthGate>
      <SecurityContent />
    </AuthGate>
  );
}
