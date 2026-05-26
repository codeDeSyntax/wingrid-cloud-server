import { supabaseAdmin } from "../supabase/client.js";

export type AuditAction =
  | "device.registered"
  | "device.heartbeat"
  | "pairing.created"
  | "pairing.joined"
  | "remote.requested"
  | "remote.accepted"
  | "remote.denied"
  | "remote.ended"
  | "webrtc.signaled";

export class AuditLogService {
  async record(input: {
    userId: string;
    deviceId?: string;
    sessionId?: string;
    action: AuditAction;
    metadata?: Record<string, unknown>;
  }) {
    const { error } = await supabaseAdmin.from("audit_logs").insert({
      user_id: input.userId,
      device_id: input.deviceId ?? null,
      session_id: input.sessionId ?? null,
      action: input.action,
      metadata: input.metadata ?? {},
    });

    if (error) {
      console.warn("Audit log write failed:", error.message);
    }
  }

  async listForUser(userId: string) {
    const { data, error } = await supabaseAdmin
      .from("audit_logs")
      .select("id,user_id,device_id,session_id,action,metadata,created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(200);

    if (error) {
      return [];
    }

    return data ?? [];
  }
}
