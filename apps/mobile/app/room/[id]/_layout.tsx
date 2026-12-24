import { Slot } from "expo-router";
import { AuthGate } from "../../../src/components/AuthGate";

export default function RoomLayout() {
  return (
    <AuthGate>
      <Slot />
    </AuthGate>
  );
}
