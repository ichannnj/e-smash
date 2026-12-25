export interface NotificationRouteData {
  kind?: unknown;
  matchId?: unknown;
  roomId?: unknown;
}

/** Maps a notification payload to the in-app route opened when the user taps it. */
export function notificationRouteFromData(
  data: NotificationRouteData | null | undefined,
): string | null {
  const kind = typeof data?.kind === "string" ? data.kind : "";
  const matchId = typeof data?.matchId === "string" ? data.matchId : "";
  const roomId = typeof data?.roomId === "string" ? data.roomId : "";

  if (kind.startsWith("finished") && matchId) return `/match/${matchId}`;
  if (roomId) return `/room/${roomId}`;
  if (matchId) return `/match/${matchId}`;
  return null;
}
