import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, Copy, Plus, Settings } from "lucide-react-native";
import type { MatchView, RoomSnapshot, SessionLeaderboardEntry } from "@esmash/shared";
import { RoomQueueSection } from "../../../src/components/RoomQueueSection";
import { RoomManualQueueModal } from "../../../src/components/RoomManualQueueModal";
import { RoomSettingsModal } from "../../../src/components/RoomSettingsModal";
import { RoomUpNextCard } from "../../../src/components/RoomUpNextCard";
import { RoomLobbySkeleton } from "../../../src/components/skeletons/RoomLobbySkeleton";
import { AppButton, appButtonTextClass } from "../../../src/components/ui/AppButton";
import { PressableCard } from "../../../src/components/ui/PressableCard";
import { Skeleton } from "../../../src/components/ui/Skeleton";
import { apiFetch } from "../../../src/lib/api";
import { usePendingAction } from "../../../src/lib/actionLock";
import { connectRoomSocket } from "../../../src/sockets/roomSocket";
import { useAuthStore } from "../../../src/stores/authStore";
import { useRoomStore } from "../../../src/stores/roomStore";

function teamLabel(match: MatchView, team: 1 | 2): string {
  const names = match.players
    .filter((p) => p.team === team)
    .map((p) => p.user?.displayName?.split(" ")[0] ?? "Guest");
  return names.join(" & ") || `Team ${team}`;
}

