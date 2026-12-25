import { Text, View } from "react-native";
import type { CourtView, MatchView } from "@esmash/shared";
import { apiFetch } from "../../lib/api";
import { AppButton } from "../ui/AppButton";

interface RoomCourtsGridProps {
  roomId: string;
  courts: CourtView[];
  firstUpNext: MatchView | null;
  isQm: boolean;
  isPending: (key: string) => boolean;
  anyPending: boolean;
  runAction: (key: string, fn: () => Promise<unknown>) => Promise<void>;
  onOpenMatch: (matchId: string) => void;
}

function teamLabel(match: MatchView, team: 1 | 2): string {
  const names = match.players
    .filter((p) => p.team === team)
    .map((p) => p.user?.displayName?.split(" ")[0] ?? "Guest");
  return names.join(" & ") || `Team ${team}`;
}

export function RoomCourtsGrid({
  roomId,
  courts,
  firstUpNext,
  isQm,
  isPending,
  anyPending,
  runAction,
  onOpenMatch,
}: RoomCourtsGridProps) {
  const liveCount = courts.filter((court) => Boolean(court.currentMatch)).length;

  return (
    <View className="gap-2.5">
      <View className="flex-row items-center justify-between">
        <Text accessibilityRole="header" className="text-lg font-extrabold text-white">
          Courts
        </Text>
        <Text className="text-[11px] font-bold uppercase tracking-wider text-court-primary">
          {liveCount} Live · {courts.length} Courts
        </Text>
      </View>

      <View className="flex-row flex-wrap gap-3">
        {courts.map((court) => {
          const active = court.currentMatch;
          const activeSet = active?.setsJson?.[active.setsJson.length - 1];
          return (
            <View
              key={court.id}
              className={`w-[48%] justify-between gap-3 rounded-2xl border p-3.5 xl:w-[31.8%] ${
                active
                  ? "border-court-border-green bg-court-surface-green"
                  : "border-dashed border-court-border bg-court-bg"
              }`}
            >
              <View className="flex-row items-center justify-between">
                <Text className="text-sm font-bold text-white">{court.label}</Text>
                <View
                  className={`rounded px-2 py-0.5 ${active ? "bg-court-surface-accent" : "bg-court-border"}`}
                >
                  <Text
                    className={`text-[10px] font-bold uppercase ${
                      active ? "text-court-accent" : "text-court-muted"
                    }`}
                  >
                    {active ? "LIVE" : "IDLE"}
                  </Text>
                </View>
              </View>

              {active ? (
                <View className="gap-2">
                  <Text className="text-[10px] font-bold uppercase tracking-wider text-court-muted">
                    {active.matchType} 2V2
                  </Text>
                  <View className="flex-row items-center justify-between">
                    <Text className="flex-1 text-xs font-semibold text-white" numberOfLines={2}>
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
                    <Text className="flex-1 text-xs font-semibold text-white" numberOfLines={2}>
                      {teamLabel(active, 2)}
                    </Text>
                    <Text
                      accessibilityLiveRegion="polite"
                      className="text-base font-black text-white"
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
  );
}
