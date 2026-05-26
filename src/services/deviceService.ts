import { supabaseAdmin } from "../supabase/client.js";
import { AppError } from "../utils/errors.js";
import type { PublicDevice } from "../types.js";

type DeviceRow = {
  id: string;
  user_id: string;
  name: string;
  app_version: string;
  status: "online" | "offline";
  last_seen_at: string;
};

function toPublicDevice(row: DeviceRow): PublicDevice {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    appVersion: row.app_version,
    status: row.status,
    lastSeenAt: row.last_seen_at,
  };
}

export class DeviceService {
  async upsertDevice(input: {
    id: string;
    userId: string;
    name: string;
    appVersion: string;
    status: "online" | "offline";
  }) {
    const now = new Date().toISOString();
    const { data, error } = await supabaseAdmin
      .from("devices")
      .upsert(
        {
          id: input.id,
          user_id: input.userId,
          name: input.name,
          app_version: input.appVersion,
          status: input.status,
          last_seen_at: now,
        },
        { onConflict: "id" },
      )
      .select("id,user_id,name,app_version,status,last_seen_at")
      .single();

    if (error || !data) {
      throw new AppError(error?.message ?? "Failed to register device.", 500);
    }

    return toPublicDevice(data as DeviceRow);
  }

  async markHeartbeat(deviceId: string, userId: string) {
    const { error } = await supabaseAdmin
      .from("devices")
      .update({
        status: "online",
        last_seen_at: new Date().toISOString(),
      })
      .eq("id", deviceId)
      .eq("user_id", userId);

    if (error) {
      throw new AppError(error.message, 500);
    }
  }

  async markOffline(deviceId: string) {
    const { error } = await supabaseAdmin
      .from("devices")
      .update({
        status: "offline",
        last_seen_at: new Date().toISOString(),
      })
      .eq("id", deviceId);

    if (error) {
      throw new AppError(error.message, 500);
    }
  }

  async getDevice(deviceId: string) {
    const { data, error } = await supabaseAdmin
      .from("devices")
      .select("id,user_id,name,app_version,status,last_seen_at")
      .eq("id", deviceId)
      .maybeSingle();

    if (error) {
      throw new AppError(error.message, 500);
    }

    return data ? toPublicDevice(data as DeviceRow) : null;
  }

  async listUserDevices(userId: string) {
    const { data, error } = await supabaseAdmin
      .from("devices")
      .select("id,user_id,name,app_version,status,last_seen_at")
      .eq("user_id", userId)
      .order("last_seen_at", { ascending: false });

    if (error) {
      throw new AppError(error.message, 500);
    }

    return ((data ?? []) as DeviceRow[]).map(toPublicDevice);
  }
}
