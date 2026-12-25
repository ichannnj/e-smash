import type { ReactNode } from "react";
import { Text, View } from "react-native";

interface EmptyStateProps {
  message: string;
  children?: ReactNode;
}

export function EmptyState({ message, children }: EmptyStateProps) {
  return (
    <View className="items-center gap-3.5 rounded-2xl border border-dashed border-court-border bg-court-surface/40 px-6 py-8">
      <Text className="max-w-sm text-center text-sm leading-relaxed text-court-muted">
        {message}
      </Text>
      {children}
    </View>
  );
}
