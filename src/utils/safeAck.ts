import { toErrorMessage } from "./errors.js";
import type { SocketAck } from "../types.js";

export async function safeAck<T>(
  ack: SocketAck<T>,
  task: () => Promise<T>,
) {
  try {
    const data = await task();
    ack({ success: true, data });
  } catch (error) {
    ack({ success: false, error: toErrorMessage(error) });
  }
}

export async function safeVoidAck(
  ack: SocketAck,
  task: () => Promise<void>,
) {
  try {
    await task();
    ack({ success: true, data: undefined });
  } catch (error) {
    ack({ success: false, error: toErrorMessage(error) });
  }
}
