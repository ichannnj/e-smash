import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Shield, Users } from "lucide-react-native";
import { apiFetch } from "../lib/api";
import { useAuthStore } from "../stores/authStore";

interface ClubSummary {
  id: string;
  name: string;
  description?: string | null;
  visibility: "PUBLIC" | "PRIVATE";
  inviteCode: string;
  myRole?: "OWNER" | "ADMIN" | "MEMBER";
  _count?: { members: number; rooms: number };
}

interface ClubsListResponse {
  myClubs: ClubSummary[];
  discoverClubs: ClubSummary[];
}

export function ClubsSection() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);

  const [inviteCode, setInviteCode] = useState("");
  const [clubName, setClubName] = useState("");
  const [visibility, setVisibility] = useState<"PUBLIC" | "PRIVATE">("PUBLIC");
  const [showCreate, setShowCreate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clubsQuery = useQuery({
    queryKey: ["clubs"],
    queryFn: () => apiFetch<ClubsListResponse>("/clubs"),
    enabled: Boolean(user),
  });

  const handleJoinClub = async (codeOverride?: string) => {
    const code = (codeOverride ?? inviteCode).trim().toUpperCase();
    if (!code) return;
    setError(null);
    setBusy(true);
    try {
      const club = await apiFetch<{ id: string }>("/clubs/join", {
        method: "POST",
        body: JSON.stringify({ inviteCode: code }),
      });
      setInviteCode("");
      await queryClient.invalidateQueries({ queryKey: ["clubs"] });
      router.push(`/club/${club.id}` as never);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join club");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateClub = async () => {
    if (!clubName.trim()) return;
    setError(null);
    setBusy(true);
    try {
      const club = await apiFetch<{ id: string }>("/clubs", {
        method: "POST",
        body: JSON.stringify({ name: clubName.trim(), visibility }),
      });
      setClubName("");
      setShowCreate(false);
      await queryClient.invalidateQueries({ queryKey: ["clubs"] });
      router.push(`/club/${club.id}` as never);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create club");
    } finally {
      setBusy(false);
    }
  };

  const myClubs = clubsQuery.data?.myClubs ?? [];
  const discoverClubs = clubsQuery.data?.discoverClubs ?? [];

  return (
    <View className="mt-6 gap-4">
      <View className="flex-row items-center justify-between">
        <Text className="text-lg font-bold text-white">Clubs</Text>
        <Pressable
          onPress={() => setShowCreate((v) => !v)}
          className="flex-row items-center gap-1 rounded-full bg-emerald-500/20 px-3 py-1.5"
        >
          <Plus size={14} color="#34d399" />
          <Text className="text-xs font-semibold text-emerald-300">New Club</Text>
        </Pressable>
      </View>

      {error ? <Text className="text-xs text-rose-400">{error}</Text> : null}

      {showCreate ? (
        <View className="gap-3 rounded-2xl border border-slate-800 bg-slate-900/90 p-4">
          <TextInput
            value={clubName}
            onChangeText={setClubName}
            placeholder="Club name (e.g. Eastside Smashers)"
            placeholderTextColor="#64748b"
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
          />
          <View className="flex-row gap-2">
            {(["PUBLIC", "PRIVATE"] as const).map((vis) => (
              <Pressable
                key={vis}
                onPress={() => setVisibility(vis)}
                className={`flex-1 items-center rounded-xl py-2 ${
                  visibility === vis ? "bg-emerald-500" : "bg-slate-800"
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    visibility === vis ? "text-slate-950" : "text-slate-300"
                  }`}
                >
                  {vis}
                </Text>
              </Pressable>
            ))}
          </View>
          <Pressable
            disabled={busy}
            onPress={handleCreateClub}
            className="items-center rounded-xl bg-emerald-500 py-2.5"
          >
            <Text className="text-sm font-bold text-slate-950">Create Club</Text>
          </Pressable>
        </View>
      ) : null}

      <View className="flex-row gap-2">
        <TextInput
          value={inviteCode}
          onChangeText={setInviteCode}
          placeholder="Club invite code"
          placeholderTextColor="#64748b"
          autoCapitalize="characters"
          className="flex-1 rounded-xl border border-slate-800 bg-slate-900 px-3 py-2.5 text-sm text-white"
        />
        <Pressable
          disabled={busy}
          onPress={() => handleJoinClub()}
          className="items-center justify-center rounded-xl bg-slate-800 px-4"
        >
          <Text className="text-xs font-semibold text-white">Join</Text>
        </Pressable>
      </View>

      <View className="gap-2">
        <Text className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          My Clubs ({myClubs.length})
        </Text>
        {myClubs.map((club) => (
          <Pressable
            key={club.id}
            onPress={() => router.push(`/club/${club.id}` as never)}
            className="flex-row items-center justify-between rounded-2xl border border-slate-800 bg-slate-900/70 p-3.5"
          >
            <View className="gap-1">
              <View className="flex-row items-center gap-2">
                <Text className="text-sm font-semibold text-white">{club.name}</Text>
                {club.visibility === "PRIVATE" ? <Shield size={12} color="#94a3b8" /> : null}
              </View>
              <Text className="text-xs text-slate-400">
                {club.myRole} · {club._count?.members ?? 0} members · {club._count?.rooms ?? 0} live
              </Text>
            </View>
            <Users size={16} color="#34d399" />
          </Pressable>
        ))}
      </View>

      {discoverClubs.length > 0 ? (
        <View className="gap-2">
          <Text className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Discover Public Clubs
          </Text>
          {discoverClubs.map((club) => (
            <View
              key={club.id}
              className="flex-row items-center justify-between rounded-2xl border border-slate-800 bg-slate-900/50 p-3.5"
            >
              <Pressable
                onPress={() => router.push(`/club/${club.id}` as never)}
                className="flex-1 gap-1"
              >
                <Text className="text-sm font-semibold text-white">{club.name}</Text>
                <Text className="text-xs text-slate-400">
                  {club._count?.members ?? 0} members · {club._count?.rooms ?? 0} live
                </Text>
              </Pressable>
              <Pressable
                disabled={busy}
                onPress={() => handleJoinClub(club.inviteCode)}
                className="rounded-xl bg-emerald-500/20 px-3 py-1.5"
              >
                <Text className="text-xs font-semibold text-emerald-300">Join</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
