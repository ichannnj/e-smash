import { useEffect, useState } from "react";
import { Share, Text, View } from "react-native";
import { Check, Copy, Share2 } from "lucide-react-native";
import { copyToClipboard } from "../../lib/clipboard";
import { getAppHostLabel } from "../../lib/env";
import { hapticSuccess } from "../../lib/haptics";
import { useThemeColors } from "../../lib/theme";
import { QrCodeSvg } from "../share/QrCodeSvg";
import { AppButton, appButtonTextClass } from "./AppButton";
import { BottomSheetModal } from "./BottomSheetModal";

export interface InviteQrModalProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string | null;
  code: string;
  url: string;
}

export function InviteQrModal({
  visible,
  onClose,
  title,
  subtitle,
  code,
  url,
}: InviteQrModalProps) {
  const colors = useThemeColors();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!visible) setCopied(false);
  }, [visible]);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);

  const handleCopyLink = async () => {
    const ok = await copyToClipboard(url);
    if (ok) {
      setCopied(true);
      void hapticSuccess();
    }
  };

  const handleShareInvite = async () => {
    try {
      await Share.share({
        message: `Join ${subtitle || "ESmash"} with code ${code}: ${url}`,
        url,
      });
    } catch {
      // User dismissed share sheet.
    }
  };

  return (
    <BottomSheetModal visible={visible} onClose={onClose} eyebrow={getAppHostLabel()} title={title}>
      <View className="items-center gap-4">
        {subtitle ? (
          <Text className="text-center text-sm font-medium text-court-muted">{subtitle}</Text>
        ) : null}

        <View className="rounded-2xl border border-court-border bg-white p-3">
          <QrCodeSvg
            value={url}
            size={200}
            backgroundColor="#FFFFFF"
            foregroundColor="#080E12"
            quietZone={12}
          />
        </View>

        <View className="items-center gap-1">
          <Text className="text-[11px] font-bold uppercase tracking-[0.18em] text-court-subtle">
            Join Code
          </Text>
          <View className="rounded-xl border border-court-border bg-court-surface-info px-4 py-2">
            <Text className="text-xl font-black tracking-[0.22em] text-court-info">{code}</Text>
          </View>
        </View>

        <View className="mt-1 w-full flex-row gap-3">
          <AppButton variant="secondary" className="flex-1" onPress={() => void handleCopyLink()}>
            <View className="flex-row items-center gap-1.5">
              {copied ? (
                <Check size={16} color={colors.primary} />
              ) : (
                <Copy size={16} color={colors.ink} />
              )}
              <Text className={`text-sm font-bold ${appButtonTextClass.secondary}`}>
                {copied ? "Copied!" : "Copy Link"}
              </Text>
            </View>
          </AppButton>

          <AppButton variant="primary" className="flex-1" onPress={() => void handleShareInvite()}>
            <View className="flex-row items-center gap-1.5">
              <Share2 size={16} color={colors.onCta} />
              <Text className={`text-sm font-bold ${appButtonTextClass.primary}`}>
                Share Invite
              </Text>
            </View>
          </AppButton>
        </View>
      </View>
    </BottomSheetModal>
  );
}
