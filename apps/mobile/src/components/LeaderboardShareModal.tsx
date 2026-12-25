import { useMemo } from "react";
import { ShareCardModal } from "./share/ShareCardModal";
import { buildLeaderboardShareViewModel } from "../lib/shareCard/leaderboardModel";
import type { LeaderboardShareKind } from "../lib/shareCard/types";

interface LeaderboardShareModalProps {
  visible: boolean;
  onClose: () => void;
  kind: LeaderboardShareKind;
  title: string;
  playerName: string;
  rank: number | null;
  rating: number;
  subtitle: string;
  isGuest?: boolean;
}

export function LeaderboardShareModal({
  visible,
  onClose,
  kind,
  title,
  playerName,
  rank,
  rating,
  subtitle,
  isGuest = false,
}: LeaderboardShareModalProps) {
  const viewModel = useMemo(
    () =>
      buildLeaderboardShareViewModel({
        kind,
        contextTitle: title,
        playerName,
        rank,
        rating,
        subtitle,
        isGuest,
      }),
    [isGuest, kind, playerName, rank, rating, subtitle, title],
  );

  return (
    <ShareCardModal
      visible={visible}
      onClose={onClose}
      viewModel={viewModel}
      closeLabel="Close ranking share"
    />
  );
}
