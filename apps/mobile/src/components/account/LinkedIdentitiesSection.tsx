import type { UserIdentity } from "@supabase/supabase-js";
import { Text, View } from "react-native";
import { AppButton } from "../ui/AppButton";

interface LinkedIdentitiesSectionProps {
  identities: UserIdentity[];
  anyPending: boolean;
  isPending: (key: string) => boolean;
  onLinkGoogle: () => void;
  onUnlink: (identity: UserIdentity) => void;
}

export function LinkedIdentitiesSection({
  identities,
  anyPending,
  isPending,
  onLinkGoogle,
  onUnlink,
}: LinkedIdentitiesSectionProps) {
  return (
    <View className="rounded-2xl border border-court-border bg-court-surface p-5 gap-3">
      <Text accessibilityRole="header" className="text-base font-bold text-court-ink">
        Linked Sign-In Methods
      </Text>
      {identities.map((identity) => (
        <View
          key={identity.id}
          className="flex-row items-center justify-between rounded-xl bg-court-bg px-3 py-2.5"
        >
          <Text className="text-sm font-medium capitalize text-court-ink">{identity.provider}</Text>
          <AppButton
            size="sm"
            variant="destructive"
            loading={isPending(`unlink:${identity.id}`)}
            loadingText="Unlinking..."
            disabled={anyPending && !isPending(`unlink:${identity.id}`)}
            onPress={() => onUnlink(identity)}
          >
            Unlink
          </AppButton>
        </View>
      ))}
      <AppButton
        variant="secondary"
        loading={isPending("link-google")}
        loadingText="Linking..."
        disabled={anyPending && !isPending("link-google")}
        onPress={onLinkGoogle}
      >
        Link Google Account
      </AppButton>
    </View>
  );
}