export default function RoomLobbyScreen() {
  const { id: roomId } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const { snapshot, isConnected, setSnapshot } = useRoomStore();
  const [error, setError] = useState<string | null>(null);
  const { isPending, pending, run } = usePendingAction();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [manualQueueOpen, setManualQueueOpen] = useState(false);

  const roomQuery = useQuery({
    queryKey: ["room", roomId],
    queryFn: () => apiFetch<RoomSnapshot>(`/rooms/${roomId}`),
    enabled: Boolean(roomId),
  });

  const leaderboardQuery = useQuery({
    queryKey: ["stats", "session", roomId],
    queryFn: () =>
      apiFetch<SessionLeaderboardEntry[]>(`/stats/leaderboards/session/${roomId}?limit=3`),
    enabled: Boolean(roomId),
  });

  useEffect(() => {
    if (roomQuery.data) setSnapshot(roomQuery.data);
  }, [roomQuery.data, setSnapshot]);

  useEffect(() => {
    if (!roomId) return;
    return connectRoomSocket(roomId);
  }, [roomId]);

  const myParticipant = snapshot?.participants.find((p) => p.userId === user?.id);
  const isQm = myParticipant?.role === "HOST_QM" || myParticipant?.role === "CO_QM";
  const upNextMatches = (snapshot?.matches ?? []).filter((m) => m.status === "UP_NEXT");
  const firstUpNext = upNextMatches[0] ?? null;
  const idleCourt = (snapshot?.courts ?? []).find((c) => !c.currentMatch);
  const liveCount = (snapshot?.courts ?? []).filter((c) => Boolean(c.currentMatch)).length;

  const runAction = async (key: string, fn: () => Promise<unknown>) => {
    setError(null);
    await run(key, async () => {
      try {
        await fn();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Action failed");
      }
    });
  };

  const enterLeaderboard = () => {
    router.push(`/(tabs)/leaderboards?roomId=${roomId}`);
    return new Promise<void>((resolve) => setTimeout(resolve, 250));
  };

  if (roomQuery.isPending) {
    return (
      <ScrollView
        className="flex-1 bg-court-bg"
        contentContainerClassName="px-4 py-6 md:px-8 md:py-8"
      >
        <RoomLobbySkeleton />
      </ScrollView>
    );
  }

  const anyPending = pending.size > 0;

  return (
    <ScrollView
      className="flex-1 bg-[#080C16]"
      contentContainerClassName="px-4 py-6 md:px-8 md:py-8"
    >
      <View className="mx-auto w-full max-w-md gap-6 md:max-w-6xl">
        {/* Room Header */}
        <View className="gap-3">
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-2">
              {snapshot && snapshot.status !== "ENDED" ? (
                !myParticipant || myParticipant.queueStatus === "LEFT" ? (
                  <AppButton
                    size="sm"
                    loading={isPending("join-queue")}
                    loadingText="Joining..."
                    disabled={anyPending && !isPending("join-queue")}
                    onPress={() =>
                      void runAction("join-queue", async () => {
                        const updated = await apiFetch<RoomSnapshot>("/rooms/join", {
                          method: "POST",
                          body: JSON.stringify({ joinCode: snapshot.code }),
                        });
                        setSnapshot(updated);
                      })
                    }
                  >
                    {myParticipant?.queueStatus === "LEFT" ? "Rejoin Queue" : "Join Queue"}
                  </AppButton>
                ) : (
                  <AppButton
                    size="sm"
                    variant="destructive"
                    loading={isPending("leave-queue")}
                    loadingText="Leaving..."
                    disabled={anyPending && !isPending("leave-queue")}
                    onPress={() =>
                      void runAction("leave-queue", async () => {
                        const updated = await apiFetch<RoomSnapshot>(`/rooms/${roomId}/leave`, {
                          method: "POST",
                        });
                        setSnapshot(updated);
                      })
                    }
                  >
                    Leave Queue
                  </AppButton>
                )
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Back"
                onPress={() => router.back()}
                className="min-h-[44px] min-w-[44px] items-center justify-center rounded-xl active:bg-[#0F1623]"
              >
                <ChevronLeft size={20} color="#F8FAFC" />
              </Pressable>
              <Text className="text-[11px] font-bold uppercase tracking-widest text-[#A3E635]">
                Room Lobby
              </Text>
            </View>
            <View className="flex-row items-center gap-2">
              <View className="flex-row items-center gap-1.5 rounded-md bg-[#243B1B] px-2.5 py-1">
                <View
                  className={`h-1.5 w-1.5 rounded-full ${isConnected ? "bg-[#10B981]" : "bg-[#F87171]"}`}
                />
                <Text className="text-[10px] font-bold uppercase text-[#A3E635]">
                  {isConnected ? "LIVE" : "OFFLINE"}
                </Text>
              </View>
              {myParticipant ? (
                <View className="rounded-md bg-[#0E2439] px-2.5 py-1">
                  <Text className="text-[10px] font-bold uppercase text-[#38BDF8]">
                    {myParticipant.role.replace("_", " ")}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>

          <View className="gap-3 md:flex-row md:items-center md:justify-between">
            <Text className="text-2xl font-black tracking-tight text-white md:text-3xl">
              {snapshot?.name ?? "Room"}
            </Text>

            <View className="flex-row items-center justify-between gap-4">
              <View className="flex-row items-center gap-2.5">
                <View className="rounded-lg bg-[#0E2439] px-3 py-1.5">
                  <Text className="text-xs font-bold tracking-widest text-[#38BDF8]">
                    {snapshot?.code ?? "---"}
                  </Text>
                </View>
                <Copy size={14} color="#38BDF8" />
              </View>
              {isQm ? (
                <View className="flex-row items-center gap-2">
                  <AppButton
                    size="sm"
                    variant="secondary"
                    disabled={anyPending}
                    onPress={() => setSettingsOpen(true)}
                  >
                    <View className="flex-row items-center gap-1">
                      <Settings size={13} color="#94A3B8" />
                      <Text className={`text-xs font-bold ${appButtonTextClass.secondary}`}>
                        Settings
                      </Text>
                    </View>
                  </AppButton>
                  <AppButton
                    size="sm"
                    variant="secondary"
                    loading={isPending("toggle-type")}
                    loadingText="Updating..."
                    disabled={anyPending && !isPending("toggle-type")}
                    onPress={() =>
                      void runAction("toggle-type", () =>
                        apiFetch(`/rooms/${roomId}`, {
                          method: "PATCH",
                          body: JSON.stringify({
                            preferredType:
                              snapshot?.preferredType === "DOUBLES" ? "SINGLES" : "DOUBLES",
                          }),
                        }),
                      )
                    }
                  >
                    {snapshot?.preferredType === "DOUBLES" ? "2v2 Doubles" : "1v1 Singles"}
                  </AppButton>
                  <AppButton
                    size="sm"
                    variant="secondary"
                    loading={isPending("add-court")}
                    loadingText="Adding..."
                    disabled={anyPending && !isPending("add-court")}
                    onPress={() =>
                      void runAction("add-court", () =>
                        apiFetch(`/rooms/${roomId}/courts`, {
                          method: "POST",
                          body: JSON.stringify({}),
                        }),
                      )
                    }
                  >
                    <View className="flex-row items-center gap-1">
                      <Plus size={13} color="#F8FAFC" />
                      <Text className={`text-xs font-bold ${appButtonTextClass.secondary}`}>
                        Add Court
                      </Text>
                    </View>
                  </AppButton>
                  <AppButton
                    size="sm"
                    variant="destructive"
                    loading={isPending("end")}
                    loadingText="Ending..."
                    disabled={anyPending && !isPending("end")}
                    onPress={() =>
                      void runAction("end", () =>
                        apiFetch(`/rooms/${roomId}/end`, { method: "POST" }),
                      )
                    }
                  >
                    End
                  </AppButton>
                </View>
              ) : null}
            </View>
          </View>
        </View>

        {error ? (
          <View className="rounded-xl border border-[#6B2133] bg-[#2A1219] px-4 py-2.5">
            <Text className="text-xs text-[#F87171]">{error}</Text>
          </View>
        ) : null}

        {/* Desktop 2-Column Dashboard */}
        <View className="gap-6 lg:flex-row lg:items-start lg:gap-8">
          {/* Left Main Column: Courts + Up Next + Top 3 */}
          <View className="gap-6 lg:flex-[1.35]">
            <View className="gap-2.5">
              <View className="flex-row items-center justify-between">
                <Text className="text-lg font-extrabold text-white">Courts</Text>
                <Text className="text-[11px] font-bold uppercase tracking-wider text-[#10B981]">
                  {liveCount} Live · {snapshot?.courts.length ?? 0} Courts
                </Text>
              </View>

              <View className="flex-row flex-wrap gap-3">
                {(snapshot?.courts ?? []).map((court) => {
                  const active = court.currentMatch;
                  const activeSet = active?.setsJson?.[active.setsJson.length - 1];
                  return (
                    <View
                      key={court.id}
                      className={`w-[48%] xl:w-[31.8%] rounded-2xl border p-3.5 justify-between gap-3 ${
                        active
                          ? "border-[#164438] bg-[#0D201B]"
                          : "border-dashed border-[#1E293B] bg-[#0B101C]"
                      }`}
                    >
                      <View className="flex-row items-center justify-between">
                        <Text className="text-sm font-bold text-white">{court.label}</Text>
                        <View
                          className={`rounded px-2 py-0.5 ${
                            active ? "bg-[#243B1B]" : "bg-[#1E293B]"
                          }`}
                        >
                          <Text
                            className={`text-[10px] font-bold uppercase ${
                              active ? "text-[#A3E635]" : "text-[#8E9BB0]"
                            }`}
                          >
                            {active ? "LIVE" : "IDLE"}
                          </Text>
                        </View>
                      </View>

                      {active ? (
                        <View className="gap-2">
                          <Text className="text-[10px] font-bold uppercase tracking-wider text-[#8E9BB0]">
                            {active.matchType} 2V2
                          </Text>
                          <View className="flex-row items-center justify-between">
                            <Text
                              className="flex-1 text-xs font-semibold text-white"
                              numberOfLines={1}
                            >
                              {teamLabel(active, 1)}
                            </Text>
                            <Text className="text-base font-black text-[#A3E635]">
                              {activeSet?.team1Score ?? 0}
                            </Text>
                          </View>
                          <View className="flex-row items-center justify-between">
                            <Text
                              className="flex-1 text-xs font-semibold text-white"
                              numberOfLines={1}
                            >
                              {teamLabel(active, 2)}
                            </Text>
                            <Text className="text-base font-black text-white">
                              {activeSet?.team2Score ?? 0}
                            </Text>
                          </View>
                          <AppButton
                            size="sm"
                            variant="outline"
                            onPress={() => void router.push(`/match/${active.id}`)}
                          >
                            Score / Watch
                          </AppButton>
                        </View>
                      ) : (
                        <View className="gap-3">
                          <Text className="py-2 text-center text-xs text-[#64748B]">
                            Ready for a match
                          </Text>
                          {isQm && firstUpNext ? (
                            <AppButton
                              size="sm"
                              variant="secondary"
                              loading={isPending(`launch:${court.id}`)}
                              loadingText="Launching..."
                              disabled={anyPending && !isPending(`launch:${court.id}`)}
                              onPress={() =>
                                void runAction(`launch:${court.id}`, () =>
                                  apiFetch(`/rooms/${roomId}/courts/${court.id}/launch`, {
                                    method: "POST",
                                    body: JSON.stringify({ matchId: firstUpNext.id }),
                                  }),
                                )
                              }
                            >
                              Launch Up-Next →
                            </AppButton>
                          ) : null}
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            </View>

            <RoomUpNextCard
              roomId={roomId ?? ""}
              firstUpNext={firstUpNext}
              idleCourt={idleCourt}
              isQm={isQm}
              isPending={isPending}
              runAction={runAction}
              onManualQueue={() => setManualQueueOpen(true)}
            />

            {leaderboardQuery.isPending ? (
              <View className="flex-row items-center justify-between rounded-2xl border border-[#1E293B] bg-[#0F1623] px-4 py-3">
                <Skeleton className="h-3 w-28" />
                <View className="flex-row items-center gap-3">
                  <Skeleton className="h-4 w-16" />
                  <Skeleton className="h-4 w-16" />
                  <Skeleton className="h-4 w-16" />
                </View>
              </View>
            ) : (leaderboardQuery.data?.length ?? 0) > 0 ? (
              <PressableCard
                loadingText="Entering..."
                onPress={enterLeaderboard}
                className="flex-row items-center justify-between rounded-2xl border border-[#1E293B] bg-[#0F1623] px-4 py-3"
              >
                <Text className="text-[11px] font-bold uppercase tracking-widest text-[#A3E635]">
                  Session Top 3
                </Text>
                <View className="flex-row items-center gap-3">
                  {leaderboardQuery.data!.map((entry) => (
                    <View key={entry.participantId} className="flex-row items-center gap-1.5">
                      <View className="h-4 w-4 items-center justify-center rounded-full border border-[#334155]">
                        <Text className="text-[9px] font-bold text-white">{entry.rank}</Text>
                      </View>
                      <Text className="text-xs font-semibold text-white">
                        {entry.displayName.split(" ")[0] ?? "Guest"}
                      </Text>
                    </View>
                  ))}
                  <Text className="text-xs font-bold text-[#8E9BB0]">→</Text>
                </View>
              </PressableCard>
            ) : null}
          </View>

          {/* Right Column: Waiting Queue */}
          <View className="lg:flex-1">
            <RoomQueueSection
              roomId={roomId ?? ""}
              participants={snapshot?.participants ?? []}
              currentUserId={user?.id}
              isQm={isQm}
              isPending={isPending}
              runAction={runAction}
            />
          </View>
        </View>
      </View>

      <RoomSettingsModal
        visible={settingsOpen}
        busy={isPending("settings-save")}
        room={snapshot}
        onClose={() => setSettingsOpen(false)}
        onSave={async (patch) => {
          await runAction("settings-save", async () => {
            await apiFetch(`/rooms/${roomId}`, {
              method: "PATCH",
              body: JSON.stringify(patch),
            });
            setSettingsOpen(false);
          });
        }}
      />
      <RoomManualQueueModal
        visible={manualQueueOpen}
        busy={isPending("manual-queue")}
        room={snapshot}
        onClose={() => setManualQueueOpen(false)}
        onSubmit={async (payload) => {
          await runAction("manual-queue", async () => {
            await apiFetch(`/rooms/${roomId}/queue/manual`, {
              method: "POST",
              body: JSON.stringify(payload),
            });
            setManualQueueOpen(false);
          });
        }}
      />
    </ScrollView>
  );
}
