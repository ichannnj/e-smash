import { useEffect, useMemo, useState } from "react";
import { Pressable, Share, Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { Share2 } from "lucide-react-native";
import type { ClubSessionRecap } from "@esmash/shared";
import { apiFetch } from "../lib/api";
import { usePendingAction } from "../lib/actionLock";
import { buildClubRecapShareViewModel } from "../lib/shareCard/cardModels";
import { useThemeColors } from "../lib/theme";
import { ShareCardModal } from "./share/ShareCardModal";
import { ClubRecapSkeleton } from "./skeletons/ClubPanelSkeletons";
import { AppButton, appButtonTextClass } from "./ui/AppButton";
import { ErrorState, errorMessage } from "./ui/ErrorState";

interface RecapRoom {
  id: string;
  name: string;
}

interface ClubRecapPanelProps {
  clubId: string;
  clubName?: string;
  pastSessions: RecapRoom[];
}

interface ClipboardNavigator {
  clipboard?: { writeText: (text: string) => Promise<void> };
}

export function ClubRecapPanel({ clubId, clubName, pastSessions }: ClubRecapPanelProps) {
  const colors = useThemeColors();
  const [selectedRoomId, setSelectedRoomId] = useState<string>("");
  const [status, setStatus] = useState<string | null>(null);
  const [visualShareOpen, setVisualShareOpen] = useState(false);
  const { isPending, run } = usePendingAction();

  useEffect(() => {
    if (!selectedRoomId && pastSessions.length > 0) {
      setSelectedRoomId(pastSessions[0]!.id);
    }
  }, [pastSessions, selectedRoomId]);

  const recapQuery = useQuery({
    queryKey: ["club", clubId, "recap", selectedRoomId],
    queryFn: () => apiFetch<ClubSessionRecap>(`/clubs/${clubId}/recap/${selectedRoomId}`),
    enabled: Boolean(clubId && selectedRoomId),
  });

  const recap = recapQuery.data;

  const recapViewModel = useMemo(
    () => (recap ? buildClubRecapShareViewModel({ recap, clubName }) : null),
    [clubName, recap],
  );

  const handleShare = async () => {
    if (!recap) return;
    setStatus(null);
    await run("share", async () => {
      try {
        const nav = (globalThis as { navigator?: ClipboardNavigator }).navigator;
        if (nav?.clipboard?.writeText) {
          await nav.clipboard.writeText(recap.shareText);
          setStatus("Copied recap to clipboard");
          return;
        }
        await Share.share({ message: recap.shareText });
      } catch {
        setStatus("Could not share — select the text below to copy it.");
      }
    });
  };

  return (
    <View className="gap-2">
      <Text accessibilityRole="header" className="text-sm font-bold text-court-ink">
        Post-Session Recap
      </Text>
      {pastSessions.length === 0 ? (
        <Text className="text-xs text-court-subtle">No ended sessions to recap yet.</Text>
      ) : recapQuery.isPending ? (
        <ClubRecapSkeleton />
      ) : (
        <>
          <View className="flex-row flex-wrap gap-2">
            {pastSessions.map((room) => (
              <Pressable
                key={room.id}
                accessibilityRole="button"
                accessibilityState={{ selected: room.id === selectedRoomId }}
                onPress={() => setSelectedRoomId(room.id)}
                className={`min-h-[44px] min-w-[44px] justify-center rounded-xl border px-3 py-1.5 ${
                  room.id === selectedRoomId
                    ? "border-court-primary/60 bg-court-primary/15"
                    : "border-court-border bg-court-surface/60"
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    room.id === selectedRoomId ? "text-court-primary" : "text-court-muted"
                  }`}
                >
                  {room.name}
                </Text>
              </Pressable>
            ))}
          </View>

          {recapQuery.isError ? (
            <ErrorState
              title="Couldn't load recap"
              message={errorMessage(recapQuery.error, "Could not load session recap")}
              retrying={recapQuery.isFetching}
              onRetry={() => void recapQuery.refetch()}
            />
          ) : recap ? (
            <View className="gap-3 rounded-2xl border border-court-border bg-court-surface/60 p-3.5">
              <Text className="text-xs font-bold uppercase tracking-wide text-court-primary">
                {recap.room.name} · {recap.room.matchCount} matches
              </Text>

              {recap.topWinners.length > 0 ? (
                <View className="gap-1">
                  <Text className="text-[11px] font-bold text-court-muted">Top Winners</Text>
                  {recap.topWinners.map((winner) => (
                    <Text key={winner.participantId} className="text-xs text-court-ink">
                      {winner.displayName}
                      {winner.isGuest ? " (Guest)" : ""}: {winner.wins}W-{winner.losses}L
                    </Text>
                  ))}
                </View>
              ) : null}

              {recap.ratingMovers.length > 0 ? (
                <View className="gap-1">
                  <Text className="text-[11px] font-bold text-court-muted">Rating Movers</Text>
                  {recap.ratingMovers.map((mover) => (
                    <Text key={mover.participantId} className="text-xs text-court-ink">
                      {mover.displayName}: {mover.delta >= 0 ? "+" : ""}
                      {mover.delta} → {mover.ratingAfter}
                    </Text>
                  ))}
                </View>
              ) : null}

              {recap.notableUpsets.length > 0 ? (
                <View className="gap-1">
                  <Text className="text-[11px] font-bold text-court-muted">Notable Upsets</Text>
                  {recap.notableUpsets.map((upset) => (
                    <Text key={upset.matchId} className="text-xs text-court-ink">
                      {upset.winners.join(" & ")} beat {upset.losers.join(" & ")} (
                      {upset.winnerAvgRating} vs {upset.loserAvgRating})
                    </Text>
                  ))}
                </View>
              ) : null}

              <View className="gap-1.5 rounded-xl bg-court-bg/70 p-3">
                <Text selectable className="text-xs leading-5 text-court-ink">
                  {recap.shareText}
                </Text>
              </View>
              <View className="gap-2">
                <AppButton
                  loading={isPending("share")}
                  loadingText="Sharing..."
                  onPress={() => void handleShare()}
                >
                  Share / Copy Recap
                </AppButton>
                <AppButton variant="secondary" onPress={() => setVisualShareOpen(true)}>
                  <View className="flex-row items-center gap-2">
                    <Share2 size={16} color={colors.ink} />
                    <Text className={`text-sm font-semibold ${appButtonTextClass.secondary}`}>
                      Share Visual Recap
                    </Text>
                  </View>
                </AppButton>
              </View>
              {status ? (
                <Text accessibilityLiveRegion="polite" className="text-[11px] text-court-muted">
                  {status}
                </Text>
              ) : null}
            </View>
          ) : null}
        </>
      )}

      <ShareCardModal
        visible={visualShareOpen}
        onClose={() => setVisualShareOpen(false)}
        viewModel={recapViewModel}
        closeLabel="Close club recap share"
      />
    </View>
  );
}
