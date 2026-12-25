import { useEffect, useState } from "react";
import { Pressable, Share, Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import type { ClubSessionRecap } from "@esmash/shared";
import { apiFetch } from "../lib/api";
import { usePendingAction } from "../lib/actionLock";
import { ClubRecapSkeleton } from "./skeletons/ClubPanelSkeletons";
import { AppButton } from "./ui/AppButton";
import { ErrorState, errorMessage } from "./ui/ErrorState";

interface RecapRoom {
  id: string;
  name: string;
}

interface ClubRecapPanelProps {
  clubId: string;
  pastSessions: RecapRoom[];
}

interface ClipboardNavigator {
  clipboard?: { writeText: (text: string) => Promise<void> };
}

export function ClubRecapPanel({ clubId, pastSessions }: ClubRecapPanelProps) {
  const [selectedRoomId, setSelectedRoomId] = useState<string>("");
  const [status, setStatus] = useState<string | null>(null);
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
      <Text className="text-sm font-bold text-white">Post-Session Recap</Text>
      {pastSessions.length === 0 ? (
        <Text className="text-xs text-slate-500">No ended sessions to recap yet.</Text>
      ) : recapQuery.isPending ? (
        <ClubRecapSkeleton />
      ) : (
        <>
          <View className="flex-row flex-wrap gap-2">
            {pastSessions.map((room) => (
              <Pressable
                key={room.id}
                onPress={() => setSelectedRoomId(room.id)}
                className={`rounded-xl border px-3 py-1.5 ${
                  room.id === selectedRoomId
                    ? "border-emerald-400/60 bg-emerald-500/15"
                    : "border-slate-800 bg-slate-900/60"
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    room.id === selectedRoomId ? "text-emerald-300" : "text-slate-400"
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
            <View className="gap-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-3.5">
              <Text className="text-xs font-bold uppercase tracking-wide text-emerald-300">
                {recap.room.name} · {recap.room.matchCount} matches
              </Text>

              {recap.topWinners.length > 0 ? (
                <View className="gap-1">
                  <Text className="text-[11px] font-bold text-slate-400">Top Winners</Text>
                  {recap.topWinners.map((winner) => (
                    <Text key={winner.participantId} className="text-xs text-slate-200">
                      {winner.displayName}
                      {winner.isGuest ? " (Guest)" : ""}: {winner.wins}W-{winner.losses}L
                    </Text>
                  ))}
                </View>
              ) : null}

              {recap.ratingMovers.length > 0 ? (
                <View className="gap-1">
                  <Text className="text-[11px] font-bold text-slate-400">Rating Movers</Text>
                  {recap.ratingMovers.map((mover) => (
                    <Text key={mover.participantId} className="text-xs text-slate-200">
                      {mover.displayName}: {mover.delta >= 0 ? "+" : ""}
                      {mover.delta} → {mover.ratingAfter}
                    </Text>
                  ))}
                </View>
              ) : null}

              {recap.notableUpsets.length > 0 ? (
                <View className="gap-1">
                  <Text className="text-[11px] font-bold text-slate-400">Notable Upsets</Text>
                  {recap.notableUpsets.map((upset) => (
                    <Text key={upset.matchId} className="text-xs text-slate-200">
                      {upset.winners.join(" & ")} beat {upset.losers.join(" & ")} (
                      {upset.winnerAvgRating} vs {upset.loserAvgRating})
                    </Text>
                  ))}
                </View>
              ) : null}

              <View className="gap-1.5 rounded-xl bg-slate-950/70 p-3">
                <Text selectable className="text-xs leading-5 text-slate-300">
                  {recap.shareText}
                </Text>
              </View>
              <AppButton
                loading={isPending("share")}
                loadingText="Sharing..."
                onPress={() => void handleShare()}
              >
                Share / Copy Recap
              </AppButton>
              {status ? <Text className="text-[11px] text-slate-400">{status}</Text> : null}
            </View>
          ) : null}
        </>
      )}
    </View>
  );
}
