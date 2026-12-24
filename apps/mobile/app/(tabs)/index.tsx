import { useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Scan } from "lucide-react-native";
import type { MatchFormat, MatchType, RoomSnapshot, RoomSummary } from "@esmash/shared";
import { HostSessionModal } from "../../src/components/HostSessionModal";
import { ClubsSection } from "../../src/components/ClubsSection";
import { CourtWireframe, PlayerAvatar } from "../../src/components/LoginArtwork";
import { apiFetch } from "../../src/lib/api";
import { useAuthStore } from "../../src/stores/authStore";

export default function HomeHubScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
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
  const [visibility, setVisibility] = useState<"PUBLIC" | "PRIVATE">("PUBLIC");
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
          visibility,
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

  const handleEnterRoom = async (room: RoomSummary) => {
    setError(null);
    setBusy(true);
    try {
      await apiFetch<RoomSnapshot>("/rooms/join", {
        method: "POST",
        body: JSON.stringify({ joinCode: room.code }),
      });
      await queryClient.invalidateQueries({ queryKey: ["rooms"] });
      router.push(`/room/${room.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not enter room");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView
      className="flex-1 bg-[#080C16]"
      contentContainerClassName="px-5 pb-8 md:px-8 md:py-8"
      keyboardShouldPersistTaps="handled"
    >
      <View
        className="mx-auto w-full max-w-md gap-6 md:max-w-6xl"
        style={{ paddingTop: Math.max(insets.top, 12) + 8 }}
      >
        <View className="gap-3 md:flex-row md:items-center md:justify-between">
          <View className="gap-2.5">
            <View className="flex-row items-center gap-3.5">
              <PlayerAvatar size={54} />
              <View>
                <Text className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#1FD18B]">
                  Player Dashboard
                </Text>
                <Text className="mt-0.5 text-[28px] font-black tracking-tight text-white md:text-3xl">
                  Hey, {user?.displayName?.split(" ")[0] ?? "Player"}
                </Text>
              </View>
            </View>

            <Text className="text-[13.5px] font-medium text-[#8E9BB0]">
              @{user?.username ?? "player"}
            </Text>

            <View className="flex-row gap-2.5">
              <View className="rounded-lg bg-[#243B1B] px-3 py-1.5">
                <Text className="text-[11.5px] font-bold tracking-wider text-[#A3E635]">
                  Doubles {user?.doublesRating ?? 1200} ELO
                </Text>
              </View>
              <View className="rounded-lg bg-[#0E2439] px-3 py-1.5">
                <Text className="text-[11.5px] font-bold tracking-wider text-[#38BDF8]">
                  Singles {user?.singlesRating ?? 1200} ELO
                </Text>
              </View>
            </View>
          </View>

          <Pressable
            onPress={() => setCreateOpen(true)}
            className="hidden md:flex flex-row items-center justify-center gap-2 rounded-xl bg-[#10B981] px-5 py-3 active:bg-[#059669]"
          >
            <Plus size={16} color="#04120D" />
            <Text className="text-sm font-bold text-[#04120D]">Host New Session</Text>
          </Pressable>
        </View>

        <View className="gap-5 lg:flex-row lg:items-start lg:gap-8">
          <View className="gap-4 lg:w-[380px]">
            <View className="relative overflow-hidden rounded-[20px] border border-[#164438] bg-[#0B221B] p-5">
              <View className="pointer-events-none absolute inset-0 opacity-75">
                <CourtWireframe />
              </View>

              <View>
                <Text className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#A3E635]">
                  Quick Entry
                </Text>
                <Text className="mt-1.5 text-[26px] font-black tracking-tight text-white">
                  Join a Room
                </Text>
                <Text className="mt-1 text-[13.5px] text-[#94A3B8]">
                  Enter a code or scan courtside.
                </Text>
              </View>

              <View className="mt-4 flex-row gap-2.5">
                <TextInput
                  value={joinCode}
                  onChangeText={setJoinCode}
                  autoCapitalize="characters"
                  maxLength={6}
                  placeholder="SMASH7"
                  placeholderTextColor="#CBD5E1"
                  className="flex-1 rounded-xl border border-[#1E293B] bg-[#080C16] px-4 py-3.5 text-[16px] font-bold tracking-[0.14em] text-white"
                />
                <Pressable
                  onPress={() => setError("QR scanner is available on native mobile builds.")}
                  className="h-[52px] w-[52px] items-center justify-center rounded-xl border border-[#1E293B] bg-[#0D1320] active:bg-slate-800"
                >
                  <Scan size={20} color="#A3E635" />
                </Pressable>
              </View>

              <Pressable
                disabled={busy}
                onPress={handleJoin}
                className="mt-3.5 items-center justify-center rounded-xl bg-[#10B981] py-3.5 active:bg-[#059669]"
              >
                <Text className="text-[15px] font-bold text-[#04120D]">Join →</Text>
              </Pressable>
            </View>

            <Pressable
              onPress={() => setCreateOpen(true)}
              className="flex-row items-center justify-center gap-2 rounded-xl border border-[#1E293B] bg-[#0F1623] py-3.5 active:bg-slate-800 md:hidden"
            >
              <Plus size={16} color="#FFFFFF" />
              <Text className="text-[14.5px] font-bold text-white">Host New Session</Text>
            </Pressable>

            {error ? <Text className="text-xs text-rose-400">{error}</Text> : null}
          </View>

          <View className="gap-3.5 lg:flex-1">
            <Text className="text-[22px] font-black tracking-tight text-white">
              Active &amp; Recent Rooms
            </Text>
            <View className="gap-3.5 md:flex-row md:flex-wrap">
              {(roomsQuery.data ?? []).map((room) => (
                <Pressable
                  key={room.id}
                  onPress={() => handleEnterRoom(room)}
                  disabled={busy}
                  className="rounded-[18px] border border-[#1E293B] bg-[#0F1623] p-5 active:bg-slate-800 md:w-[48.5%]"
                >
                  <View className="flex-row items-center justify-between">
                    <View className="rounded-md bg-[#243B1B] px-2.5 py-1">
                      <Text className="text-[10.5px] font-bold uppercase tracking-wider text-[#A3E635]">
                        {room.status}
                      </Text>
                    </View>
                    <View className="rounded-md bg-[#0E2439] px-2.5 py-1">
                      <Text className="text-[11px] font-bold tracking-wider text-[#38BDF8]">
                        {room.code}
                      </Text>
                    </View>
                  </View>

                  <View className="mt-3.5">
                    <Text className="text-[18px] font-extrabold text-white">{room.name}</Text>
                    <Text className="mt-0.5 text-[13px] text-[#8E9BB0]">
                      {room.venueName ?? "Club Hall"}
                    </Text>
                  </View>

                  <View className="my-3.5 h-[1px] bg-[#1E293B]" />

                  <View className="flex-row items-center justify-between">
                    <Text className="text-[12.5px] text-[#8E9BB0]">
                      {room._count?.courts ?? 1} Courts · {room._count?.participants ?? 1} Players
                    </Text>
                    <Text className="text-[13px] font-bold text-[#A3E635]">Enter Lobby →</Text>
                  </View>
                </Pressable>
              ))}
            </View>

            <Pressable
              onPress={() => setError("Enter your walk-in guest claim code in Join a Room.")}
            >
              <Text className="mt-2 text-center text-[13px] font-semibold text-[#38BDF8] lg:text-left">
                Have a Walk-in Guest Claim Code?
              </Text>
            </Pressable>

            <ClubsSection />
          </View>
        </View>
      </View>

      <HostSessionModal
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
        roomName={roomName}
        setRoomName={setRoomName}
        venueName={venueName}
        setVenueName={setVenueName}
        courtCount={courtCount}
        setCourtCount={setCourtCount}
        defaultFormat={defaultFormat}
        setDefaultFormat={setDefaultFormat}
        preferredType={preferredType}
        setPreferredType={setPreferredType}
        visibility={visibility}
        setVisibility={setVisibility}
        isRanked={isRanked}
        setIsRanked={setIsRanked}
        busy={busy}
        onCreate={handleCreate}
      />
    </ScrollView>
  );
}
