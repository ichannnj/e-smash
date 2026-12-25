import { View } from "react-native";
import { Skeleton } from "../ui/Skeleton";

export function AuthLoadingSkeleton() {
  return (
    <View className="flex-1 justify-center gap-6 bg-court-bg px-5 py-12 md:px-8">
      <View className="mx-auto w-full max-w-md gap-5 rounded-3xl border border-court-border bg-court-surface p-6">
        <View className="gap-2">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-9 w-48" />
          <Skeleton className="h-3 w-36" />
        </View>
        <Skeleton className="h-12 w-full rounded-xl" />
        <Skeleton className="h-12 w-full rounded-xl" />
        <Skeleton className="h-12 w-full rounded-xl" />
        <Skeleton className="h-14 w-full rounded-xl" />
        <Skeleton className="h-12 w-full rounded-xl" />
      </View>
    </View>
  );
}
