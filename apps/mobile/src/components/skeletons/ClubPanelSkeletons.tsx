import { View } from "react-native";
import { Skeleton } from "../ui/Skeleton";

export function ClubStatsSkeleton() {
  return (
    <View className="gap-5">
      {[0, 1].map((section) => (
        <View key={section} className="gap-2">
          <Skeleton className="h-5 w-36" />
          {[0, 1, 2].map((row) => (
            <View
              key={row}
              className="flex-row items-center justify-between rounded-2xl border border-court-border bg-court-surface p-3"
            >
              <View className="flex-row items-center gap-3">
                <Skeleton className="h-4 w-6" />
                <View className="gap-1.5">
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="h-3 w-32" />
                </View>
              </View>
              <Skeleton className="h-4 w-14" />
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

export function ClubActivitySkeleton() {
  return (
    <View className="gap-2">
      <Skeleton className="h-5 w-32" />
      {[0, 1, 2].map((item) => (
        <View
          key={item}
          className="gap-2 rounded-2xl border border-court-border bg-court-surface p-3"
        >
          <Skeleton className="h-4 w-4/5" />
          <Skeleton className="h-3 w-28" />
        </View>
      ))}
    </View>
  );
}

export function ClubRecapSkeleton() {
  return (
    <View className="gap-2">
      <Skeleton className="h-5 w-36" />
      <View className="flex-row gap-2">
        <Skeleton className="h-8 w-20 rounded-xl" />
        <Skeleton className="h-8 w-24 rounded-xl" />
      </View>
      <View className="gap-3 rounded-2xl border border-court-border bg-court-surface p-3.5">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-16 w-full rounded-xl" />
        <Skeleton className="h-10 w-full rounded-xl" />
      </View>
    </View>
  );
}
