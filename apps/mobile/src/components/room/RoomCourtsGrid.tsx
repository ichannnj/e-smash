import { useEffect, useState } from "react";
import { Text, View, useWindowDimensions } from "react-native";
import type { CourtView, MatchPlayerView, MatchView } from "@esmash/shared";
import { apiFetch } from "../../lib/api";
import { AppButton } from "../ui/AppButton";
import { HoldToConfirmButton } from "../ui/HoldToConfirmButton";

interface RoomCourtsGridProps {
  roomId: string;
  courts: CourtView[];
  firstUpNext: MatchView | null;
  isRanked?: boolean;
  isQm: boolean;
  requireCourtCheckIn: boolean;
  currentUserId?: string;
  isPending: (key: string) => boolean;
  anyPending: boolean;
  runAction: (key: string, fn: () => Promise<unknown>) => Promise<void>;
  onOpenMatch: (matchId: string) => void;
}

function playerName(player: MatchPlayerView): string {
  return player.user?.displayName?.split(" ")[0] ?? "Guest";
}

function teamLabel(match: MatchView, team: 1 | 2): string {
  const names = match.players.filter((p) => p.team === team).map(playerName);
  return names.join(" & ") || `Team ${team}`;
}

function secondsLeft(deadline: string | null): number {
  if (!deadline) return 0;
  return Math.max(0, Math.ceil((new Date(deadline).getTime() - Date.now()) / 1000));
}

