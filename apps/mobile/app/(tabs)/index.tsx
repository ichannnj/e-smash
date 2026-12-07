import { useState } from "react";
import { Modal, Pressable, ScrollView, Switch, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, QrCode, X } from "lucide-react-native";
import type { MatchFormat, MatchType, RoomSnapshot, RoomSummary } from "@esmash/shared";
import { apiFetch } from "../../src/lib/api";
import { useAuthStore } from "../../src/stores/authStore";

const FORMATS: Array<{ key: MatchFormat; label: string }> = [
  { key: "SINGLE_SET_21", label: "21-pt Single Set" },
  { key: "SINGLE_SET_30", label: "30-pt" },
  { key: "BWF_BEST_OF_3", label: "Best of 3" },
];

export default function HomeHubScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);

  const [joinCode, setJoinCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [roomName, setRoomName] = useState("Tuesday Smash Night");
  const [venueName, setVenueName] = useState("Eastside Badminton Hall");
  const [courtCount, setCourtCount] = useState(3);
  const [defaultFormat, setDefaultFormat] = useState<MatchFormat>("SINGLE_SET_21");
  const [preferredType, setPreferredType] = useState<MatchType>("DOUBLES");
  const [isRanked, setIsRanked] = useState(true);
  const [busy, setBusy] = useState(false);

  const roomsQuery = useQuery({
    queryKey: ["rooms"],
    queryFn: () => apiFetch<RoomSummary[]>("/rooms"),
    enabled: Boolean(user),
  });

  const handleJoin = async () => {
    const code = joinCode.trim().toUpperCase();
    if (!code) return;
    setError(null);
    setBusy(true);
    try {
      const snapshot = await apiFetch<RoomSnapshot>("/rooms/join", {
        method: "POST",
        body: JSON.stringify({ joinCode: code }),
      });
      await queryClient.invalidateQueries({ queryKey: ["rooms"] });
      router.push(`/room/${snapshot.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join room");
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async () => {
    if (!roomName.trim()) return;
    setError(null);
    setBusy(true);
    try {
      const snapshot = await apiFetch<RoomSnapshot>("/rooms", {
        method: "POST",
        body: JSON.stringify({
          name: roomName.trim(),
          venueName: venueName.trim() || undefined,
          courtCount,
          defaultFormat,
          preferredType,
          isRanked,
        }),
      });
      setCreateOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["rooms"] });
      router.push(`/room/${snapshot.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create room");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView className="flex-1 bg-slate-950" contentContainerClassName="px-4 py-6">
      <View className="mx-auto w-full max-w-md gap-5">
        <View className="gap-2">
          <Text className="text-[11px] font-bold uppercase tracking-widest text-emerald-400">
            Player Dashboard
          </Text>
          <Text className="text-2xl font-black text-slate-50">
            Hey, {user?.displayName?.split(" ")[0] ?? "Player"}
          </Text>
          <Text className="text-xs text-slate-400">@{user?.username ?? "player"}</Text>
          <View className="mt-1 flex-row gap-2">
            <View className="rounded-lg border border-lime-400/25 bg-lime-400/10 px-2.5 py-1">
              <Text className="text-xs font-bold text-lime-400">
                Doubles {user?.doublesRating ?? 1200} ELO
              </Text>
            </View>
            <View className="rounded-lg border border-sky-400/25 bg-sky-400/10 px-2.5 py-1">
              <Text className="text-xs font-bold text-sky-400">
                Singles {user?.singlesRating ?? 1200} ELO
              </Text>
            </View>
          </View>
        </View>

        <View className="rounded-2xl border border-emerald-500/25 bg-emerald-950/20 p-4 gap-3">
          <View>
            <Text className="text-[11px] font-bold uppercase tracking-widest text-lime-400">
              Quick Entry
            </Text>
            <Text className="mt-0.5 text-xl font-extrabold text-slate-50">Join a Room</Text>
            <Text className="text-xs text-slate-400">Enter a code or scan courtside.</Text>
          </View>
          <View className="flex-row gap-2">
            <TextInput
              value={joinCode}
              onChangeText={setJoinCode}
              autoCapitalize="characters"
              maxLength={6}
              placeholder="SMASH7"
              placeholderTextColor="#64748b"
              className="flex-1 rounded-xl border border-slate-800 bg-slate-950 px-4 py-3 text-sm font-bold tracking-widest text-slate-100"
            />
            <View className="items-center justify-center rounded-xl border border-slate-800 bg-slate-950 px-3.5">
              <QrCode size={18} color="#a3e635" />
            </View>
          </View>
          <Pressable
            disabled={busy}
            onPress={handleJoin}
            className="items-center rounded-xl bg-emerald-500 py-3.5 active:bg-emerald-600"
          >
            <Text className="text-sm font-bold text-slate-950">Join →</Text>
          </Pressable>
        </View>

        <Pressable
          onPress={() => setCreateOpen(true)}
          className="flex-row items-center justify-center gap-2 rounded-xl border border-slate-800 bg-slate-900 py-3.5 active:bg-slate-800"
        >
          <Plus size={16} color="#f8fafc" />
          <Text className="text-sm font-bold text-slate-100">Host New Session</Text>
        </Pressable>

        {error ? <Text className="text-xs text-rose-400">{error}</Text> : null}

        <View className="gap-3">
          <Text className="text-lg font-extrabold text-slate-50">Active & Recent Rooms</Text>
          {(roomsQuery.data ?? []).map((room) => (
            <Pressable
              key={room.id}
              onPress={() => router.push(`/room/${room.id}`)}
              className="rounded-2xl border border-slate-800 bg-slate-900 p-4 gap-2.5 active:bg-slate-800"
            >
              <View className="flex-row items-center justify-between">
                <View className="rounded-md bg-lime-400/15 px-2 py-0.5">
                  <Text className="text-[10px] font-bold uppercase text-lime-400">
                    {room.status}
                  </Text>
                </View>
                <View className="rounded-md bg-sky-400/10 px-2 py-0.5">
                  <Text className="text-[11px] font-bold tracking-wider text-sky-400">
                    {room.code}
                  </Text>
                </View>
              </View>
              <View>
                <Text className="text-base font-bold text-slate-100">{room.name}</Text>
                <Text className="text-xs text-slate-400">{room.venueName ?? "Club Hall"}</Text>
              </View>
              <View className="flex-row items-center justify-between pt-1">
                <Text className="text-xs text-slate-400">
                  {room._count?.courts ?? 1} Courts · {room._count?.participants ?? 1} Players
                </Text>
                <Text className="text-xs font-bold text-lime-400">Enter Lobby →</Text>
              </View>
            </Pressable>
          ))}
        </View>
      </View>

      <Modal visible={createOpen} transparent animationType="slide">
        <View className="flex-1 justify-end bg-black/75">
          <View className="mx-auto w-full max-w-md rounded-t-3xl border-t border-slate-800 bg-slate-900 p-5 gap-4">
            <View className="flex-row items-center justify-between">
              <View>
                <Text className="text-[11px] font-bold uppercase tracking-widest text-lime-400">
                  Room Setup
                </Text>
                <Text className="text-xl font-extrabold text-slate-50">Host New Session</Text>
              </View>
              <Pressable onPress={() => setCreateOpen(false)} className="p-1">
                <X size={20} color="#94a3b8" />
              </Pressable>
            </View>

            <View className="gap-3">
              <TextInput
                value={roomName}
                onChangeText={setRoomName}
                placeholder="Room Name"
                placeholderTextColor="#64748b"
                className="rounded-xl border border-slate-800 bg-slate-950 px-4 py-3 text-sm text-slate-100"
              />
              <TextInput
                value={venueName}
                onChangeText={setVenueName}
                placeholder="Venue"
                placeholderTextColor="#64748b"
                className="rounded-xl border border-slate-800 bg-slate-950 px-4 py-3 text-sm text-slate-100"
              />
            </View>

            <View className="gap-1.5">
              <Text className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Court Count
              </Text>
              <View className="flex-row gap-2">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <Pressable
                    key={n}
                    onPress={() => setCourtCount(n)}
                    className={`flex-1 items-center rounded-xl border py-2.5 ${
                      courtCount === n
                        ? "border-emerald-500 bg-emerald-500/15"
                        : "border-slate-800 bg-slate-950"
                    }`}
                  >
                    <Text
                      className={`text-xs font-bold ${
                        courtCount === n ? "text-lime-400" : "text-slate-300"
                      }`}
                    >
                      {n}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View className="gap-1.5">
              <Text className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Scoring Format
              </Text>
              <View className="flex-row gap-2">
                {FORMATS.map((f) => (
                  <Pressable
                    key={f.key}
                    onPress={() => setDefaultFormat(f.key)}
                    className={`flex-1 items-center rounded-xl border py-2.5 ${
                      defaultFormat === f.key
                        ? "border-emerald-500 bg-emerald-500/15"
                        : "border-slate-800 bg-slate-950"
                    }`}
                  >
                    <Text
                      className={`text-[11px] font-bold ${
                        defaultFormat === f.key ? "text-lime-400" : "text-slate-300"
                      }`}
                    >
                      {f.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View className="flex-row gap-2">
              {(["DOUBLES", "SINGLES"] as MatchType[]).map((mode) => (
                <Pressable
                  key={mode}
                  onPress={() => setPreferredType(mode)}
                  className={`flex-1 items-center rounded-xl border py-2.5 ${
                    preferredType === mode
                      ? "border-emerald-500 bg-emerald-500/15"
                      : "border-slate-800 bg-slate-950"
                  }`}
                >
                  <Text
                    className={`text-xs font-bold ${
                      preferredType === mode ? "text-lime-400" : "text-slate-300"
                    }`}
                  >
                    {mode === "DOUBLES" ? "Doubles" : "Singles"}
                  </Text>
                </Pressable>
              ))}
            </View>

            <View className="flex-row items-center justify-between">
              <View>
                <Text className="text-sm font-bold text-slate-100">Ranked</Text>
                <Text className="text-xs text-slate-400">Match results update player ELO.</Text>
              </View>
              <Switch
                value={isRanked}
                onValueChange={setIsRanked}
                trackColor={{ false: "#1e293b", true: "#10b981" }}
              />
            </View>

            <Pressable
              disabled={busy}
              onPress={handleCreate}
              className="items-center rounded-xl bg-emerald-500 py-3.5"
            >
              <Text className="text-sm font-bold text-slate-950">
                {busy ? "Creating..." : "Create Session →"}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}
