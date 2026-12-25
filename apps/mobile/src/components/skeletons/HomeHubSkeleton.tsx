import { View } from "react-native";
import { ClubsSkeleton } from "./ClubsSkeleton";
import { Skeleton } from "../ui/Skeleton";

export function HomeHubSkeleton() {
  return (
    <View className="mx-auto w-full max-w-md gap-6 md:max-w-6xl">
      <View className="gap-3 md:flex-row md:items-center md:justify-between">
        <View className="flex-row items-center gap-3.5">
          <Skeleton className="h-14 w-14 rounded-full" />
          <View className="gap-2">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-8 w-44" />
            <Skeleton className="h-3 w-24" />
          </View>
        </View>
        <Skeleton className="hidden h-12 w-44 rounded-xl md:flex" />
      </View>

      <View className="gap-5 lg:flex-row lg:items-start lg:gap-8">
        <View className="gap-4 lg:w-[380px]">
          <View className="gap-4 rounded-[20px] border border-court-border-green bg-court-surface-green p-5">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-8 w-40" />
            <Skeleton className="h-12 w-full rounded-xl" />
            <Skeleton className="h-14 w-full rounded-xl" />
          </View>
          <Skeleton className="h-12 w-full rounded-xl" />
        </View>

        <View className="gap-3.5 lg:flex-1">
          <Skeleton className="h-7 w-56" />
          <View className="gap-3.5 md:flex-row md:flex-wrap">
            {[0, 1].map((item) => (
              <View
                key={item}
                className="gap-4 rounded-[18px] border border-court-border bg-court-surface p-5 md:w-[48.5%]"
              >
                <View className="flex-row justify-between">
                  <Skeleton className="h-6 w-20 rounded-md" />
                  <Skeleton className="h-6 w-16 rounded-md" />
                </View>
                <Skeleton className="h-5 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
                <Skeleton className="h-px w-full" />
                <Skeleton className="h-4 w-full" />
              </View>
            ))}
          </View>
          <Skeleton className="mx-auto mt-2 h-4 w-64" />
          <ClubsSkeleton />
        </View>
      </View>
    </View>
  );
}
