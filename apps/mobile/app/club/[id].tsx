import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, LogOut, Play, Plus } from "lucide-react-native";
import type { RoomSnapshot } from "@esmash/shared";
import { apiFetch } from "../../src/lib/api";
import { ClubActivityFeed } from "../../src/components/ClubActivityFeed";
import { ClubRecapPanel } from "../../src/components/ClubRecapPanel";
import { ClubStatsPanels } from "../../src/components/ClubStatsPanels";

interface ClubMemberItem {
  id: string;
  role: "OWNER" | "ADMIN" | "MEMBER";
  gamesPlayed: number;
  wins: number;
  losses: number;
  user: { id: string; displayName: string; username: string; doublesRating: number };
}

interface ClubRoomItem {
  id: string;
  code: string;
  name: string;
  status: "OPEN" | "ACTIVE" | "ENDED";
  _count: { courts: number; participants: number };
}

interface ClubDetailResponse {
  id: string;
  name: string;
  description?: string | null;
  visibility: "PUBLIC" | "PRIVATE";
  inviteCode: string;
  allowMembersToHost: boolean;
  myMembership: ClubMemberItem | null;
  members: ClubMemberItem[];
  activeSessions: ClubRoomItem[];
  pastSessions: ClubRoomItem[];
}

export default function ClubDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clubQuery = useQuery({
    queryKey: ["club", id],
    queryFn: () => apiFetch<ClubDetailResponse>(`/clubs/${id}`),
    enabled: Boolean(id),
  });

  const club = clubQuery.data;
  const myRole = club?.myMembership?.role;
  const canHost =
    myRole === "OWNER" || myRole === "ADMIN" || (myRole === "MEMBER" && club?.allowMembersToHost);

  const handleJoinSession = async (joinCode: string) => {
    setError(null);
    setBusy(true);
    try {
      const snapshot = await apiFetch<RoomSnapshot>("/rooms/join", {
        method: "POST",
        body: JSON.stringify({ joinCode }),
      });
      router.push(`/room/${snapshot.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join session");
    } finally {
      setBusy(false);
    }
  };

  const handleHostSession = async () => {
    if (!club) return;
    setError(null);
    setBusy(true);
    try {
      const snapshot = await apiFetch<RoomSnapshot>("/rooms", {
        method: "POST",
        body: JSON.stringify({
          name: `${club.name} Session`,
          clubId: club.id,
          courtCount: 2,
        }),
      });
      await queryClient.invalidateQueries({ queryKey: ["club", id] });
      router.push(`/room/${snapshot.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not host session");
    } finally {
      setBusy(false);
    }
  };

  const handleLeaveClub = async () => {
    if (!club) return;
    setError(null);
    setBusy(true);
    try {
      await apiFetch(`/clubs/${club.id}/leave`, { method: "POST" });
      await queryClient.invalidateQueries({ queryKey: ["clubs"] });
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not leave club");
    } finally {
      setBusy(false);
    }
  };

  const handleToggleAdmin = async (member: ClubMemberItem) => {
    if (!club) return;
    const nextRole = member.role === "ADMIN" ? "MEMBER" : "ADMIN";
    setBusy(true);
    try {
      await apiFetch(`/clubs/${club.id}/members/${member.id}/role`, {
        method: "PATCH",
        body: JSON.stringify({ role: nextRole }),
      });
      await queryClient.invalidateQueries({ queryKey: ["club", id] });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update role");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView
      className="flex-1 bg-slate-950"
      contentContainerStyle={{
        paddingTop: insets.top + 12,
        paddingBottom: 40,
        paddingHorizontal: 16,
      }}
    >
      <View className="flex-row items-center justify-between">
        <Pressable onPress={() => router.back()} className="rounded-full bg-slate-900 p-2">
          <ArrowLeft size={18} color="#f8fafc" />
        </Pressable>
        {club?.myMembership ? (
          <Pressable
            disabled={busy}
            onPress={handleLeaveClub}
            className="flex-row items-center gap-1 rounded-full bg-rose-500/15 px-3 py-1.5"
          >
            <LogOut size={14} color="#fb7185" />
            <Text className="text-xs font-semibold text-rose-300">Leave</Text>
          </Pressable>
        ) : null}
      </View>

      {error ? <Text className="mt-3 text-xs text-rose-400">{error}</Text> : null}

      {club ? (
        <View className="mt-4 gap-6">
          <View className="gap-1">
            <Text className="text-2xl font-bold text-white">{club.name}</Text>
            <Text className="text-xs text-slate-400">
              {club.visibility} · Invite Code: {club.inviteCode}
            </Text>
          </View>

          <View className="gap-2">
            <View className="flex-row items-center justify-between">
              <Text className="text-sm font-bold text-white">Active Sessions</Text>
              {canHost ? (
                <Pressable
                  disabled={busy}
                  onPress={handleHostSession}
                  className="flex-row items-center gap-1 rounded-full bg-emerald-500 px-3 py-1.5"
                >
                  <Plus size={14} color="#020617" />
                  <Text className="text-xs font-bold text-slate-950">Host Session</Text>
                </Pressable>
              ) : null}
            </View>
            {club.activeSessions.length === 0 ? (
              <Text className="text-xs text-slate-500">No active sessions right now.</Text>
            ) : (
              club.activeSessions.map((room) => (
                <View
                  key={room.id}
                  className="flex-row items-center justify-between rounded-2xl border border-slate-800 bg-slate-900/80 p-3.5"
                >
                  <View className="gap-1">
                    <Text className="text-sm font-semibold text-white">{room.name}</Text>
                    <Text className="text-xs text-slate-400">
                      {room._count.courts} courts · {room._count.participants} players
                    </Text>
                  </View>
                  <Pressable
                    disabled={busy}
                    onPress={() => handleJoinSession(room.code)}
                    className="flex-row items-center gap-1 rounded-xl bg-emerald-500 px-3 py-2"
                  >
                    <Play size={12} color="#020617" />
                    <Text className="text-xs font-bold text-slate-950">Join Session</Text>
                  </Pressable>
                </View>
              ))
            )}
          </View>

          <ClubStatsPanels clubId={club.id} />
          <ClubActivityFeed clubId={club.id} />
          <ClubRecapPanel clubId={club.id} pastSessions={club.pastSessions} />

          <View className="gap-2">
            <Text className="text-sm font-bold text-white">Members ({club.members.length})</Text>
            {club.members.map((member) => (
              <View
                key={member.id}
                className="flex-row items-center justify-between rounded-2xl border border-slate-800 bg-slate-900/50 p-3"
              >
                <View className="gap-0.5">
                  <Text className="text-sm font-semibold text-white">
                    {member.user.displayName}
                  </Text>
                  <Text className="text-xs text-slate-400">
                    {member.role} · {member.wins}W-{member.losses}L
                  </Text>
                </View>
                {myRole === "OWNER" && member.role !== "OWNER" ? (
                  <Pressable
                    disabled={busy}
                    onPress={() => handleToggleAdmin(member)}
                    className="rounded-lg bg-slate-800 px-2.5 py-1.5"
                  >
                    <Text className="text-xs font-semibold text-slate-200">
                      {member.role === "ADMIN" ? "Demote" : "Make Admin"}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ))}
          </View>

          <View className="gap-2">
            <Text className="text-sm font-bold text-white">Past Sessions</Text>
            {club.pastSessions.length === 0 ? (
              <Text className="text-xs text-slate-500">No past sessions yet.</Text>
            ) : (
              club.pastSessions.map((room) => (
                <View
                  key={room.id}
                  className="rounded-2xl border border-slate-800/70 bg-slate-900/30 p-3"
                >
                  <Text className="text-sm font-medium text-slate-300">{room.name}</Text>
                  <Text className="text-xs text-slate-500">{room._count.participants} players</Text>
                </View>
              ))
            )}
          </View>
        </View>
      ) : null}
    </ScrollView>
  );
}
