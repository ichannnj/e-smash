import { useEffect } from "react";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAlertStore, type AlertBanner } from "../../stores/alertStore";

const KIND_STYLES: Record<AlertBanner["kind"], { box: string; title: string; body: string }> = {
  near_end: {
    box: "border-court-warning-border bg-court-warning-surface",
    title: "text-court-warning",
    body: "text-court-warning",
  },
  match_started: {
    box: "border-court-border-green bg-court-surface-green",
    title: "text-court-primary",
    body: "text-court-muted",
  },
  court_freed: {
    box: "border-court-border bg-court-surface-info",
    title: "text-court-info",
    body: "text-court-muted",
  },
  finished: {
    box: "border-court-border bg-court-surface",
    title: "text-court-ink",
    body: "text-court-muted",
  },
  court_call_expired: {
    box: "border-court-danger-border bg-court-danger-surface",
    title: "text-court-danger",
    body: "text-court-danger",
  },
};

function AlertBannerCard({ banner }: { banner: AlertBanner }) {
  const styles = KIND_STYLES[banner.kind];
  const dismissBanner = useAlertStore((state) => state.dismissBanner);

  useEffect(() => {
    const timeout = setTimeout(() => dismissBanner(banner.id), 7000);
    return () => clearTimeout(timeout);
  }, [banner.id, dismissBanner]);

  return (
    <Pressable
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      accessibilityLabel={`${banner.title}. ${banner.body ?? ""}`}
      onPress={() => dismissBanner(banner.id)}
      className={`rounded-2xl border px-4 py-3 shadow-lg active:opacity-90 ${styles.box}`}
    >
      <Text className={`text-sm font-bold ${styles.title}`}>{banner.title}</Text>
      {banner.body ? <Text className={`mt-0.5 text-xs ${styles.body}`}>{banner.body}</Text> : null}
    </Pressable>
  );
}

export function AlertBannerStack() {
  const banners = useAlertStore((state) => state.banners);
  const insets = useSafeAreaInsets();
  if (banners.length === 0) return null;

  return (
    <View
      pointerEvents="box-none"
      className="absolute left-0 right-0 top-0 z-50 px-4"
      style={{ paddingTop: Math.max(insets.top, 12) + 8 }}
    >
      <View className="mx-auto w-full max-w-md gap-2">
        {banners.slice(-3).map((banner) => (
          <AlertBannerCard key={banner.id} banner={banner} />
        ))}
      </View>
    </View>
  );
}
