import { env } from "../config/env.js";
import { supabaseAdmin } from "../supabase/client.js";
import type { RemoteSessionRecord, RemoteSessionStatus } from "../types.js";
import { AppError } from "../utils/errors.js";
import { createId } from "../utils/ids.js";

type RemoteSessionRow = {
  id: string;
  requester_device_id: string;
  receiver_device_id: string;
  requester_user_id: string;
  receiver_user_id: string;
  status: RemoteSessionStatus;
  created_at: string;
  accepted_at: string | null;
  ended_at: string | null;
};

function toRemoteSession(row: RemoteSessionRow): RemoteSessionRecord {
  return {
    id: row.id,
    requesterDeviceId: row.requester_device_id,
    receiverDeviceId: row.receiver_device_id,
    requesterUserId: row.requester_user_id,
    receiverUserId: row.receiver_user_id,
    status: row.status,
    createdAt: row.created_at,
    acceptedAt: row.accepted_at,
    endedAt: row.ended_at,
  };
}

export class RemoteSessionService {
  async createRequest(input: {
    requesterDeviceId: string;
    receiverDeviceId: string;
    requesterUserId: string;
    receiverUserId: string;
  }) {
    if (input.requesterDeviceId === input.receiverDeviceId) {
      throw new AppError("A device cannot request its own screen.", 400);
    }

    const { data, error } = await supabaseAdmin
      .from("remote_sessions")
      .insert({
        id: createId("rs"),
        requester_device_id: input.requesterDeviceId,
        receiver_device_id: input.receiverDeviceId,
        requester_user_id: input.requesterUserId,
        receiver_user_id: input.receiverUserId,
        status: "requested",
      })
      .select(
        "id,requester_device_id,receiver_device_id,requester_user_id,receiver_user_id,status,created_at,accepted_at,ended_at",
      )
      .single();

    if (error || !data) {
      throw new AppError(error?.message ?? "Failed to create remote session.", 500);
    }

    return toRemoteSession(data as RemoteSessionRow);
  }

  async getSession(sessionId: string) {
    const { data, error } = await supabaseAdmin
      .from("remote_sessions")
      .select(
        "id,requester_device_id,receiver_device_id,requester_user_id,receiver_user_id,status,created_at,accepted_at,ended_at",
      )
      .eq("id", sessionId)
      .maybeSingle();

    if (error) {
      throw new AppError(error.message, 500);
    }

    return data ? toRemoteSession(data as RemoteSessionRow) : null;
  }

  async updateStatus(input: {
    sessionId: string;
    deviceId: string;
    nextStatus: Extract<RemoteSessionStatus, "accepted" | "denied" | "active" | "ended">;
  }) {
    const session = await this.getSession(input.sessionId);
    if (!session) {
      throw new AppError("Remote session not found.", 404);
    }

    const isParticipant =
      input.deviceId === session.requesterDeviceId ||
      input.deviceId === session.receiverDeviceId;
    if (!isParticipant) {
      throw new AppError("Device is not part of this session.", 403);
    }

    if (
      (input.nextStatus === "accepted" || input.nextStatus === "denied") &&
      input.deviceId !== session.receiverDeviceId
    ) {
      throw new AppError("Only the receiving device can approve or deny access.", 403);
    }

    if (
      Date.now() - Date.parse(session.createdAt) >
      env.SESSION_TTL_SECONDS * 1000
    ) {
      return this.forceStatus(session.id, "expired");
    }

    const update: Record<string, unknown> = {
      status: input.nextStatus,
    };

    if (input.nextStatus === "accepted") {
      update.accepted_at = new Date().toISOString();
    }

    if (input.nextStatus === "ended" || input.nextStatus === "denied") {
      update.ended_at = new Date().toISOString();
    }

    const { data, error } = await supabaseAdmin
      .from("remote_sessions")
      .update(update)
      .eq("id", input.sessionId)
      .select(
        "id,requester_device_id,receiver_device_id,requester_user_id,receiver_user_id,status,created_at,accepted_at,ended_at",
      )
      .single();

    if (error || !data) {
      throw new AppError(error?.message ?? "Failed to update remote session.", 500);
    }

    return toRemoteSession(data as RemoteSessionRow);
  }

  async forceStatus(sessionId: string, status: RemoteSessionStatus) {
    const endedAt =
      status === "ended" || status === "denied" || status === "expired"
        ? new Date().toISOString()
        : null;
    const { data, error } = await supabaseAdmin
      .from("remote_sessions")
      .update({ status, ended_at: endedAt })
      .eq("id", sessionId)
      .select(
        "id,requester_device_id,receiver_device_id,requester_user_id,receiver_user_id,status,created_at,accepted_at,ended_at",
      )
      .single();

    if (error || !data) {
      throw new AppError(error?.message ?? "Failed to update remote session.", 500);
    }

    return toRemoteSession(data as RemoteSessionRow);
  }

  async listForUser(userId: string) {
    const { data, error } = await supabaseAdmin
      .from("remote_sessions")
      .select(
        "id,requester_device_id,receiver_device_id,requester_user_id,receiver_user_id,status,created_at,accepted_at,ended_at",
      )
      .or(`requester_user_id.eq.${userId},receiver_user_id.eq.${userId}`)
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) {
      throw new AppError(error.message, 500);
    }

    return ((data ?? []) as RemoteSessionRow[]).map(toRemoteSession);
  }
}
