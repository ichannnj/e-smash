import { useEffect } from "react";
import { Platform } from "react-native";

type KeyDownListener = (event: { key?: string; preventDefault?: () => void }) => void;

type GlobalDocument = {
  addEventListener?: (type: string, listener: KeyDownListener) => void;
  removeEventListener?: (type: string, listener: KeyDownListener) => void;
};

/**
 * Registers a Web-only `keydown` listener for the `Escape` key while `enabled` is true.
 */
export function useEscapeKey(enabled: boolean, onEscape: () => void): void {
  useEffect(() => {
    if (!enabled || Platform.OS !== "web") return;
    const doc = (globalThis as { document?: GlobalDocument }).document;
    if (!doc?.addEventListener || !doc?.removeEventListener) return;

    const handleKeyDown: KeyDownListener = (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault?.();
      onEscape();
    };

    doc.addEventListener("keydown", handleKeyDown);
    return () => {
      doc.removeEventListener?.("keydown", handleKeyDown);
    };
  }, [enabled, onEscape]);
}
