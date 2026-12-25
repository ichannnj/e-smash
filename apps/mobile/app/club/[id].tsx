import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useIsFetching, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, LogOut, MoreHorizontal, Play, Plus, QrCode, Shield } from "lucide-react-native";
import type { RoomSnapshot } from "@esmash/shared";
import { apiFetch } from "../../src/lib/api";
import { usePendingAction } from "../../src/lib/actionLock";
import { getClubJoinUrl } from "../../src/lib/env";
import { useThemeColors } from "../../src/lib/theme";
import { ClubActivityFeed } from "../../src/components/ClubActivityFeed";
import { ClubRecapPanel } from "../../src/components/ClubRecapPanel";
import { ClubStatsPanels } from "../../src/components/ClubStatsPanels";
import { ClubDetailSkeleton } from "../../src/components/skeletons/ClubDetailSkeleton";
import { AppButton, appButtonTextClass } from "../../src/components/ui/AppButton";
import { EmptyState } from "../../src/components/ui/EmptyState";
import { ErrorState, errorMessage } from "../../src/components/ui/ErrorState";
import { InviteQrModal } from "../../src/components/ui/InviteQrModal";
import { OriginAwareMenu } from "../../src/components/ui/OriginAwareMenu";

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
  const colors = useThemeColors();
  const queryClient = useQueryClient();
  const { isPending, run } = usePendingAction();
  const [error, setError] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);

  const clubQuery = useQuery({
    queryKey: ["club", id],
    queryFn: () => apiFetch<ClubDetailResponse>(`/clubs/${id}`),
    enabled: Boolean(id),
  });
  const clubFetching = useIsFetching({ queryKey: ["club", id] });
  const isRefreshing = clubQuery.isRefetching || clubFetching > 0;

  const handleRefresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["club", id] });
  };

  const refreshControl = (
    <RefreshControl
      refreshing={isRefreshing}
      onRefresh={() => void handleRefresh()}
      tintColor={colors.accent}
      colors={[colors.accent]}
    />
  );

  const club = clubQuery.data;
  const myRole = club?.myMembership?.role;
  const canHost =
    myRole === "OWNER" || myRole === "ADMIN" || (myRole === "MEMBER" && club?.allowMembersToHost);

  const handleJoinSession = async (joinCode: string) => {
    setError(null);
    await run(`join:${joinCode}`, async () => {
      try {
        const snapshot = await apiFetch<RoomSnapshot>("/rooms/join", {
          method: "POST",
          body: JSON.stringify({ joinCode }),
        });
        router.push(`/room/${snapshot.id}`);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not join session");
      }
    });
  };

  const handleHostSession = async () => {
    if (!club) return;
    setError(null);
    await run("host", async () => {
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
      }
    });
  };

  const handleLeaveClub = async () => {
    if (!club) return;
    setError(null);
    await run("leave", async () => {
      try {
        await apiFetch(`/clubs/${club.id}/leave`, { method: "POST" });
        await queryClient.invalidateQueries({ queryKey: ["clubs"] });
        router.back();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not leave club");
      }
    });
  };

  const handleToggleAdmin = async (member: ClubMemberItem) => {
    if (!club) return;
    const nextRole = member.role === "ADMIN" ? "MEMBER" : "ADMIN";
    await run(`role:${member.id}`, async () => {
      try {
        await apiFetch(`/clubs/${club.id}/members/${member.id}/role`, {
          method: "PATCH",
          body: JSON.stringify({ role: nextRole }),
        });
        await queryClient.invalidateQueries({ queryKey: ["club", id] });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not update role");
      }
    });
  };

  return (
    <ScrollView
      className="flex-1 bg-court-bg"
      contentContainerClassName="px-4 md:px-8"
      contentContainerStyle={{
        paddingTop: Math.max(insets.top, 12) + 8,
        paddingBottom: Math.max(insets.bottom, 16) + 24,
      }}
      refreshControl={refreshControl}
    >
      <View className="mx-auto w-full max-w-md md:max-w-5xl">
        <View className="flex-row items-center">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={() => router.back()}
            className="min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-court-surface active:opacity-70"
          >
            <ArrowLeft size={18} color={colors.ink} />
          </Pressable>
        </View>

        {error ? (
          <Text
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            className="mt-3 text-xs text-court-danger"
          >
            {error}
          </Text>
        ) : null}

        {clubQuery.isPending ? (
          <ClubDetailSkeleton />
        ) : clubQuery.isError && !club ? (
          <View className="mt-4">
            <ErrorState
              title="Couldn't load club"
              message={errorMessage(clubQuery.error, "Unable to load club details.")}
              retrying={clubQuery.isFetching}
              onRetry={() => void clubQuery.refetch()}
            />
          </View>
        ) : club ? (
          <View className="mt-4 gap-6">
            <View className="flex-row items-start justify-between gap-3">
              <View className="min-w-0 flex-1 gap-1">
                <Text accessibilityRole="header" className="text-2xl font-bold text-court-ink">
                  {club.name}
                </Text>
                <Text className="text-xs text-court-muted">
                  {club.visibility} · Invite Code: {club.inviteCode}
                </Text>
              </View>
              {club.myMembership ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Show club invite QR code"
                  onPress={() => setQrOpen(true)}
                  className="min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-court-border bg-court-surface active:bg-court-surface-pressed"
                >
                  <QrCode size={18} color={colors.ink} />
                </Pressable>
              ) : null}
            </View>

            <View className="gap-2">
              <View className="flex-row items-center justify-between">
                <Text accessibilityRole="header" className="text-sm font-bold text-court-ink">
                  Active Sessions
                </Text>
                {canHost ? (
                  <AppButton
                    size="sm"
                    loading={isPending("host")}
                    loadingText="Hosting..."
                    onPress={() => void handleHostSession()}
                  >
                    <View className="flex-row items-center gap-1">
                      <Plus size={14} color={colors.onCta} />
                      <Text className={`text-xs font-bold ${appButtonTextClass.primary}`}>
                        Host Session
                      </Text>
                    </View>
                  </AppButton>
                ) : null}
              </View>
              {club.activeSessions.length === 0 ? (
                <Text className="text-xs text-court-subtle">No active sessions right now.</Text>
              ) : (
                club.activeSessions.map((room) => (
                  <View
                    key={room.id}
                    className="flex-row flex-wrap items-center justify-between gap-3 rounded-2xl border border-court-border bg-court-surface/80 p-3.5"
                  >
                    <View className="min-w-0 flex-1 gap-1">
                      <Text className="text-sm font-semibold text-court-ink">{room.name}</Text>
                      <Text className="text-xs text-court-muted">
                        {room._count.courts} courts · {room._count.participants} players
                      </Text>
                    </View>
                    <AppButton
                      size="sm"
                      loading={isPending(`join:${room.code}`)}
                      loadingText="Joining..."
                      onPress={() => void handleJoinSession(room.code)}
                    >
                      <View className="flex-row items-center gap-1">
                        <Play size={12} color={colors.onCta} />
                        <Text className={`text-xs font-bold ${appButtonTextClass.primary}`}>
                          Join Session
                        </Text>
                      </View>
                    </AppButton>
                  </View>
                ))
              )}
            </View>

            <ClubStatsPanels clubId={club.id} clubName={club.name} />
            <ClubActivityFeed clubId={club.id} />
            <ClubRecapPanel
              clubId={club.id}
              clubName={club.name}
              pastSessions={club.pastSessions}
            />

            <View className="gap-2">
              <Text accessibilityRole="header" className="text-sm font-bold text-court-ink">
                Members ({club.members.length})
              </Text>
              {club.members.map((member) => (
                <View
                  key={member.id}
                  className="flex-row flex-wrap items-center justify-between gap-2 rounded-2xl border border-court-border bg-court-surface/50 p-3"
                >
                  <View className="min-w-0 flex-1 gap-0.5">
                    <Text className="text-sm font-semibold text-court-ink">
                      {member.user.displayName}
                    </Text>
                    <Text className="text-xs text-court-muted">
                      {member.role} · {member.wins}W-{member.losses}L
                    </Text>
                  </View>
                  {myRole === "OWNER" && member.role !== "OWNER" ? (
                    <OriginAwareMenu
                      triggerLabel="Actions"
                      triggerAccessibilityLabel={`Actions for ${member.user.displayName}`}
                      triggerIcon={<MoreHorizontal size={15} color={colors.ink} />}
                      disabled={isPending(`role:${member.id}`)}
                      items={[
                        {
                          id: "toggle-admin",
                          label: member.role === "ADMIN" ? "Demote to Member" : "Make Admin",
                          icon: <Shield size={15} color={colors.primary} />,
                          disabled: isPending(`role:${member.id}`),
                          onPress: () => void handleToggleAdmin(member),
                        },
                      ]}
                    />
                  ) : null}
                </View>
              ))}
            </View>

            <View className="gap-2">
              <Text accessibilityRole="header" className="text-sm font-bold text-court-ink">
                Past Sessions
              </Text>
              {club.pastSessions.length === 0 ? (
                <Text className="text-xs text-court-subtle">No past sessions yet.</Text>
              ) : (
                club.pastSessions.map((room) => (
                  <View
                    key={room.id}
                    className="rounded-2xl border border-court-border/70 bg-court-surface/30 p-3"
                  >
                    <Text className="text-sm font-medium text-court-ink">{room.name}</Text>
                    <Text className="text-xs text-court-subtle">
                      {room._count.participants} players
                    </Text>
                  </View>
                ))
              )}
            </View>
            {clubQuery.isError ? (
              <ErrorState
                title="Couldn't refresh club"
                message={errorMessage(clubQuery.error, "Unable to refresh club details.")}
                retrying={clubQuery.isFetching}
                onRetry={() => void clubQuery.refetch()}
              />
            ) : null}
            {club.myMembership ? (
              <View className="pt-2">
                <AppButton
                  variant="destructive"
                  loading={isPending("leave")}
                  loadingText="Leaving..."
                  onPress={() => void handleLeaveClub()}
                >
                  <View className="flex-row items-center justify-center gap-1.5">
                    <LogOut size={16} color={colors.danger} />
                    <Text className={`text-sm font-semibold ${appButtonTextClass.destructive}`}>
                      Leave Club
                    </Text>
                  </View>
                </AppButton>
              </View>
            ) : null}
          </View>
        ) : (
          <View className="mt-4">
            <EmptyState message="This club is unavailable or you no longer have access." />
          </View>
        )}
      </View>
      {club?.myMembership ? (
        <InviteQrModal
          visible={qrOpen}
          onClose={() => setQrOpen(false)}
          title="Club Invite QR"
          subtitle={club.name}
          code={club.inviteCode}
          url={getClubJoinUrl(club.inviteCode)}
        />
      ) : null}
    </ScrollView>
  );
}
