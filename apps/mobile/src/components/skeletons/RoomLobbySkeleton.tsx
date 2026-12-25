import { View } from "react-native";
import { Skeleton } from "../ui/Skeleton";

export function RoomLobbySkeleton() {
  return (
    <View className="mx-auto w-full max-w-md gap-6 md:max-w-6xl">
      <View className="gap-3">
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-2">
            <Skeleton className="h-9 w-24 rounded-xl" />
            <Skeleton className="h-3 w-24" />
          </View>
          <Skeleton className="h-6 w-20 rounded-md" />
        </View>
        <View className="gap-3 md:flex-row md:items-center md:justify-between">
          <Skeleton className="h-8 w-48" />
          <View className="flex-row gap-2">
            <Skeleton className="h-10 w-24 rounded-xl" />
            <Skeleton className="h-10 w-24 rounded-xl" />
            <Skeleton className="h-10 w-20 rounded-xl" />
          </View>
        </View>
      </View>

      <View className="gap-6 lg:flex-row lg:items-start lg:gap-8">
        <View className="gap-6 lg:flex-[1.35]">
          <View className="gap-2.5">
            <View className="flex-row justify-between">
              <Skeleton className="h-6 w-20" />
              <Skeleton className="h-4 w-32" />
            </View>
            <View className="flex-row flex-wrap gap-3">
              {[0, 1, 2].map((item) => (
                <View
                  key={item}
                  className="w-[48%] gap-3 rounded-2xl border border-court-border bg-court-surface p-3.5 xl:w-[31.8%]"
                >
                  <View className="flex-row justify-between">
                    <Skeleton className="h-4 w-16" />
                    <Skeleton className="h-5 w-12 rounded" />
                  </View>
                  <Skeleton className="h-3 w-full" />
                  <Skeleton className="h-10 w-full rounded-xl" />
                </View>
              ))}
            </View>
          </View>
          <View className="gap-3 rounded-2xl border border-court-border-green bg-court-surface-green p-4">
            <Skeleton className="h-3 w-36" />
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-12 w-full rounded-xl" />
          </View>
        </View>
        <View className="gap-2.5 lg:flex-1">
          <View className="flex-row justify-between">
            <Skeleton className="h-6 w-32" />
            <Skeleton className="h-4 w-20" />
          </View>
          {[0, 1, 2, 3].map((item) => (
            <View
              key={item}
              className="flex-row items-center justify-between rounded-2xl border border-court-border bg-court-surface px-3.5 py-3"
            >
              <View className="flex-row items-center gap-3">
                <Skeleton className="h-9 w-9 rounded-full" />
                <View className="gap-1.5">
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="h-3 w-16" />
                </View>
              </View>
              <Skeleton className="h-6 w-16 rounded-md" />
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}
