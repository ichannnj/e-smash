import { Slot } from "expo-router";
import { AuthGate } from "../../src/components/AuthGate";

export default function ClubLayout() {
  return (
    <AuthGate>
      <Slot />
    </AuthGate>
  );
}
