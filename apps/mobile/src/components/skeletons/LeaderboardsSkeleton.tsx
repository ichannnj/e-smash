import { View } from "react-native";
import { Skeleton } from "../ui/Skeleton";

export function LeaderboardsSkeleton() {
  return (
    <View className="gap-6">
      <View className="gap-4 md:flex-row md:items-end md:justify-between">
        <View className="gap-2">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-4 w-52" />
        </View>
        <Skeleton className="h-12 w-full rounded-2xl md:w-[400px]" />
      </View>
      <Skeleton className="h-12 w-full rounded-xl" />
      <View className="flex-row items-end gap-2.5 md:gap-4">
        {[0, 1, 2].map((item) => (
          <View
            key={item}
            className={`flex-1 items-center gap-2 rounded-2xl border border-court-border bg-court-surface p-4 ${
              item === 1 ? "py-7" : ""
            }`}
          >
            <Skeleton className="h-4 w-8" />
            <Skeleton className="h-12 w-12 rounded-full" />
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-3 w-16" />
          </View>
        ))}
      </View>
      <View className="gap-2.5">
        {[0, 1, 2, 3].map((item) => (
          <View
            key={item}
            className="flex-row items-center justify-between rounded-2xl border border-court-border bg-court-surface px-4 py-3"
          >
            <View className="flex-row items-center gap-3">
              <Skeleton className="h-4 w-6" />
              <Skeleton className="h-8 w-8 rounded-full" />
              <Skeleton className="h-4 w-28" />
            </View>
            <Skeleton className="h-4 w-20" />
          </View>
        ))}
      </View>
    </View>
  );
}
