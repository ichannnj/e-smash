import { View } from "react-native";
import { Skeleton } from "../ui/Skeleton";

export function BeatListSkeleton() {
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
      <View className="gap-2 rounded-2xl border border-court-border-green bg-court-surface-green p-4">
        <Skeleton className="h-3 w-28" />
        <View className="flex-row justify-between">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-5 w-16" />
        </View>
      </View>
      <View className="gap-3 md:flex-row md:flex-wrap">
        {[0, 1, 2, 3].map((item) => (
          <View
            key={item}
            className="gap-3.5 rounded-2xl border border-court-border bg-court-surface p-4 md:w-[49%]"
          >
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center gap-3">
                <Skeleton className="h-10 w-10 rounded-full" />
                <View className="gap-2">
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="h-4 w-16 rounded-md" />
                </View>
              </View>
              <Skeleton className="h-6 w-20" />
            </View>
            <Skeleton className="h-1.5 w-full rounded-full" />
            <Skeleton className="h-3 w-full" />
          </View>
        ))}
      </View>
    </View>
  );
}
