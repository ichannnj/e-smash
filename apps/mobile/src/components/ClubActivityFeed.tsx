import { Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import type { ClubActivityEntry } from "@esmash/shared";
import { apiFetch } from "../lib/api";
import { ErrorState, errorMessage } from "./ui/ErrorState";
import { ClubActivitySkeleton } from "./skeletons/ClubPanelSkeletons";

interface ClubActivityFeedProps {
  clubId: string;
}

export function ClubActivityFeed({ clubId }: ClubActivityFeedProps) {
  const activityQuery = useQuery({
    queryKey: ["club", clubId, "activity"],
    queryFn: () => apiFetch<ClubActivityEntry[]>(`/clubs/${clubId}/activity?limit=10`),
    enabled: Boolean(clubId),
  });

  const events = activityQuery.data ?? [];

  if (activityQuery.isPending) return <ClubActivitySkeleton />;

  return (
    <View className="gap-2">
      <Text accessibilityRole="header" className="text-sm font-bold text-court-ink">
        Session Activity
      </Text>
      {activityQuery.isError ? (
        <ErrorState
          title="Couldn't load activity"
          message={errorMessage(activityQuery.error, "Could not load activity feed")}
          retrying={activityQuery.isFetching}
          onRetry={() => void activityQuery.refetch()}
        />
      ) : events.length === 0 ? (
        <Text className="text-xs text-court-subtle">No club session activity yet.</Text>
      ) : (
        events.map((event) => (
          <View
            key={event.id}
            className="rounded-2xl border border-court-border bg-court-surface/50 p-3"
          >
            <View className="flex-row items-center justify-between gap-2">
              <Text className="flex-1 text-xs font-semibold text-court-ink">{event.summary}</Text>
              <Text className="text-[10px] uppercase tracking-wide text-court-subtle">
                {event.type === "SESSION_CREATED"
                  ? "Created"
                  : event.type === "SESSION_STARTED"
                    ? "Started"
                    : "Ended"}
              </Text>
            </View>
            <Text className="mt-1 text-[10px] text-court-subtle">
              {new Date(event.occurredAt).toLocaleString()}
            </Text>
          </View>
        ))
      )}
    </View>
  );
}
