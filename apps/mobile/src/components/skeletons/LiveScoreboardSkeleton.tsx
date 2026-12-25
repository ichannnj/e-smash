import { View } from "react-native";
import { Skeleton } from "../ui/Skeleton";

export function LiveScoreboardSkeleton() {
  return (
    <View className="mx-auto w-full max-w-md gap-5 md:max-w-4xl md:gap-6">
      <View className="gap-2">
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-2">
            <Skeleton className="h-8 w-8 rounded-xl" />
            <Skeleton className="h-3 w-24" />
          </View>
          <Skeleton className="h-6 w-20 rounded-md" />
        </View>
        <View className="gap-2 md:flex-row md:items-baseline md:justify-between">
          <Skeleton className="h-9 w-48" />
          <Skeleton className="h-4 w-40" />
        </View>
      </View>
      <Skeleton className="h-[58px] w-full rounded-2xl" />
      <View className="flex-row gap-3 md:gap-6">
        {[0, 1].map((item) => (
          <View
            key={item}
            className="flex-1 gap-4 rounded-2xl border border-court-border bg-court-surface px-4 py-6 md:px-6 md:py-10"
          >
            <Skeleton className="h-3 w-14" />
            <Skeleton className="h-4 w-28" />
            <Skeleton className="my-4 h-16 w-20" />
            <Skeleton className="h-7 w-24 rounded-lg" />
            <Skeleton className="h-10 w-full rounded-xl" />
          </View>
        ))}
      </View>
      <Skeleton className="h-12 w-full rounded-2xl" />
      <View className="gap-2.5 md:flex-row">
        <Skeleton className="h-12 flex-1 rounded-2xl" />
        <Skeleton className="h-12 flex-1 rounded-2xl" />
      </View>
    </View>
  );
}
