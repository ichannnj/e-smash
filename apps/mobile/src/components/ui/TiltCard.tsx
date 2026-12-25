import { useCallback, type ReactNode } from "react";
import { Platform, View, type LayoutChangeEvent } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";

export interface TiltCardProps {
  children: ReactNode;
  maxAngleDeg?: number;
  className?: string;
}

const SPRING_CONFIG = { duration: 350, dampingRatio: 0.8 };

function clamp(value: number, min: number, max: number): number {
  "worklet";
  return Math.min(max, Math.max(min, value));
}

export function TiltCard({ children, maxAngleDeg = 8, className = "" }: TiltCardProps) {
  const reduced = useReducedMotion();
  const rotateX = useSharedValue(0);
  const rotateY = useSharedValue(0);
  const size = useSharedValue({ w: 280, h: 420 });

  const handleLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const { width, height } = event.nativeEvent.layout;
      if (width > 0 && height > 0) {
        size.value = { w: width, h: height };
      }
    },
    [size],
  );

  const pan = Gesture.Pan()
    .enabled(!reduced && Platform.OS !== "web")
    .onUpdate((event) => {
      const nx = clamp((event.x / size.value.w - 0.5) * 2, -1, 1);
      const ny = clamp((event.y / size.value.h - 0.5) * 2, -1, 1);
      rotateY.value = nx * maxAngleDeg;
      rotateX.value = -ny * maxAngleDeg;
    })
    .onFinalize(() => {
      rotateX.value = withSpring(0, SPRING_CONFIG);
      rotateY.value = withSpring(0, SPRING_CONFIG);
    });

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 900 },
      { rotateX: `${rotateX.value}deg` },
      { rotateY: `${rotateY.value}deg` },
    ],
  }));

  const webPointerHandlers =
    Platform.OS === "web" && !reduced
      ? {
          onPointerMove: (e: {
            nativeEvent: { offsetX?: number; offsetY?: number };
            currentTarget?: { getBoundingClientRect?: () => { width: number; height: number } };
          }) => {
            const rect = e.currentTarget?.getBoundingClientRect?.();
            const w = rect?.width || size.value.w;
            const h = rect?.height || size.value.h;
            const ox = e.nativeEvent.offsetX ?? w / 2;
            const oy = e.nativeEvent.offsetY ?? h / 2;
            const nx = clamp((ox / w - 0.5) * 2, -1, 1);
            const ny = clamp((oy / h - 0.5) * 2, -1, 1);
            rotateY.value = nx * maxAngleDeg;
            rotateX.value = -ny * maxAngleDeg;
          },
          onPointerLeave: () => {
            rotateX.value = withSpring(0, SPRING_CONFIG);
            rotateY.value = withSpring(0, SPRING_CONFIG);
          },
        }
      : {};

  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        onLayout={handleLayout}
        style={animatedStyle}
        className={className}
        {...(webPointerHandlers as Record<string, unknown>)}
      >
        <View>{children}</View>
      </Animated.View>
    </GestureDetector>
  );
}
