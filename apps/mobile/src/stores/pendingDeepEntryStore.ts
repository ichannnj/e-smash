import { create } from "zustand";

export interface PendingDeepEntry {
  kind: "join" | "club";
  code: string;
}

export function normalizeEntryCode(value: unknown): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== "string") return null;
  const normalized = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  return normalized.length >= 4 && normalized.length <= 12 ? normalized : null;
}

export function parseDeepEntryParams(params: {
  join?: unknown;
  club?: unknown;
}): PendingDeepEntry | null {
  const joinCode = normalizeEntryCode(params.join);
  if (joinCode) return { kind: "join", code: joinCode };
  const clubCode = normalizeEntryCode(params.club);
  if (clubCode) return { kind: "club", code: clubCode };
  return null;
}

interface PendingDeepEntryState {
  pending: PendingDeepEntry | null;
  captureFromParams: (params: { join?: unknown; club?: unknown }) => void;
  consume: () => PendingDeepEntry | null;
  clear: () => void;
}

export const usePendingDeepEntryStore = create<PendingDeepEntryState>((set, get) => ({
  pending: null,
  captureFromParams: (params) => {
    const parsed = parseDeepEntryParams(params);
    if (parsed) {
      set({ pending: parsed });
    }
  },
  consume: () => {
    const current = get().pending;
    if (current) {
      set({ pending: null });
    }
    return current;
  },
  clear: () => set({ pending: null }),
}));
