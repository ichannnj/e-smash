import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import {
  Check,
  ChevronLeft,
  Copy,
  MoreHorizontal,
  Plus,
  QrCode,
  Repeat,
  Settings,
} from "lucide-react-native";
import type { ParticipantRole, RoomParticipantView, RoomSnapshot } from "@esmash/shared";
import { apiFetch } from "../../lib/api";
import { copyToClipboard } from "../../lib/clipboard";
import { getRoomJoinUrl } from "../../lib/env";
import { hapticSuccess } from "../../lib/haptics";
import { useThemeColors } from "../../lib/theme";
import { AppButton } from "../ui/AppButton";
import { HoldToConfirmButton } from "../ui/HoldToConfirmButton";
import { InviteQrModal } from "../ui/InviteQrModal";
import { OriginAwareMenu } from "../ui/OriginAwareMenu";
import type { RoomConnectionStatus } from "../../stores/roomStore";

interface RoomHeaderProps {
  roomId: string;
  snapshot: RoomSnapshot | null;
  myParticipant?: RoomParticipantView;
  isQm: boolean;
  connectionStatus: RoomConnectionStatus;
  isPending: (key: string) => boolean;
  anyPending: boolean;
  runAction: (key: string, fn: () => Promise<unknown>) => Promise<void>;
  onSnapshot: (snapshot: RoomSnapshot) => void;
  onBack: () => void;
  onOpenSettings: () => void;
}

const CONNECTION_LABEL: Record<RoomConnectionStatus, string> = {
  connected: "LIVE",
  connecting: "CONNECTING",
  reconnecting: "RECONNECTING",
  disconnected: "OFFLINE",
  failed: "OFFLINE",
};

function roleLabel(role: ParticipantRole): string {
  return role.replace("_", " ");
}

