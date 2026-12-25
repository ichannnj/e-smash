import { View } from "react-native";
import { Skeleton } from "../ui/Skeleton";

export function ClubsSkeleton() {
  return (
    <View className="mt-6 gap-4">
      <View className="flex-row items-center justify-between">
        <Skeleton className="h-6 w-20" />
        <Skeleton className="h-8 w-24 rounded-full" />
      </View>
      <View className="flex-row gap-2">
        <Skeleton className="h-12 flex-1 rounded-xl" />
        <Skeleton className="h-12 w-20 rounded-xl" />
      </View>
      <View className="gap-2">
        <Skeleton className="h-3 w-24" />
        {[0, 1].map((item) => (
          <View
            key={item}
            className="flex-row items-center justify-between rounded-2xl border border-court-border bg-court-surface p-3.5"
          >
            <View className="flex-1 gap-2">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-3 w-44" />
            </View>
            <Skeleton className="h-5 w-5 rounded-full" />
          </View>
        ))}
      </View>
    </View>
  );
}