function CallCountdown({ deadline }: { deadline: string | null }) {
  const [left, setLeft] = useState(() => secondsLeft(deadline));
  useEffect(() => {
    const update = () => setLeft(secondsLeft(deadline));
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [deadline]);
  return (
    <Text
      accessibilityLiveRegion="polite"
      className={`text-[10px] font-bold ${left <= 10 ? "text-court-danger" : "text-court-warning"}`}
    >
      {left > 0 ? `${left}s` : "Expired"}
    </Text>
  );
}

export function RoomCourtsGrid({
  roomId,
  courts,
  firstUpNext,
  isRanked = false,
  isQm,
  requireCourtCheckIn,
  currentUserId,
  isPending,
  anyPending,
  runAction,
  onOpenMatch,
}: RoomCourtsGridProps) {
  const { width } = useWindowDimensions();
  const isCompactPhone = width < 375;
  const liveCount = courts.filter((court) => court.currentMatch?.status === "LIVE").length;

  return (
    <View className="gap-2.5">
      <View className="flex-row items-center justify-between">
        <Text accessibilityRole="header" className="text-lg font-extrabold text-court-ink">
          Courts
        </Text>
        <Text className="text-[11px] font-bold uppercase tracking-wider text-court-primary">
          {liveCount} Live · {courts.length} Courts
        </Text>
      </View>

      <View className="flex-row flex-wrap gap-3">
        {courts.map((court) => {
          const active = court.currentMatch;
          const isCall = active?.status === "COURT_CALL";
          const isPendingConfirm = active?.status === "PENDING_CONFIRM";
          const activeSet = active?.setsJson?.[active.setsJson.length - 1];
          const lockedCount = active?.players.filter((p) => p.lockedInAt).length ?? 0;
          const totalPlayers = active?.players.length ?? 0;
          const myPlayer = active?.players.find((p) => p.userId === currentUserId);
          const guests = active?.players.filter((p) => p.userId === null) ?? [];
          const cardTone = isCall
            ? "border-court-warning-border bg-court-warning-surface"
            : active
              ? "border-court-border-green bg-court-surface-green"
              : "border-dashed border-court-border bg-court-bg";

          return (
            <View
              key={court.id}
              className={`${
                isCompactPhone ? "w-full" : "w-[48%] xl:w-[31.8%]"
              } justify-between gap-3 rounded-2xl border p-3.5 ${cardTone}`}
            >
              <View className="flex-row items-center justify-between">
                <Text className="text-sm font-bold text-court-ink">{court.label}</Text>
                <View
                  className={`rounded px-2 py-0.5 ${
                    isCall
                      ? "bg-court-warning-surface"
                      : active
                        ? "bg-court-surface-accent"
                        : "bg-court-border"
                  }`}
                >
                  <Text
                    className={`text-[10px] font-bold uppercase ${
                      isCall
                        ? "text-court-warning"
                        : active
                          ? "text-court-accent"
                          : "text-court-muted"
                    }`}
                  >
                    {isCall ? "CALL" : isPendingConfirm ? "PENDING" : active ? "LIVE" : "IDLE"}
                  </Text>
                </View>
              </View>

              {active && isCall ? (
                <View className="gap-2">
                  <View className="flex-row items-center justify-between">
                    <Text className="text-[10px] font-bold uppercase tracking-wider text-court-warning">
                      {lockedCount}/{totalPlayers} Checked In
                    </Text>
                    <CallCountdown deadline={active.callDeadline} />
                  </View>
                  <Text className="text-xs font-semibold text-court-ink" numberOfLines={1}>
                    {teamLabel(active, 1)} vs {teamLabel(active, 2)}
                  </Text>

                  {myPlayer ? (
                    myPlayer.lockedInAt ? (
                      <Text className="text-center text-[11px] font-bold text-court-primary">
                        Locked In ✓ Waiting for others
                      </Text>
                    ) : (
                      <AppButton
                        size="sm"
                        loading={isPending(`lock-in:${active.id}`)}
                        loadingText="Locking In..."
                        disabled={anyPending && !isPending(`lock-in:${active.id}`)}
                        onPress={() =>
                          void runAction(`lock-in:${active.id}`, () =>
                            apiFetch(`/matches/${active.id}/lock-in`, { method: "POST" }),
                          )
                        }
                      >
                        Lock In · I&apos;m at Court
                      </AppButton>
                    )
                  ) : null}

                  {isQm ? (
                    <View className="gap-1.5">
                      {guests.map((guest) => (
                        <AppButton
                          key={guest.id}
                          size="sm"
                          variant="outline"
                          loading={isPending(`guest:${guest.id}`)}
                          disabled={anyPending && !isPending(`guest:${guest.id}`)}
                          onPress={() =>
                            void runAction(`guest:${guest.id}`, () =>
                              apiFetch(`/matches/${active.id}/guest-lock-in`, {
                                method: "POST",
                                body: JSON.stringify({
                                  participantId: guest.participantId,
                                  lockedIn: !guest.lockedInAt,
                                }),
                              }),
                            )
                          }
                        >
                          {playerName(guest)}: {guest.lockedInAt ? "Locked ✓" : "Not Locked"}
                        </AppButton>
                      ))}
                      <View className="flex-row flex-wrap gap-1.5">
                        <AppButton
                          className="min-w-[110px] flex-1"
                          size="sm"
                          loading={isPending(`force:${active.id}`)}
                          loadingText="Starting..."
                          disabled={anyPending && !isPending(`force:${active.id}`)}
                          onPress={() =>
                            void runAction(`force:${active.id}`, () =>
                              apiFetch(`/rooms/${roomId}/courts/${court.id}/launch`, {
                                method: "POST",
                                body: JSON.stringify({ matchId: active.id }),
                              }),
                            )
                          }
                        >
                          Force Launch
                        </AppButton>
                        <AppButton
                          className="min-w-[96px] flex-1"
                          size="sm"
                          variant="secondary"
                          loading={isPending(`extend:${active.id}`)}
                          disabled={anyPending && !isPending(`extend:${active.id}`)}
                          onPress={() =>
                            void runAction(`extend:${active.id}`, () =>
                              apiFetch(`/matches/${active.id}/court-call/extend`, {
                                method: "POST",
                              }),
                            )
                          }
                        >
                          Extend +30s
                        </AppButton>
                        <HoldToConfirmButton
                          className="min-w-[96px] flex-1"
                          size="sm"
                          variant="destructive"
                          label="Hold to Cancel"
                          holdLabel="Canceling..."
                          loading={isPending(`cancel-call:${active.id}`)}
                          loadingText="Canceling..."
                          disabled={anyPending && !isPending(`cancel-call:${active.id}`)}
                          onConfirm={() =>
                            void runAction(`cancel-call:${active.id}`, () =>
                              apiFetch(`/matches/${active.id}/court-call/cancel`, {
                                method: "POST",
                              }),
                            )
                          }
                        />
                      </View>
                    </View>
                  ) : null}
                </View>
              ) : active ? (
                <View className="gap-2">
                  <Text className="text-[10px] font-bold uppercase tracking-wider text-court-muted">
                    {active.matchType} 2V2
                  </Text>
                  {isRanked && guests.length > 0 ? (
                    <View className="self-start rounded-full border border-court-border bg-court-bg px-2 py-0.5">
                      <Text className="text-[10px] font-semibold text-court-muted">
                        Session & Club only · Unranked globally
                      </Text>
                    </View>
                  ) : null}
                  <View className="flex-row items-center justify-between">
                    <Text className="flex-1 text-xs font-semibold text-court-ink" numberOfLines={2}>
                      {teamLabel(active, 1)}
                    </Text>
                    <Text
                      accessibilityLiveRegion="polite"
                      className="text-base font-black text-court-accent"
                    >
                      {activeSet?.team1Score ?? 0}
                    </Text>
                  </View>
                  <View className="flex-row items-center justify-between">
                    <Text className="flex-1 text-xs font-semibold text-court-ink" numberOfLines={2}>
                      {teamLabel(active, 2)}
                    </Text>
                    <Text
                      accessibilityLiveRegion="polite"
                      className="text-base font-black text-court-ink"
                    >
                      {activeSet?.team2Score ?? 0}
                    </Text>
                  </View>
                  <AppButton size="sm" variant="outline" onPress={() => onOpenMatch(active.id)}>
                    Score / Watch
                  </AppButton>
                </View>
              ) : (
                <View className="gap-3">
                  <Text className="py-2 text-center text-xs text-court-subtle">
                    Ready for a match
                  </Text>
                  {isQm && firstUpNext ? (
                    <View className="gap-2">
                      {requireCourtCheckIn ? (
                        <>
                          <AppButton
                            size="sm"
                            loading={isPending(`call:${court.id}`)}
                            loadingText="Calling..."
                            disabled={anyPending && !isPending(`call:${court.id}`)}
                            onPress={() =>
                              void runAction(`call:${court.id}`, () =>
                                apiFetch(`/rooms/${roomId}/courts/${court.id}/call`, {
                                  method: "POST",
                                  body: JSON.stringify({ matchId: firstUpNext.id }),
                                }),
                              )
                            }
                          >
                            Call to {court.label}
                          </AppButton>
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
                            Instant Launch
                          </AppButton>
                        </>
                      ) : (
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
                      )}
                    </View>
                  ) : null}
                </View>
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}
