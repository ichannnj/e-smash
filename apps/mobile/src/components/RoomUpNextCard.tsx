import { Text, View } from "react-native";
import { Pencil } from "lucide-react-native";
import type { CourtView, MatchView } from "@esmash/shared";
import { apiFetch } from "../lib/api";
import { useThemeColors } from "../lib/theme";
import { AppButton, appButtonTextClass } from "./ui/AppButton";
import { HoldToConfirmButton } from "./ui/HoldToConfirmButton";

function teamPlayers(match: MatchView, team: 1 | 2): string[] {
  const names = match.players
    .filter((p) => p.team === team)
    .map((p) => p.user?.displayName?.split(" ")[0] ?? "Guest");
  return names.length > 0 ? names : [`Team ${team}`];
}

function teamAvg(match: MatchView, team: 1 | 2): number {
  const list = match.players.filter((p) => p.team === team);
  if (list.length === 0) return 1200;
  return Math.round(list.reduce((sum, p) => sum + p.ratingBefore, 0) / list.length);
}

interface RoomUpNextCardProps {
  roomId: string;
  firstUpNext: MatchView | null;
  idleCourt?: CourtView;
  isRanked?: boolean;
  isQm: boolean;
  requireCourtCheckIn: boolean;
  isPending: (key: string) => boolean;
  runAction: (key: string, fn: () => Promise<unknown>) => Promise<void>;
  onManualQueue?: () => void;
  onOverride?: () => void;
}

