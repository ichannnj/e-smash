import { create } from "zustand";
import type { RoomSnapshot } from "@esmash/shared";

interface RoomState {
  snapshot: RoomSnapshot | null;
  isConnected: boolean;
  setSnapshot: (snapshot: RoomSnapshot | null) => void;
  setConnected: (connected: boolean) => void;
}

export const useRoomStore = create<RoomState>((set) => ({
  snapshot: null,
  isConnected: false,
  setSnapshot: (snapshot) => set({ snapshot }),
  setConnected: (isConnected) => set({ isConnected }),
}));
