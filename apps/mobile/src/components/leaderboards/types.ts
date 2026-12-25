export interface LeaderboardDisplayRow {
  key: string;
  rank: number;
  name: string;
  rating: number;
  subtitle: string;
  isGuest?: boolean;
  isMe?: boolean;
}
