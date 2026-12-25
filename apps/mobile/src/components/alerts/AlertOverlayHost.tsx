import { useAlertStore } from "../../stores/alertStore";
import { AlertBannerStack } from "./AlertBannerStack";
import { CourtCallModal } from "./CourtCallModal";
import { MatchFinishedModal } from "./MatchFinishedModal";

/** Renders global foreground alerts and non-blocking banners above all screens. */
export function AlertOverlayHost() {
  const courtCall = useAlertStore((state) => state.courtCall);
  const finishedModal = useAlertStore((state) => state.finishedModal);

  return (
    <>
      <AlertBannerStack />
      <CourtCallModal />
      {!courtCall && finishedModal ? <MatchFinishedModal /> : null}
    </>
  );
}
