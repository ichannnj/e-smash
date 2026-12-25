import { useEffect, useRef, useState } from "react";
import { RefreshControl, ScrollView, Text, TextInput, View } from "react-native";
import { useGlobalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useIsFetching, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react-native";
import type { MatchFormat, MatchType, RoomSnapshot, RoomSummary } from "@esmash/shared";
import { HostSessionModal } from "../../src/components/HostSessionModal";
import { ClubsSection } from "../../src/components/ClubsSection";
import { CourtWireframe, PlayerAvatar } from "../../src/components/LoginArtwork";
import { HomeHubSkeleton } from "../../src/components/skeletons/HomeHubSkeleton";
import { AppButton, appButtonTextClass } from "../../src/components/ui/AppButton";
import { EmptyState } from "../../src/components/ui/EmptyState";
import { ErrorState, errorMessage } from "../../src/components/ui/ErrorState";
import { PressableCard } from "../../src/components/ui/PressableCard";
import { SkeletonHandoff } from "../../src/components/ui/SkeletonHandoff";
import { apiFetch } from "../../src/lib/api";
import { usePendingAction } from "../../src/lib/actionLock";
import { useThemeColors } from "../../src/lib/theme";
import { useAuthStore } from "../../src/stores/authStore";
import { usePendingDeepEntryStore } from "../../src/stores/pendingDeepEntryStore";

export default function HomeHubScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const params = useGlobalSearchParams<{ join?: string | string[]; club?: string | string[] }>();
  const pendingDeepEntry = usePendingDeepEntryStore((s) => s.pending);
  const captureFromParams = usePendingDeepEntryStore((s) => s.captureFromParams);
  const consumeDeepEntry = usePendingDeepEntryStore((s) => s.consume);

  const joinCodeInputRef = useRef<TextInput>(null);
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
  const { isPending, run } = usePendingAction();

  const roomsQuery = useQuery({
    queryKey: ["rooms"],
    queryFn: () => apiFetch<RoomSummary[]>("/rooms"),
    enabled: Boolean(user),
  });
  const clubsFetching = useIsFetching({ queryKey: ["clubs"] });
  const isRefreshing = roomsQuery.isRefetching || clubsFetching > 0;

  const handleRefresh = async () => {
    await Promise.all([
      roomsQuery.refetch(),
      queryClient.invalidateQueries({ queryKey: ["clubs"] }),
    ]);
  };

  const refreshControl = (
    <RefreshControl
      refreshing={isRefreshing}
      onRefresh={() => void handleRefresh()}
      tintColor={colors.accent}
      colors={[colors.accent]}
    />
  );

  const handleJoin = async () => {
    const code = joinCode.trim().toUpperCase();
    if (!code) return;
    setError(null);
    await run("join", async () => {
      try {
        const snapshot = await apiFetch<RoomSnapshot>("/rooms/join", {
          method: "POST",
          body: JSON.stringify({ joinCode: code }),
        });
        await queryClient.invalidateQueries({ queryKey: ["rooms"] });
        router.push(`/room/${snapshot.id}`);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not join room");
      }
    });
  };

  useEffect(() => {
    captureFromParams(params);
  }, [captureFromParams, params]);

  useEffect(() => {
    if (!user || !pendingDeepEntry) return;
    const entry = consumeDeepEntry();
    if (!entry) return;
    if (entry.kind === "join") {
      setJoinCode(entry.code);
      void run("join", async () => {
        try {
          const snapshot = await apiFetch<RoomSnapshot>("/rooms/join", {
            method: "POST",
            body: JSON.stringify({ joinCode: entry.code }),
          });
          await queryClient.invalidateQueries({ queryKey: ["rooms"] });
          router.push(`/room/${snapshot.id}`);
        } catch (err) {
          setError(err instanceof Error ? err.message : "Could not join room");
        }
      });
      return;
    }
    void run("join-club", async () => {
      try {
        const club = await apiFetch<{ id: string }>("/clubs/join", {
          method: "POST",
          body: JSON.stringify({ inviteCode: entry.code }),
        });
        await queryClient.invalidateQueries({ queryKey: ["clubs"] });
        router.push(`/club/${club.id}` as never);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not join club");
      }
    });
  }, [consumeDeepEntry, pendingDeepEntry, queryClient, router, run, user]);

  const handleCreate = async () => {
    if (!roomName.trim()) return;
    setError(null);
    await run("create", async () => {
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
      }
    });
  };

  const handleEnterRoom = async (room: RoomSummary) => {
    setError(null);
    try {
      await apiFetch<RoomSnapshot>("/rooms/join", {
        method: "POST",
        body: JSON.stringify({ joinCode: room.code }),
      });
      await queryClient.invalidateQueries({ queryKey: ["rooms"] });
      router.push(`/room/${room.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not enter room");
    }
  };

  return (
    <ScrollView
      className="flex-1 bg-court-bg"
      contentContainerClassName="px-5 pb-8 md:px-8 md:py-8"
      keyboardShouldPersistTaps="handled"
      refreshControl={refreshControl}
    >
      <View
        className="mx-auto w-full max-w-md gap-6 md:max-w-6xl"
        style={{ paddingTop: Math.max(insets.top, 12) + 8 }}
      >
        <SkeletonHandoff
          loading={Boolean(user && roomsQuery.isPending)}
          skeleton={<HomeHubSkeleton />}
          className="gap-6 md:gap-8"
        >
          <View className="gap-3 md:flex-row md:items-center md:justify-between">
            <View className="gap-2.5">
              <View className="flex-row items-center gap-3.5">
                <PlayerAvatar size={54} />
                <View>
                  <Text className="text-[11px] font-semibold uppercase tracking-[0.2em] text-court-primary">
                    Player Dashboard
                  </Text>
                  <Text
                    accessibilityRole="header"
                    className="mt-0.5 text-[28px] font-black tracking-tight text-court-ink md:text-3xl"
                  >
                    Hey, {user?.displayName?.split(" ")[0] ?? "Player"}
                  </Text>
                </View>
              </View>

              <Text className="text-[13.5px] font-medium text-court-muted">
                @{user?.username ?? "player"}
              </Text>

              <View className="flex-row gap-2.5">
                <View className="rounded-lg bg-court-surface-accent px-3 py-1.5">
                  <Text className="text-[11.5px] font-bold tracking-wider text-court-accent">
                    Doubles {user?.doublesRating ?? 1200} ELO
                  </Text>
                </View>
                <View className="rounded-lg bg-court-surface-info px-3 py-1.5">
                  <Text className="text-[11.5px] font-bold tracking-wider text-court-info">
                    Singles {user?.singlesRating ?? 1200} ELO
                  </Text>
                </View>
              </View>
            </View>

            <AppButton
              variant="primary"
              className="hidden md:flex"
              onPress={() => setCreateOpen(true)}
            >
              <View className="flex-row items-center gap-2">
                <Plus size={16} color={colors.onCta} />
                <Text className={`text-sm font-bold ${appButtonTextClass.primary}`}>
                  Host New Room
                </Text>
              </View>
            </AppButton>
          </View>

          <View className="gap-5 lg:flex-row lg:items-start lg:gap-8">
            <View className="gap-4 lg:w-[380px]">
              <View className="relative overflow-hidden rounded-[20px] border border-court-border-green bg-court-surface-green p-5">
                <View className="pointer-events-none absolute inset-0 opacity-75">
                  <CourtWireframe stroke={colors.borderGreen} accentStroke={colors.border} />
                </View>

                <View>
                  <Text className="text-[11px] font-semibold uppercase tracking-[0.2em] text-court-accent">
                    Quick Entry
                  </Text>
                  <Text className="mt-1.5 text-[26px] font-black tracking-tight text-court-ink">
                    Join a Room
                  </Text>
                  <Text className="mt-1 text-[13.5px] text-court-muted">
                    Enter a code or scan courtside.
                  </Text>
                </View>

                <View className="mt-4 flex-row gap-2.5">
                  <TextInput
                    ref={joinCodeInputRef}
                    value={joinCode}
                    onChangeText={setJoinCode}
                    autoCapitalize="characters"
                    maxLength={6}
                    placeholder="SMASH7"
                    placeholderTextColor={colors.muted}
                    className="flex-1 rounded-xl border border-court-border bg-court-bg px-4 py-3.5 text-[16px] font-bold tracking-[0.14em] text-court-ink"
                  />
                </View>

                <AppButton
                  className="mt-3.5"
                  loading={isPending("join")}
                  loadingText="Joining..."
                  onPress={() => void handleJoin()}
                >
                  Join →
                </AppButton>
              </View>

              <AppButton
                className="md:hidden"
                variant="outline"
                onPress={() => setCreateOpen(true)}
              >
                <View className="flex-row items-center gap-2">
                  <Plus size={16} color={colors.ink} />
                  <Text className={`text-sm font-bold ${appButtonTextClass.outline}`}>
                    Host New Room
                  </Text>
                </View>
              </AppButton>

              {error ? (
                <Text
                  accessibilityRole="alert"
                  accessibilityLiveRegion="polite"
                  className="text-xs text-court-danger"
                >
                  {error}
                </Text>
              ) : null}
            </View>

            <View className="gap-8 lg:flex-1">
              <View className="gap-3.5">
                <Text
                  accessibilityRole="header"
                  className="text-[22px] font-black tracking-tight text-court-ink"
                >
                  Active &amp; Recent Rooms
                </Text>
                {roomsQuery.isError ? (
                  <ErrorState
                    title="Couldn't load rooms"
                    message={errorMessage(roomsQuery.error, "Unable to load active rooms.")}
                    retrying={roomsQuery.isFetching}
                    onRetry={() => void roomsQuery.refetch()}
                  />
                ) : (roomsQuery.data ?? []).length === 0 ? (
                  <EmptyState message="No active or recent rooms yet. Host a new room or join one with a code.">
                    <View className="flex-row flex-wrap justify-center gap-2.5">
                      <AppButton size="sm" onPress={() => setCreateOpen(true)}>
                        Host New Room
                      </AppButton>
                      <AppButton
                        size="sm"
                        variant="secondary"
                        onPress={() => joinCodeInputRef.current?.focus()}
                      >
                        Join a Room
                      </AppButton>
                    </View>
                  </EmptyState>
                ) : (
                  <View className="gap-3.5 md:flex-row md:flex-wrap">
                    {(roomsQuery.data ?? []).map((room) => (
                      <PressableCard
                        key={room.id}
                        accessibilityLabel={`Enter room ${room.name}`}
                        containerClassName="md:w-[48.5%]"
                        loadingText="Entering..."
                        onPress={() => handleEnterRoom(room)}
                        className="rounded-[18px] border border-court-border bg-court-surface p-5"
                      >
                        <View className="flex-row items-center justify-between">
                          <View className="rounded-md bg-court-surface-accent px-2.5 py-1">
                            <Text className="text-[10.5px] font-bold uppercase tracking-wider text-court-accent">
                              {room.status}
                            </Text>
                          </View>
                          <View className="rounded-md bg-court-surface-info px-2.5 py-1">
                            <Text className="text-[11px] font-bold tracking-wider text-court-info">
                              {room.code}
                            </Text>
                          </View>
                        </View>

                        <View className="mt-3.5">
                          <Text className="text-[18px] font-extrabold text-court-ink">
                            {room.name}
                          </Text>
                          <Text className="mt-0.5 text-[13px] text-court-muted">
                            {room.venueName ?? "Club Hall"}
                          </Text>
                        </View>

                        <View className="my-3.5 h-[1px] bg-court-border" />

                        <View className="flex-row items-center justify-between">
                          <Text className="text-[12.5px] text-court-muted">
                            {room._count?.courts ?? 1} Courts · {room._count?.participants ?? 1}{" "}
                            Players
                          </Text>
                          <Text className="text-[13px] font-bold text-court-accent">
                            Enter Lobby →
                          </Text>
                        </View>
                      </PressableCard>
                    ))}
                  </View>
                )}

                <AppButton
                  className="lg:self-start"
                  size="sm"
                  variant="ghost"
                  onPress={() => setError("Enter your walk-in guest claim code in Join a Room.")}
                >
                  <Text className="text-[13px] font-semibold text-court-info">
                    Have a Walk-in Guest Claim Code?
                  </Text>
                </AppButton>
              </View>

              <ClubsSection />
            </View>
          </View>
        </SkeletonHandoff>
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
        busy={isPending("create")}
        onCreate={() => void handleCreate()}
      />
    </ScrollView>
  );
}
