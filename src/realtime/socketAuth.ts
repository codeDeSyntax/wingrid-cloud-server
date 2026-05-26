import type { Socket } from "socket.io";
import { verifyAccessToken } from "../supabase/client.js";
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

export async function authenticateSocket(socket: WingridSocket, next: (error?: Error) => void) {
  const token =
    typeof socket.handshake.auth?.token === "string"
      ? socket.handshake.auth.token
      : null;

  if (!token) {
    next(new Error("Missing authentication token."));
    return;
  }

  const user = await verifyAccessToken(token);
  if (!user) {
    next(new Error("Invalid or expired authentication token."));
    return;
  }

  socket.data.userId = user.id;
  next();
}
