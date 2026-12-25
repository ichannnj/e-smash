import { create } from "zustand";
import type { RoomSnapshot } from "@esmash/shared";

export type RoomConnectionStatus =
  "connected" | "connecting" | "reconnecting" | "disconnected" | "failed";

export interface RoomConnectionOptions {
  attempt?: number;
  error?: string | null;
}

interface RoomState {
  snapshot: RoomSnapshot | null;
  activeRoomId: string | null;
  isConnected: boolean;
  connectionStatus: RoomConnectionStatus;
  reconnectAttempt: number;
  connectionError: string | null;
  setSnapshot: (snapshot: RoomSnapshot | null) => void;
  setActiveRoom: (roomId: string | null) => void;
  clearRoom: () => void;
  setConnected: (connected: boolean) => void;
  setConnectionState: (status: RoomConnectionStatus, options?: RoomConnectionOptions) => void;
}

const DEFAULT_CONNECTION = {
  snapshot: null,
  activeRoomId: null,
  isConnected: false,
  connectionStatus: "disconnected" as RoomConnectionStatus,
  reconnectAttempt: 0,
  connectionError: null,
};

export const useRoomStore = create<RoomState>((set) => ({
  ...DEFAULT_CONNECTION,
  setSnapshot: (snapshot) => set({ snapshot }),
  setActiveRoom: (activeRoomId) => set({ activeRoomId }),
  clearRoom: () => set({ ...DEFAULT_CONNECTION }),
  setConnected: (isConnected) =>
    set({
      isConnected,
      connectionStatus: isConnected ? "connected" : "disconnected",
      reconnectAttempt: 0,
      connectionError: isConnected ? null : "Live updates disconnected.",
    }),
  setConnectionState: (connectionStatus, options = {}) =>
    set({
      connectionStatus,
      isConnected: connectionStatus === "connected",
      reconnectAttempt: options.attempt ?? 0,
      connectionError: options.error ?? null,
    }),
}));
