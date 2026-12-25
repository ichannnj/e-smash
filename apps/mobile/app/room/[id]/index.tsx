import { useEffect, useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import type { RoomSnapshot, SessionLeaderboardEntry } from "@esmash/shared";
import { RoomQueueSection } from "../../../src/components/RoomQueueSection";
import { RoomManualQueueModal } from "../../../src/components/RoomManualQueueModal";
import { RoomSettingsModal } from "../../../src/components/RoomSettingsModal";
import { RoomUpNextCard } from "../../../src/components/RoomUpNextCard";
import { RoomConnectionBanner } from "../../../src/components/room/RoomConnectionBanner";
import { RoomAlertControls } from "../../../src/components/room/RoomAlertControls";
import { RoomCourtsGrid } from "../../../src/components/room/RoomCourtsGrid";
import { RoomHeader } from "../../../src/components/room/RoomHeader";
import { RoomOverrideModal } from "../../../src/components/room/RoomOverrideModal";
import { RoomSessionTop3 } from "../../../src/components/room/RoomSessionTop3";
import { RoomLobbySkeleton } from "../../../src/components/skeletons/RoomLobbySkeleton";
import { apiFetch } from "../../../src/lib/api";
import { usePendingAction } from "../../../src/lib/actionLock";
import { useThemeColors } from "../../../src/lib/theme";
import { resyncRoomSocket } from "../../../src/sockets/roomSocket";
import { useAuthStore } from "../../../src/stores/authStore";
import { useRoomStore } from "../../../src/stores/roomStore";

export default function RoomLobbyScreen() {
  const { id: roomId } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const user = useAuthStore((s) => s.user);
  const {
    snapshot,
    connectionStatus,
    reconnectAttempt,
    connectionError,
    setSnapshot,
    setActiveRoom,
    clearRoom,
  } = useRoomStore();
  const [error, setError] = useState<string | null>(null);
  const { isPending, pending, run } = usePendingAction();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [manualQueueOpen, setManualQueueOpen] = useState(false);
  const [overrideOpen, setOverrideOpen] = useState(false);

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
    setActiveRoom(roomId);
  }, [roomId, setActiveRoom]);

  const myParticipant = snapshot?.participants.find((p) => p.userId === user?.id);
  const isQm = myParticipant?.role === "HOST_QM" || myParticipant?.role === "CO_QM";
  const upNextMatches = (snapshot?.matches ?? []).filter((m) => m.status === "UP_NEXT");
  const firstUpNext = upNextMatches[0] ?? null;
  const idleCourt = (snapshot?.courts ?? []).find((c) => !c.currentMatch);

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

  const handleResync = () => {
    if (!roomId) return;
    void run("resync", async () => {
      setError(null);
      resyncRoomSocket(roomId);
      await Promise.all([roomQuery.refetch(), leaderboardQuery.refetch()]);
    });
  };

  if (roomQuery.isPending) {
    return (
      <ScrollView
        className="flex-1 bg-court-bg"
        contentContainerClassName="px-4 md:px-8"
        contentContainerStyle={{
          paddingTop: Math.max(insets.top, 12) + 8,
          paddingBottom: Math.max(insets.bottom, 16) + 16,
        }}
      >
        <RoomLobbySkeleton />
      </ScrollView>
    );
  }

  const anyPending = pending.size > 0;
  const isRefreshing =
    roomQuery.isRefetching || leaderboardQuery.isRefetching || isPending("resync");

  return (
    <ScrollView
      className="flex-1 bg-court-bg"
      contentContainerClassName="px-4 md:px-8"
      contentContainerStyle={{
        paddingTop: Math.max(insets.top, 12) + 8,
        paddingBottom: Math.max(insets.bottom, 16) + 16,
      }}
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={handleResync}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
    >
      <View className="mx-auto w-full max-w-md gap-6 md:max-w-6xl">
        <RoomConnectionBanner
          status={connectionStatus}
          attempt={reconnectAttempt}
          error={connectionError}
          busy={isPending("resync")}
          onResync={handleResync}
        />

        <RoomHeader
          roomId={roomId ?? ""}
          snapshot={snapshot}
          myParticipant={myParticipant}
          isQm={isQm}
          connectionStatus={connectionStatus}
          isPending={isPending}
          anyPending={anyPending}
          runAction={runAction}
          onSnapshot={setSnapshot}
          onBack={() => {
            clearRoom();
            router.back();
          }}
          onOpenSettings={() => setSettingsOpen(true)}
        />

        {error ? (
          <View
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            className="rounded-xl border border-court-danger-border bg-court-danger-surface px-4 py-2.5"
          >
            <Text className="text-xs text-court-danger">{error}</Text>
          </View>
        ) : null}

        <RoomAlertControls />

        <View className="gap-6 lg:flex-row lg:items-start lg:gap-8">
          <View className="gap-6 lg:flex-[1.35]">
            <RoomCourtsGrid
              roomId={roomId ?? ""}
              courts={snapshot?.courts ?? []}
              firstUpNext={firstUpNext}
              isRanked={snapshot?.isRanked ?? false}
              isQm={isQm}
              requireCourtCheckIn={snapshot?.requireCourtCheckIn ?? true}
              currentUserId={user?.id}
              isPending={isPending}
              anyPending={anyPending}
              runAction={runAction}
              onOpenMatch={(matchId) => void router.push(`/match/${matchId}`)}
            />

            <RoomUpNextCard
              roomId={roomId ?? ""}
              firstUpNext={firstUpNext}
              idleCourt={idleCourt}
              isRanked={snapshot?.isRanked ?? false}
              isQm={isQm}
              requireCourtCheckIn={snapshot?.requireCourtCheckIn ?? true}
              isPending={isPending}
              runAction={runAction}
              onManualQueue={() => setManualQueueOpen(true)}
              onOverride={() => setOverrideOpen(true)}
            />

            <RoomSessionTop3
              loading={leaderboardQuery.isPending}
              entries={leaderboardQuery.data}
              onPress={enterLeaderboard}
            />
          </View>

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
      <RoomOverrideModal
        visible={overrideOpen}
        busy={isPending("override")}
        match={firstUpNext}
        room={snapshot}
        onClose={() => setOverrideOpen(false)}
        onSubmit={async (payload) => {
          if (!firstUpNext) return;
          await runAction("override", async () => {
            await apiFetch(`/rooms/${roomId}/queue/up-next/${firstUpNext.id}`, {
              method: "PATCH",
              body: JSON.stringify(payload),
            });
            setOverrideOpen(false);
          });
        }}
      />
    </ScrollView>
  );
}
