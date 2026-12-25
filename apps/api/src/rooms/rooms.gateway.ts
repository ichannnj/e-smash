import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  WsException,
} from "@nestjs/websockets";
import { ParticipantQueueStatus, RoomVisibility } from "@prisma/client";
import type { Server, Socket } from "socket.io";
import { SupabaseTokenVerifier } from "../auth/supabase-token.verifier";
import { PrismaService } from "../prisma/prisma.service";
import { SocketPresenceService } from "../redis/socket-presence.service";
import { fetchRoomSnapshot } from "./room-snapshot.helper";

export interface RoomJoinPayload {
  roomId: string;
}

export interface MatchJoinPayload {
  matchId: string;
}

/**
 * Socket.IO gateway for room (`room:{roomId}`), match (`match:{matchId}`),
 * and user-scoped (`user:{userId}`) real-time channels.
 */
@WebSocketGateway({ cors: { origin: "*" } })
export class RoomsGateway implements OnGatewayConnection, OnGatewayInit {
  @WebSocketServer()
  server?: Server;

  constructor(
    private readonly prisma: PrismaService,
    private readonly tokenVerifier: SupabaseTokenVerifier,
    private readonly presence: SocketPresenceService,
  ) {}

  afterInit(server: Server): void {
    this.presence.attach(server);
  }

  async handleConnection(client: Socket): Promise<void> {
    const userId = await this.authenticateClient(client);
    if (!userId) return;
    client.data.userId = userId;
    await client.join(`user:${userId}`);
  }

  @SubscribeMessage("room:join")
  async handleJoinRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: RoomJoinPayload,
  ): Promise<{ joined: string }> {
    const room = await this.prisma.room.findUnique({
      where: { id: payload.roomId },
      select: { id: true, visibility: true },
    });
    if (!room) {
      throw new WsException("Room not found");
    }

    await this.authorizeRoomAccess(client, room.id, room.visibility);

    const channel = `room:${payload.roomId}`;
    await client.join(channel);
    const snapshot = await fetchRoomSnapshot(this.prisma, payload.roomId).catch(() => null);
    if (snapshot && typeof client.emit === "function") {
      client.emit("room:snapshot", snapshot);
    }
    return { joined: channel };
  }

  @SubscribeMessage("match:join")
  async handleJoinMatch(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: MatchJoinPayload,
  ): Promise<{ joined: string }> {
    const match = await this.prisma.match.findUnique({
      where: { id: payload.matchId },
      select: { id: true, roomId: true, room: { select: { visibility: true } } },
    });
    if (!match) {
      throw new WsException("Match not found");
    }
    await this.authorizeRoomAccess(client, match.roomId, match.room.visibility);
    const channel = `match:${payload.matchId}`;
    await client.join(channel);
    return { joined: channel };
  }

  @SubscribeMessage("match:leave")
  async handleLeaveMatch(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: MatchJoinPayload,
  ): Promise<{ left: string }> {
    const channel = `match:${payload.matchId}`;
    await client.leave(channel);
    return { left: channel };
  }

  emitToUser(userId: string, event: string, payload: unknown): void {
    this.server?.to(`user:${userId}`).emit(event, payload);
  }

  emitToRoom(roomId: string, event: string, payload: unknown): void {
    this.server?.to(`room:${roomId}`).emit(event, payload);
  }

  emitToMatch(matchId: string, event: string, payload: unknown): void {
    this.server?.to(`match:${matchId}`).emit(event, payload);
  }

  emitRoomSnapshot(roomId: string, snapshot: unknown): void {
    this.emitToRoom(roomId, "room:snapshot", snapshot);
  }

  async hasActiveSocket(userId: string): Promise<boolean> {
    return this.presence.isUserConnected(userId);
  }

  private async authorizeRoomAccess(
    client: Socket,
    roomId: string,
    visibility: RoomVisibility,
  ): Promise<void> {
    if (visibility !== RoomVisibility.PRIVATE) return;

    const token = this.extractToken(client);
    if (!token) {
      throw new WsException("Missing authentication token");
    }
    const userId = await this.verifyTokenToUserId(token, "Invalid authentication token");
    if (!userId) {
      throw new WsException("Private room access denied");
    }

    const participant = await this.prisma.roomParticipant.findUnique({
      where: { roomId_userId: { roomId, userId } },
      select: { id: true, queueStatus: true },
    });
    if (!participant || participant.queueStatus === ParticipantQueueStatus.LEFT) {
      throw new WsException("Private room access denied");
    }
  }

  private async authenticateClient(client: Socket): Promise<string | null> {
    const token = this.extractToken(client);
    if (!token) return null;
    try {
      return await this.verifyTokenToUserId(token, "Invalid authentication token");
    } catch {
      return null;
    }
  }

  private async verifyTokenToUserId(token: string, invalidMessage: string): Promise<string | null> {
    let supabaseAuthId: string;
    try {
      supabaseAuthId = (await this.tokenVerifier.verify(token)).supabaseAuthId;
    } catch {
      throw new WsException(invalidMessage);
    }

    const user = await this.prisma.user.findUnique({
      where: { supabaseAuthId },
      select: { id: true },
    });
    return user?.id ?? null;
  }

  private extractToken(client: Socket): string | undefined {
    const authToken = client.handshake.auth?.token;
    if (typeof authToken === "string" && authToken.trim()) {
      return authToken.startsWith("Bearer ") ? authToken.slice(7).trim() : authToken.trim();
    }
    const authHeader = client.handshake.headers?.authorization;
    if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
      return authHeader.slice(7).trim();
    }
    return undefined;
  }
}
