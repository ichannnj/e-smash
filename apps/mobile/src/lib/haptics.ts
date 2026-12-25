import { Platform } from "react-native";
import * as Haptics from "expo-haptics";

function supported() {
  return Platform.OS !== "web";
}

export async function hapticImpact(
  style: Haptics.ImpactFeedbackStyle = Haptics.ImpactFeedbackStyle.Light,
) {
  if (!supported()) return;
  try {
    await Haptics.impactAsync(style);
  } catch {
    // Haptics are optional feedback and can be unavailable on some devices.
  }
}

export async function hapticMediumImpact() {
  await hapticImpact(Haptics.ImpactFeedbackStyle.Medium);
}

export async function hapticSelection() {
  if (!supported()) return;
  try {
    await Haptics.selectionAsync();
  } catch {
    // Ignore unsupported hardware.
  }
}

export async function hapticSuccess() {
  if (!supported()) return;
  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  } catch {
    // Ignore unsupported hardware.
  }
}

export async function hapticError() {
  if (!supported()) return;
  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
  } catch {
    // Ignore unsupported hardware.
  }
}

export async function hapticWarning() {
  if (!supported()) return;
  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  } catch {
    // Ignore unsupported hardware.
  }
}
