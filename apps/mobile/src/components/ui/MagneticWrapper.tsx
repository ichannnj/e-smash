import { useEffect, useState, type ReactNode } from "react";
import { Platform, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";

interface RectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface MediaQueryLike {
  matches: boolean;
  addEventListener?: (type: string, listener: (e: { matches: boolean }) => void) => void;
  removeEventListener?: (type: string, listener: (e: { matches: boolean }) => void) => void;
}

export interface MagneticWrapperProps {
  children: ReactNode;
  enabled?: boolean;
  maxOffsetPx?: number;
  className?: string;
}

const SPRING_CONFIG = { duration: 250, dampingRatio: 0.75 };

export function MagneticWrapper({
  children,
  enabled = true,
  maxOffsetPx = 5,
  className = "",
}: MagneticWrapperProps) {
  const reduced = useReducedMotion();
  const [finePointer, setFinePointer] = useState(false);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);

  useEffect(() => {
    const win = (globalThis as { window?: { matchMedia?: (q: string) => MediaQueryLike } }).window;
    if (Platform.OS !== "web" || !win?.matchMedia) {
      return;
    }
    const mq = win.matchMedia("(pointer: fine)");
    setFinePointer(mq.matches);
    const onChange = (e: { matches: boolean }) => setFinePointer(e.matches);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);

  const active = enabled && Platform.OS === "web" && finePointer && !reduced;

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value }, { translateY: ty.value }],
  }));

  if (!active) {
    return <View className={className}>{children}</View>;
  }

  const pointerHandlers = {
    onPointerMove: (e: {
      clientX?: number;
      clientY?: number;
      currentTarget?: { getBoundingClientRect?: () => RectLike };
    }) => {
      const rect = e.currentTarget?.getBoundingClientRect?.();
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const nx = Math.max(-1, Math.min(1, ((e.clientX ?? cx) - cx) / (rect.width / 2)));
      const ny = Math.max(-1, Math.min(1, ((e.clientY ?? cy) - cy) / (rect.height / 2)));
      tx.value = nx * maxOffsetPx;
      ty.value = ny * maxOffsetPx;
    },
    onPointerLeave: () => {
      tx.value = withSpring(0, SPRING_CONFIG);
      ty.value = withSpring(0, SPRING_CONFIG);
    },
  };

  return (
    <Animated.View
      style={animatedStyle}
      className={className}
      {...(pointerHandlers as Record<string, unknown>)}
    >
      {children}
    </Animated.View>
  );
}
