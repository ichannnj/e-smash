import { View } from "react-native";
import { Skeleton } from "../ui/Skeleton";

export function ClubDetailSkeleton() {
  return (
    <View className="mt-4 gap-6">
      <View className="gap-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-3 w-56" />
      </View>
      <View className="gap-2">
        <View className="flex-row items-center justify-between">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-8 w-28 rounded-full" />
        </View>
        {[0, 1].map((item) => (
          <View
            key={item}
            className="flex-row items-center justify-between rounded-2xl border border-court-border bg-court-surface p-3.5"
          >
            <View className="gap-2">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3 w-36" />
            </View>
            <Skeleton className="h-9 w-28 rounded-xl" />
          </View>
        ))}
      </View>
      <View className="gap-5">
        {[0, 1].map((item) => (
          <View key={item} className="gap-2">
            <Skeleton className="h-5 w-36" />
            {[0, 1].map((row) => (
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
                <Skeleton className="h-4 w-16" />
              </View>
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}
