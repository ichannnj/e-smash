import { Slot } from "expo-router";
import { AuthGate } from "../../../src/components/AuthGate";

export default function MatchLayout() {
  return (
    <AuthGate>
      <Slot />
    </AuthGate>
  );
}
