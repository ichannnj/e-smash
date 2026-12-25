import { useState } from "react";
import { Platform, Switch, Text, View } from "react-native";
import {
  getWebNotificationPermission,
  requestWebNotificationPermission,
} from "../../lib/alertService";
import { useThemeColors } from "../../lib/theme";
import { useAlertStore } from "../../stores/alertStore";
import { AppButton } from "../ui/AppButton";

function ToggleRow({
  label,
  description,
  value,
  onValueChange,
}: {
  label: string;
  description: string;
  value: boolean;
  onValueChange: (next: boolean) => void;
}) {
  const colors = useThemeColors();
  return (
    <View className="flex-row items-center justify-between gap-3">
      <View className="flex-1">
        <Text className="text-xs font-bold text-court-ink">{label}</Text>
        <Text className="text-[11px] text-court-muted">{description}</Text>
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: colors.border, true: colors.primary }}
        thumbColor={colors.isDark ? colors.ink : colors.surface}
      />
    </View>
  );
}

export function RoomAlertControls() {
  const soundEnabled = useAlertStore((state) => state.soundEnabled);
  const hapticsEnabled = useAlertStore((state) => state.hapticsEnabled);
  const notificationsEnabled = useAlertStore((state) => state.notificationsEnabled);
  const setSoundEnabled = useAlertStore((state) => state.setSoundEnabled);
  const setHapticsEnabled = useAlertStore((state) => state.setHapticsEnabled);
  const setNotificationsEnabled = useAlertStore((state) => state.setNotificationsEnabled);
  const [webPermission, setWebPermission] = useState(() => getWebNotificationPermission());

  const handleRequestWeb = async () => {
    const permission = await requestWebNotificationPermission();
    setWebPermission(permission);
  };

  return (
    <View className="gap-3 rounded-2xl border border-court-border bg-court-surface p-4">
      <Text className="text-[11px] font-bold uppercase tracking-widest text-court-accent">
        Court Alerts
      </Text>
      <ToggleRow
        label="Chime Sound"
        description="Play a chime for Court Call and match alerts."
        value={soundEnabled}
        onValueChange={setSoundEnabled}
      />
      {Platform.OS !== "web" ? (
        <ToggleRow
          label="Haptics"
          description="Vibrate on Court Call and match alerts."
          value={hapticsEnabled}
          onValueChange={setHapticsEnabled}
        />
      ) : null}
      <ToggleRow
        label="Background Notifications"
        description="Notify you when the app is backgrounded or closed."
        value={notificationsEnabled}
        onValueChange={setNotificationsEnabled}
      />
      {Platform.OS === "web" ? (
        <View className="gap-1.5">
          <Text className="text-[11px] text-court-muted">
            {webPermission === "granted"
              ? "Browser notifications are enabled."
              : webPermission === "unsupported"
                ? "Browser notifications are unavailable here (iOS Safari requires adding ESmash to Home Screen). Title fallback is used."
                : webPermission === "denied"
                  ? "Browser notifications are blocked in site settings."
                  : "Allow browser notifications to get alerts while this tab is hidden."}
          </Text>
          {webPermission !== "granted" && webPermission !== "unsupported" ? (
            <AppButton size="sm" variant="secondary" onPress={() => void handleRequestWeb()}>
              Enable Browser Notifications
            </AppButton>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
