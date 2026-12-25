import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Shield, Users } from "lucide-react-native";
import { apiFetch } from "../lib/api";
import { usePendingAction } from "../lib/actionLock";
import { useThemeColors } from "../lib/theme";
import { useAuthStore } from "../stores/authStore";
import { ClubsSkeleton } from "./skeletons/ClubsSkeleton";
import { AppButton, appButtonTextClass } from "./ui/AppButton";
import { ErrorState, errorMessage } from "./ui/ErrorState";
import { PressableCard } from "./ui/PressableCard";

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

function enterDestination(push: () => void): Promise<void> {
  push();
  return new Promise((resolve) => setTimeout(resolve, 250));
}

export function ClubsSection() {
  const router = useRouter();
  const colors = useThemeColors();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const { isPending, pending, run } = usePendingAction();

  const [inviteCode, setInviteCode] = useState("");
  const [clubName, setClubName] = useState("");
  const [visibility, setVisibility] = useState<"PUBLIC" | "PRIVATE">("PUBLIC");
  const [showCreate, setShowCreate] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clubsQuery = useQuery({
    queryKey: ["clubs"],
    queryFn: () => apiFetch<ClubsListResponse>("/clubs"),
    enabled: Boolean(user),
  });

  const handleJoinClub = async (codeOverride?: string) => {
    const code = (codeOverride ?? inviteCode).trim().toUpperCase();
    if (!code) return;
    const key = `join:${code}`;
    setError(null);
    await run(key, async () => {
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
      }
    });
  };

  const handleCreateClub = async () => {
    if (!clubName.trim()) return;
    setError(null);
    await run("create", async () => {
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
      }
    });
  };

  if (user && clubsQuery.isPending) return <ClubsSkeleton />;

  const myClubs = clubsQuery.data?.myClubs ?? [];
  const discoverClubs = clubsQuery.data?.discoverClubs ?? [];

  if (clubsQuery.isError) {
    return (
      <View className="gap-4">
        <Text accessibilityRole="header" className="text-lg font-bold text-court-ink">
          Clubs
        </Text>
        <ErrorState
          title="Couldn't load clubs"
          message={errorMessage(clubsQuery.error, "Could not load clubs")}
          retrying={clubsQuery.isFetching}
          onRetry={() => void clubsQuery.refetch()}
        />
      </View>
    );
  }
  const anyPending = pending.size > 0;
  const codeKey = `join:${inviteCode.trim().toUpperCase()}`;

  return (
    <View className="gap-5">
      <View className="gap-3.5">
        <View className="flex-row items-center justify-between">
          <Text accessibilityRole="header" className="text-lg font-bold text-court-ink">
            Clubs
          </Text>
          <AppButton size="sm" variant="secondary" onPress={() => setShowCreate((value) => !value)}>
            <View className="flex-row items-center gap-1">
              <Plus size={14} color={colors.primary} />
              <Text className={`text-xs font-semibold ${appButtonTextClass.secondary}`}>
                New Club
              </Text>
            </View>
          </AppButton>
        </View>

        {error ? (
          <Text
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            className="text-xs text-court-danger"
          >
            {error}
          </Text>
        ) : null}

        {showCreate ? (
          <View className="gap-3 rounded-2xl border border-court-border bg-court-surface/90 p-4">
            <TextInput
              value={clubName}
              onChangeText={setClubName}
              placeholder="Club name (e.g. Eastside Smashers)"
              placeholderTextColor={colors.subtle}
              className="min-h-[44px] rounded-xl border border-court-border bg-court-bg px-3.5 py-2.5 text-base text-court-ink"
            />
            <View className="flex-row gap-2">
              {(["PUBLIC", "PRIVATE"] as const).map((vis) => (
                <Pressable
                  key={vis}
                  accessibilityRole="button"
                  accessibilityState={{ selected: visibility === vis }}
                  onPress={() => setVisibility(vis)}
                  className={`min-h-[44px] min-w-[44px] flex-1 items-center justify-center rounded-xl py-2.5 active:opacity-80 ${
                    visibility === vis ? "bg-court-primary" : "bg-court-border"
                  }`}
                >
                  <Text
                    className={`text-xs font-semibold ${
                      visibility === vis ? "text-court-on-primary" : "text-court-ink"
                    }`}
                  >
                    {vis}
                  </Text>
                </Pressable>
              ))}
            </View>
            <AppButton
              loading={isPending("create")}
              loadingText="Creating..."
              disabled={anyPending && !isPending("create")}
              onPress={() => void handleCreateClub()}
            >
              Create Club
            </AppButton>
          </View>
        ) : null}

        <View className="flex-row gap-2">
          <TextInput
            value={inviteCode}
            onChangeText={setInviteCode}
            placeholder="Club invite code"
            placeholderTextColor={colors.subtle}
            autoCapitalize="characters"
            className="min-h-[44px] flex-1 rounded-xl border border-court-border bg-court-surface px-3.5 py-2.5 text-base text-court-ink"
          />
          <AppButton
            variant="secondary"
            disabled={anyPending && !isPending(codeKey)}
            loading={isPending(codeKey)}
            loadingText="Joining..."
            onPress={() => void handleJoinClub()}
          >
            Join
          </AppButton>
        </View>
      </View>

      <View className="gap-2.5">
        <Text
          accessibilityRole="header"
          className="text-xs font-semibold uppercase tracking-wider text-court-muted"
        >
          My Clubs ({myClubs.length})
        </Text>
        {myClubs.length === 0 ? (
          <Text className="text-xs text-court-subtle">
            No clubs joined yet. Create or join one with an invite code above.
          </Text>
        ) : null}
        {myClubs.map((club) => (
          <PressableCard
            key={club.id}
            accessibilityLabel={`Open club ${club.name}`}
            loadingText="Entering..."
            onPress={() => enterDestination(() => router.push(`/club/${club.id}` as never))}
            className="flex-row items-center justify-between rounded-2xl border border-court-border bg-court-surface p-3.5"
          >
            <View className="gap-1">
              <View className="flex-row items-center gap-2">
                <Text className="text-sm font-semibold text-court-ink">{club.name}</Text>
                {club.visibility === "PRIVATE" ? <Shield size={12} color={colors.muted} /> : null}
              </View>
              <Text className="text-xs text-court-muted">
                {club.myRole} · {club._count?.members ?? 0} members · {club._count?.rooms ?? 0} live
              </Text>
            </View>
            <Users size={16} color={colors.primary} />
          </PressableCard>
        ))}
      </View>

      {discoverClubs.length > 0 ? (
        <View className="gap-2">
          <Text
            accessibilityRole="header"
            className="text-xs font-semibold uppercase tracking-wider text-court-muted"
          >
            Discover Public Clubs
          </Text>
          {discoverClubs.map((club) => (
            <View
              key={club.id}
              className="flex-row items-center justify-between gap-2 rounded-2xl border border-court-border bg-court-surface/50 p-3.5"
            >
              <PressableCard
                accessibilityLabel={`Open club ${club.name}`}
                containerClassName="flex-1"
                loadingText="Entering..."
                onPress={() => enterDestination(() => router.push(`/club/${club.id}` as never))}
              >
                <View className="gap-1">
                  <Text className="text-sm font-semibold text-court-ink">{club.name}</Text>
                  <Text className="text-xs text-court-muted">
                    {club._count?.members ?? 0} members · {club._count?.rooms ?? 0} live
                  </Text>
                </View>
              </PressableCard>
              <AppButton
                size="sm"
                variant="secondary"
                disabled={anyPending && !isPending(`join:${club.inviteCode}`)}
                loading={isPending(`join:${club.inviteCode}`)}
                loadingText="Joining..."
                onPress={() => void handleJoinClub(club.inviteCode)}
              >
                Join
              </AppButton>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
