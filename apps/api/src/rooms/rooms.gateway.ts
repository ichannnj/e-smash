import { ConfigService } from "@nestjs/config";
import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  WsException,
} from "@nestjs/websockets";
import { RoomVisibility } from "@prisma/client";
import type { Server, Socket } from "socket.io";
import { verifyHs256Jwt } from "../auth/supabase-jwt.guard";
import { PrismaService } from "../prisma/prisma.service";

export interface RoomJoinPayload {
  roomId: string;
}

/**
 * Socket.IO gateway for room-scoped real-time snapshots (`room:{roomId}`).
 */
@WebSocketGateway({ cors: { origin: "*" } })
export class RoomsGateway {
  @WebSocketServer()
  server?: Server;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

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

    if (room.visibility === RoomVisibility.PRIVATE) {
      const token = this.extractToken(client);
      if (!token) {
        throw new WsException("Missing authentication token");
      }
      const secret = this.config.get<string>("SUPABASE_JWT_SECRET") ?? "dev-jwt-secret";
      let supabaseAuthId: string | undefined;
      try {
        supabaseAuthId = verifyHs256Jwt(token, secret).sub;
      } catch {
        throw new WsException("Invalid authentication token");
      }
      if (!supabaseAuthId) {
        throw new WsException("Invalid authentication token");
      }

      const user = await this.prisma.user.findUnique({
        where: { supabaseAuthId },
        select: { id: true },
      });
      if (!user) {
        throw new WsException("Private room access denied");
      }

      const participant = await this.prisma.roomParticipant.findUnique({
        where: { roomId_userId: { roomId: room.id, userId: user.id } },
        select: { id: true },
      });
      if (!participant) {
        throw new WsException("Private room access denied");
      }
    }

    const channel = `room:${payload.roomId}`;
    await client.join(channel);
    return { joined: channel };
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

  emitRoomSnapshot(roomId: string, snapshot: unknown): void {
    this.server?.to(`room:${roomId}`).emit("room:snapshot", snapshot);
  }
}
