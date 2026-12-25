import * as Clipboard from "expo-clipboard";
import { Platform } from "react-native";

interface ClipboardNavigator {
  clipboard?: {
    writeText?: (text: string) => Promise<void>;
  };
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    const copied = await Clipboard.setStringAsync(text);
    if (copied) return true;
  } catch {
    // Fall through to the Web Clipboard API when the native module is unavailable.
  }

  if (Platform.OS !== "web") return false;

  const navigator = (globalThis as { navigator?: ClipboardNavigator }).navigator;
  if (!navigator?.clipboard?.writeText) return false;

  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
