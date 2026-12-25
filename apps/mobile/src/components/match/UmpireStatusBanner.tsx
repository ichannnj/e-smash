import { Text, View } from "react-native";
import { Lock } from "lucide-react-native";
import { AppButton, appButtonTextClass } from "../ui/AppButton";

export interface UmpireStatusBannerProps {
  isUmpire: boolean;
  claiming: boolean;
  claimDisabled: boolean;
  onClaim: () => void;
}

export function UmpireStatusBanner({
  isUmpire,
  claiming,
  claimDisabled,
  onClaim,
}: UmpireStatusBannerProps) {
  if (isUmpire) {
    return (
      <View className="flex-row items-center justify-between rounded-2xl border border-[#1E293B] bg-[#0F1623] px-4 py-3.5">
        <View className="flex-row items-center gap-2.5">
          <Lock size={15} color="#38BDF8" />
          <Text className="text-xs font-bold text-white">Umpire: You · Locked</Text>
        </View>
        <Text className="text-[10px] font-bold uppercase tracking-wider text-[#38BDF8]">
          Exclusive
        </Text>
      </View>
    );
  }

  return (
    <View className="gap-2.5">
      <AppButton
        variant="secondary"
        loading={claiming}
        loadingText="Claiming..."
        disabled={claimDisabled}
        onPress={onClaim}
      >
        <View className="flex-row items-center gap-2">
          <Lock size={15} color="#F59E0B" />
          <Text className={`text-xs font-bold ${appButtonTextClass.secondary}`}>
            Tap to Claim Umpire Lock
          </Text>
        </View>
      </AppButton>
      <View className="flex-row items-center justify-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#0F1623] px-3 py-2">
        <Lock size={12} color="#8E9BB0" />
        <Text className="text-[11px] font-semibold uppercase tracking-wider text-[#8E9BB0]">
          Spectator mode · Scoreboard is read-only
        </Text>
      </View>
    </View>
  );
}
