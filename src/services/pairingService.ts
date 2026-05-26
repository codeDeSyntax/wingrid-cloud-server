import { env } from "../config/env.js";
import { supabaseAdmin } from "../supabase/client.js";
import type { PairingCodeRecord } from "../types.js";
import { AppError } from "../utils/errors.js";
import { createId, createPairingCode } from "../utils/ids.js";

type PairingCodeRow = {
  id: string;
  code: string;
  device_id: string;
  user_id: string;
  expires_at: string;
  used_at: string | null;
};

function toPairingCode(row: PairingCodeRow): PairingCodeRecord {
  return {
    id: row.id,
    code: row.code,
    deviceId: row.device_id,
    userId: row.user_id,
    expiresAt: row.expires_at,
    usedAt: row.used_at,
  };
}

export class PairingService {
  async createPairingCode(input: { userId: string; deviceId: string }) {
    const expiresAt = new Date(
      Date.now() + env.PAIRING_CODE_TTL_SECONDS * 1000,
    ).toISOString();

    for (let attempt = 0; attempt < 8; attempt += 1) {
      const code = createPairingCode();
      const { data, error } = await supabaseAdmin
        .from("pairing_codes")
        .insert({
          id: createId("pair"),
          code,
          device_id: input.deviceId,
          user_id: input.userId,
          expires_at: expiresAt,
        })
        .select("id,code,device_id,user_id,expires_at,used_at")
        .single();

      if (!error && data) {
        return toPairingCode(data as PairingCodeRow);
      }

      if (!error?.message.toLowerCase().includes("duplicate")) {
        throw new AppError(error?.message ?? "Failed to create pairing code.", 500);
      }
    }

    throw new AppError("Could not allocate a unique pairing code.", 500);
  }

  async consumePairingCode(code: string) {
    const { data, error } = await supabaseAdmin
      .from("pairing_codes")
      .select("id,code,device_id,user_id,expires_at,used_at")
      .eq("code", code)
      .is("used_at", null)
      .gt("expires_at", new Date().toISOString())
      .maybeSingle();

    if (error) {
      throw new AppError(error.message, 500);
    }

    if (!data) {
      throw new AppError("Pairing code is invalid or expired.", 404);
    }

    const usedAt = new Date().toISOString();
    const { error: updateError } = await supabaseAdmin
      .from("pairing_codes")
      .update({ used_at: usedAt })
      .eq("id", data.id);

    if (updateError) {
      throw new AppError(updateError.message, 500);
    }

    return toPairingCode({ ...(data as PairingCodeRow), used_at: usedAt });
  }
}
