import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Check, ChevronLeft, Copy, Plus, Settings } from "lucide-react-native";
import type { ParticipantRole, RoomParticipantView, RoomSnapshot } from "@esmash/shared";
import { apiFetch } from "../../lib/api";
import { copyToClipboard } from "../../lib/clipboard";
import { hapticSuccess } from "../../lib/haptics";
import { AppButton, appButtonTextClass } from "../ui/AppButton";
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
  const [copyFeedback, setCopyFeedback] = useState<"idle" | "copied" | "failed">("idle");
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
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-2">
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
            className="min-h-[44px] min-w-[44px] items-center justify-center rounded-xl active:bg-[#0F1623]"
          >
            <ChevronLeft size={20} color="#F8FAFC" />
          </Pressable>
          <Text className="text-[11px] font-bold uppercase tracking-widest text-[#A3E635]">
            Room Lobby
          </Text>
        </View>
        <View className="flex-row items-center gap-2">
          <View className="flex-row items-center gap-1.5 rounded-md bg-[#243B1B] px-2.5 py-1">
            <View
              className={`h-1.5 w-1.5 rounded-full ${isLive ? "bg-[#10B981]" : "bg-[#F87171]"}`}
            />
            <Text className="text-[10px] font-bold uppercase text-[#A3E635]">
              {CONNECTION_LABEL[connectionStatus]}
            </Text>
          </View>
          {myParticipant ? (
            <View className="rounded-md bg-[#0E2439] px-2.5 py-1">
              <Text className="text-[10px] font-bold uppercase text-[#38BDF8]">
                {roleLabel(myParticipant.role)}
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      <View className="gap-3 md:flex-row md:items-center md:justify-between">
        <Text className="text-2xl font-black tracking-tight text-white md:text-3xl">
          {snapshot?.name ?? "Room"}
        </Text>

        <View className="flex-row items-center justify-between gap-4">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={code === "---" ? "Copy room code" : `Copy room code ${code}`}
            accessibilityHint="Copies the room join code to your clipboard"
            disabled={!snapshot?.code}
            onPress={() => void handleCopy()}
            className="min-h-[44px] min-w-[44px] flex-row items-center gap-2 rounded-xl border border-[#1E293B] bg-[#0E2439] px-3 py-1.5 active:bg-[#131D2E]"
          >
            <Text className="text-xs font-bold tracking-widest text-[#38BDF8]">{code}</Text>
            {copyFeedback === "copied" ? (
              <Check size={14} color="#10B981" />
            ) : (
              <Copy size={14} color="#38BDF8" />
            )}
            {copyFeedback === "copied" ? (
              <Text
                accessibilityLiveRegion="polite"
                className="text-[10px] font-bold uppercase text-[#10B981]"
              >
                Copied
              </Text>
            ) : copyFeedback === "failed" ? (
              <Text
                accessibilityLiveRegion="polite"
                className="text-[10px] font-bold uppercase text-[#F87171]"
              >
                Copy failed
              </Text>
            ) : null}
          </Pressable>

          {isQm ? (
            <View className="flex-row flex-wrap items-center gap-2">
              <AppButton
                size="sm"
                variant="secondary"
                disabled={anyPending}
                onPress={onOpenSettings}
              >
                <View className="flex-row items-center gap-1">
                  <Settings size={13} color="#94A3B8" />
                  <Text className={`text-xs font-bold ${appButtonTextClass.secondary}`}>
                    Settings
                  </Text>
                </View>
              </AppButton>
              <AppButton
                size="sm"
                variant="secondary"
                loading={isPending("toggle-type")}
                loadingText="Updating..."
                disabled={anyPending && !isPending("toggle-type")}
                onPress={() =>
                  void runAction("toggle-type", () =>
                    apiFetch(`/rooms/${roomId}`, {
                      method: "PATCH",
                      body: JSON.stringify({
                        preferredType:
                          snapshot?.preferredType === "DOUBLES" ? "SINGLES" : "DOUBLES",
                      }),
                    }),
                  )
                }
              >
                {snapshot?.preferredType === "DOUBLES" ? "2v2 Doubles" : "1v1 Singles"}
              </AppButton>
              <AppButton
                size="sm"
                variant="secondary"
                loading={isPending("add-court")}
                loadingText="Adding..."
                disabled={anyPending && !isPending("add-court")}
                onPress={() =>
                  void runAction("add-court", () =>
                    apiFetch(`/rooms/${roomId}/courts`, {
                      method: "POST",
                      body: JSON.stringify({}),
                    }),
                  )
                }
              >
                <View className="flex-row items-center gap-1">
                  <Plus size={13} color="#F8FAFC" />
                  <Text className={`text-xs font-bold ${appButtonTextClass.secondary}`}>
                    Add Court
                  </Text>
                </View>
              </AppButton>
              <AppButton
                size="sm"
                variant="destructive"
                loading={isPending("end")}
                loadingText="Ending..."
                disabled={anyPending && !isPending("end")}
                onPress={() =>
                  void runAction("end", () => apiFetch(`/rooms/${roomId}/end`, { method: "POST" }))
                }
              >
                End
              </AppButton>
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}
