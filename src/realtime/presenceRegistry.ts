import type { Socket } from "socket.io";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  SocketData,
} from "../types.js";

type WingridSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;

export class PresenceRegistry {
  private readonly deviceToSocket = new Map<string, WingridSocket>();
  private readonly socketToDevice = new Map<string, string>();

  register(deviceId: string, socket: WingridSocket) {
    const previous = this.deviceToSocket.get(deviceId);
    if (previous && previous.id !== socket.id) {
      previous.emit("server:error", {
        message: "This Wingrid device connected from another session.",
      });
      previous.disconnect(true);
    }

    this.deviceToSocket.set(deviceId, socket);
    this.socketToDevice.set(socket.id, deviceId);
    socket.data.deviceId = deviceId;
  }

  unregister(socket: WingridSocket) {
    const deviceId = this.socketToDevice.get(socket.id);
    if (!deviceId) return null;

    this.socketToDevice.delete(socket.id);
    const current = this.deviceToSocket.get(deviceId);
    if (current?.id === socket.id) {
      this.deviceToSocket.delete(deviceId);
    }

    return deviceId;
  }

  getSocket(deviceId: string) {
    return this.deviceToSocket.get(deviceId) ?? null;
  }

  isOnline(deviceId: string) {
    return this.deviceToSocket.has(deviceId);
  }
}
