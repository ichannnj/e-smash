import { Text, View } from "react-native";
import { AppButton } from "./AppButton";

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry: () => void;
  retrying?: boolean;
}

export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export function ErrorState({
  title = "Something went wrong",
  message,
  onRetry,
  retrying = false,
}: ErrorStateProps) {
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      className="gap-3 rounded-2xl border border-court-danger-border bg-court-danger-surface p-4"
    >
      <View className="gap-1">
        <Text className="text-base font-bold text-court-ink">{title}</Text>
        <Text className="text-sm text-court-danger">{message}</Text>
      </View>
      <AppButton
        size="sm"
        variant="secondary"
        loading={retrying}
        loadingText="Retrying..."
        className="self-start"
        onPress={onRetry}
      >
        Retry
      </AppButton>
    </View>
  );
}
