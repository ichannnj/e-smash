import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from "@nestjs/websockets";
import type { Server, Socket } from "socket.io";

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

  @SubscribeMessage("room:join")
  async handleJoinRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: RoomJoinPayload,
  ): Promise<{ joined: string }> {
    const channel = `room:${payload.roomId}`;
    await client.join(channel);
    return { joined: channel };
  }

  emitRoomSnapshot(roomId: string, snapshot: unknown): void {
    this.server?.to(`room:${roomId}`).emit("room:snapshot", snapshot);
  }
}