export function RoomUpNextCard({
  roomId,
  firstUpNext,
  idleCourt,
  isRanked = false,
  isQm,
  requireCourtCheckIn,
  isPending,
  runAction,
  onManualQueue,
  onOverride,
}: RoomUpNextCardProps) {
  const colors = useThemeColors();
  return (
    <View className="gap-3.5 rounded-2xl border border-court-border-green bg-court-surface-green p-4">
      <View className="flex-row items-center justify-between">
        <Text
          accessibilityRole="header"
          className="text-[11px] font-bold uppercase tracking-widest text-court-accent"
        >
          Up Next · Skill Balanced
        </Text>
        <View className="rounded-md bg-court-surface-green px-2.5 py-1">
          <Text className="text-[10px] font-bold uppercase tracking-wider text-court-primary">
            Wait Fair
          </Text>
        </View>
      </View>

      {firstUpNext ? (
        <View className="gap-2.5">
          {isRanked && firstUpNext.players.some((p) => p.userId === null) ? (
            <View className="self-start rounded-full border border-court-border bg-court-bg px-2.5 py-0.5">
              <Text className="text-[10px] font-semibold text-court-muted">
                Session & Club only · Unranked globally
              </Text>
            </View>
          ) : null}
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-2">
              <Text className="text-[11px] font-bold uppercase tracking-wider text-court-muted">
                Team 1
              </Text>
              <Text className="text-xs font-bold text-court-primary">
                {teamAvg(firstUpNext, 1)} avg
              </Text>
            </View>
            <View className="flex-row items-center gap-2">
              <Text className="text-[11px] font-bold uppercase tracking-wider text-court-muted">
                Team 2
              </Text>
              <Text className="text-xs font-bold text-court-primary">
                {teamAvg(firstUpNext, 2)} avg
              </Text>
            </View>
          </View>

          <View className="flex-row items-center justify-between gap-2">
            <View className="flex-1 flex-row flex-wrap gap-1.5">
              {teamPlayers(firstUpNext, 1).map((name, idx) => (
                <View
                  key={`${name}-${idx}`}
                  className="flex-1 items-center rounded-xl border border-court-border bg-court-bg px-2.5 py-2"
                >
                  <Text className="text-xs font-bold text-court-ink" numberOfLines={2}>
                    {name}
                  </Text>
                </View>
              ))}
            </View>
            <Text className="text-[10px] font-bold uppercase text-court-subtle">VS</Text>
            <View className="flex-1 flex-row flex-wrap gap-1.5">
              {teamPlayers(firstUpNext, 2).map((name, idx) => (
                <View
                  key={`${name}-${idx}`}
                  className="flex-1 items-center rounded-xl border border-court-border bg-court-bg px-2.5 py-2"
                >
                  <Text className="text-xs font-bold text-court-ink" numberOfLines={2}>
                    {name}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        </View>
      ) : (
        <Text className="text-xs text-court-muted">
          No Up-Next match queued. Generate one when 4+ players are waiting.
        </Text>
      )}

      {isQm ? (
        <View className="gap-2.5">
          <View className="flex-row flex-wrap gap-2">
            <AppButton
              className="min-w-[140px] flex-1"
              variant="secondary"
              loading={isPending("generate")}
              loadingText="Generating..."
              onPress={() =>
                void runAction("generate", () =>
                  apiFetch(`/rooms/${roomId}/queue/generate`, {
                    method: "POST",
                    body: JSON.stringify({}),
                  }),
                )
              }
            >
              Generate Match
            </AppButton>
            {onManualQueue ? (
              <AppButton size="sm" variant="secondary" onPress={onManualQueue}>
                Manual
              </AppButton>
            ) : null}
            {firstUpNext ? (
              <>
                {onOverride ? (
                  <AppButton size="sm" variant="secondary" onPress={onOverride}>
                    <View className="flex-row items-center gap-1.5">
                      <Pencil size={12} color={colors.muted} />
                      <Text className={`text-xs font-bold ${appButtonTextClass.secondary}`}>
                        Override
                      </Text>
                    </View>
                  </AppButton>
                ) : null}
                <HoldToConfirmButton
                  size="sm"
                  variant="destructive"
                  label="Hold to Cancel"
                  holdLabel="Canceling..."
                  loading={isPending("cancel")}
                  loadingText="Canceling..."
                  onConfirm={() =>
                    void runAction("cancel", () =>
                      apiFetch(`/rooms/${roomId}/queue/up-next/${firstUpNext.id}`, {
                        method: "DELETE",
                      }),
                    )
                  }
                />
              </>
            ) : null}
          </View>

          {firstUpNext && idleCourt ? (
            <View className="gap-2">
              {requireCourtCheckIn ? (
                <>
                  <AppButton
                    loading={isPending("upnext-call")}
                    loadingText="Calling..."
                    onPress={() =>
                      void runAction("upnext-call", () =>
                        apiFetch(`/rooms/${roomId}/courts/${idleCourt.id}/call`, {
                          method: "POST",
                          body: JSON.stringify({ matchId: firstUpNext.id }),
                        }),
                      )
                    }
                  >
                    <Text className={`text-sm font-bold ${appButtonTextClass.primary}`}>
                      Call to {idleCourt.label} · Check In →
                    </Text>
                  </AppButton>
                  <AppButton
                    variant="secondary"
                    loading={isPending("upnext-launch")}
                    loadingText="Launching..."
                    onPress={() =>
                      void runAction("upnext-launch", () =>
                        apiFetch(`/rooms/${roomId}/courts/${idleCourt.id}/launch`, {
                          method: "POST",
                          body: JSON.stringify({ matchId: firstUpNext.id }),
                        }),
                      )
                    }
                  >
                    Instant Launch to {idleCourt.label}
                  </AppButton>
                </>
              ) : (
                <AppButton
                  loading={isPending("upnext-launch")}
                  loadingText="Launching..."
                  onPress={() =>
                    void runAction("upnext-launch", () =>
                      apiFetch(`/rooms/${roomId}/courts/${idleCourt.id}/launch`, {
                        method: "POST",
                        body: JSON.stringify({ matchId: firstUpNext.id }),
                      }),
                    )
                  }
                >
                  <Text className={`text-sm font-bold ${appButtonTextClass.primary}`}>
                    Launch to {idleCourt.label} →
                  </Text>
                </AppButton>
              )}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