export function RoomHeader({
  roomId,
  snapshot,
  myParticipant,
  isQm,
  connectionStatus,
  isPending,
  anyPending,
  runAction,
  onSnapshot,
  onBack,
  onOpenSettings,
}: RoomHeaderProps) {
  const colors = useThemeColors();
  const [copyFeedback, setCopyFeedback] = useState<"idle" | "copied" | "failed">("idle");
  const [qrOpen, setQrOpen] = useState(false);
  const code = snapshot?.code ?? "---";
  const isLive = connectionStatus === "connected";

  useEffect(() => {
    setCopyFeedback("idle");
  }, [snapshot?.code]);

  useEffect(() => {
    if (copyFeedback === "idle") return;
    const timeout = setTimeout(() => setCopyFeedback("idle"), 1800);
    return () => clearTimeout(timeout);
  }, [copyFeedback]);

  const handleCopy = async () => {
    if (!snapshot?.code) return;
    const copied = await copyToClipboard(snapshot.code);
    setCopyFeedback(copied ? "copied" : "failed");
    if (copied) void hapticSuccess();
  };

  return (
    <View className="gap-3">
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <View className="flex-row flex-wrap items-center gap-2">
          {snapshot && snapshot.status !== "ENDED" ? (
            !myParticipant || myParticipant.queueStatus === "LEFT" ? (
              <AppButton
                size="sm"
                loading={isPending("join-queue")}
                loadingText="Joining..."
                disabled={anyPending && !isPending("join-queue")}
                onPress={() =>
                  void runAction("join-queue", async () => {
                    const updated = await apiFetch<RoomSnapshot>("/rooms/join", {
                      method: "POST",
                      body: JSON.stringify({ joinCode: snapshot.code }),
                    });
                    onSnapshot(updated);
                  })
                }
              >
                {myParticipant?.queueStatus === "LEFT" ? "Rejoin Queue" : "Join Queue"}
              </AppButton>
            ) : (
              <AppButton
                size="sm"
                variant="destructive"
                loading={isPending("leave-queue")}
                loadingText="Leaving..."
                disabled={anyPending && !isPending("leave-queue")}
                onPress={() =>
                  void runAction("leave-queue", async () => {
                    const updated = await apiFetch<RoomSnapshot>(`/rooms/${roomId}/leave`, {
                      method: "POST",
                    });
                    onSnapshot(updated);
                  })
                }
              >
                Leave Queue
              </AppButton>
            )
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={onBack}
            className="min-h-[44px] min-w-[44px] items-center justify-center rounded-xl active:bg-court-surface"
          >
            <ChevronLeft size={20} color={colors.ink} />
          </Pressable>
          <Text className="text-[11px] font-bold uppercase tracking-widest text-court-accent">
            Room Lobby
          </Text>
        </View>
        <View className="flex-row flex-wrap items-center gap-2">
          <View className="flex-row items-center gap-1.5 rounded-md bg-court-surface-accent px-2.5 py-1">
            <View
              className={`h-1.5 w-1.5 rounded-full ${isLive ? "bg-court-primary" : "bg-court-danger"}`}
            />
            <Text
              accessibilityLiveRegion="polite"
              className="text-[10px] font-bold uppercase text-court-accent"
            >
              {CONNECTION_LABEL[connectionStatus]}
            </Text>
          </View>
          {myParticipant ? (
            <View className="rounded-md bg-court-surface-info px-2.5 py-1">
              <Text className="text-[10px] font-bold uppercase text-court-info">
                {roleLabel(myParticipant.role)}
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      <View className="gap-3 md:flex-row md:items-center md:justify-between">
        <Text
          accessibilityRole="header"
          className="text-2xl font-black tracking-tight text-court-ink md:text-3xl"
        >
          {snapshot?.name ?? "Room"}
        </Text>

        <View className="flex-row flex-wrap items-center justify-between gap-3">
          <View className="flex-row items-center gap-2">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={code === "---" ? "Copy room code" : `Copy room code ${code}`}
              accessibilityHint="Copies the room join code to your clipboard"
              disabled={!snapshot?.code}
              onPress={() => void handleCopy()}
              className="min-h-[44px] min-w-[44px] flex-row items-center gap-2 rounded-xl border border-court-border bg-court-surface-info px-3 py-1.5 active:bg-court-surface-pressed"
            >
              <Text className="text-xs font-bold tracking-widest text-court-info">{code}</Text>
              {copyFeedback === "copied" ? (
                <Check size={14} color={colors.primary} />
              ) : (
                <Copy size={14} color={colors.info} />
              )}
              {copyFeedback === "copied" ? (
                <Text
                  accessibilityLiveRegion="polite"
                  className="text-[10px] font-bold uppercase text-court-primary"
                >
                  Copied
                </Text>
              ) : copyFeedback === "failed" ? (
                <Text
                  accessibilityLiveRegion="polite"
                  className="text-[10px] font-bold uppercase text-court-danger"
                >
                  Copy failed
                </Text>
              ) : null}
            </Pressable>
            {snapshot?.code ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Show room QR code"
                accessibilityHint="Opens a scannable QR code to join this room"
                onPress={() => setQrOpen(true)}
                className="min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-court-border bg-court-surface active:bg-court-surface-pressed"
              >
                <QrCode size={18} color={colors.ink} />
              </Pressable>
            ) : null}
          </View>

          {isQm ? (
            <OriginAwareMenu
              triggerLabel="QM Actions"
              triggerAccessibilityLabel="Open Queue Master actions"
              triggerIcon={<MoreHorizontal size={16} color={colors.ink} />}
              disabled={anyPending}
              items={[
                {
                  id: "settings",
                  label: "Room Settings",
                  icon: <Settings size={15} color={colors.muted} />,
                  disabled: anyPending,
                  onPress: onOpenSettings,
                },
                {
                  id: "toggle-type",
                  label:
                    snapshot?.preferredType === "DOUBLES"
                      ? "Switch to 1v1 Singles"
                      : "Switch to 2v2 Doubles",
                  icon: <Repeat size={15} color={colors.muted} />,
                  disabled: anyPending && !isPending("toggle-type"),
                  onPress: () =>
                    void runAction("toggle-type", () =>
                      apiFetch(`/rooms/${roomId}`, {
                        method: "PATCH",
                        body: JSON.stringify({
                          preferredType:
                            snapshot?.preferredType === "DOUBLES" ? "SINGLES" : "DOUBLES",
                        }),
                      }),
                    ),
                },
                {
                  id: "add-court",
                  label: isPending("add-court") ? "Adding Court..." : "Add Court",
                  icon: <Plus size={15} color={colors.ink} />,
                  disabled: anyPending && !isPending("add-court"),
                  onPress: () =>
                    void runAction("add-court", () =>
                      apiFetch(`/rooms/${roomId}/courts`, {
                        method: "POST",
                        body: JSON.stringify({}),
                      }),
                    ),
                },
              ]}
              footer={
                <HoldToConfirmButton
                  size="sm"
                  variant="destructive"
                  label="Hold to End Room"
                  holdLabel="Ending..."
                  loading={isPending("end")}
                  loadingText="Ending..."
                  disabled={anyPending && !isPending("end")}
                  onConfirm={() =>
                    void runAction("end", () =>
                      apiFetch(`/rooms/${roomId}/end`, { method: "POST" }),
                    )
                  }
                />
              }
            />
          ) : null}
        </View>
      </View>

      {snapshot?.code ? (
        <InviteQrModal
          visible={qrOpen}
          onClose={() => setQrOpen(false)}
          title="Room QR Code"
          subtitle={snapshot.name}
          code={snapshot.code}
          url={getRoomJoinUrl(snapshot.code)}
        />
      ) : null}
    </View>
  );
}
