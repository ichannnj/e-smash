import type { ReactNode } from "react";
import { Text, View } from "react-native";

interface EmptyStateProps {
  message: string;
  children?: ReactNode;
}

export function EmptyState({ message, children }: EmptyStateProps) {
  return (
    <View className="items-center gap-3 rounded-2xl border border-dashed border-court-border p-8">
      <Text className="text-center text-sm text-court-muted">{message}</Text>
      {children}
    </View>
  );
}
