import { supabaseAdmin } from "../supabase/client.js";
import type { PublicDevice, TrustedDeviceRecord } from "../types.js";
import { AppError } from "../utils/errors.js";
import { createId } from "../utils/ids.js";

type TrustedDeviceRow = {
  id: string;
  owner_user_id: string;
  trusted_user_id: string;
  owner_device_id: string;
  trusted_device_id: string;
  label: string | null;
  created_at: string;
};

function toTrustedDevice(row: TrustedDeviceRow): TrustedDeviceRecord {
  return {
    id: row.id,
    ownerUserId: row.owner_user_id,
    trustedUserId: row.trusted_user_id,
    ownerDeviceId: row.owner_device_id,
    trustedDeviceId: row.trusted_device_id,
    label: row.label,
    createdAt: row.created_at,
  };
}

export class TrustedDeviceService {
  async createTrust(input: {
    ownerUserId: string;
    trustedUserId: string;
    ownerDeviceId: string;
    trustedDevice: PublicDevice;
    label?: string;
  }) {
    const { data, error } = await supabaseAdmin
      .from("trusted_devices")
      .upsert(
        {
          id: createId("trust"),
          owner_user_id: input.ownerUserId,
          trusted_user_id: input.trustedUserId,
          owner_device_id: input.ownerDeviceId,
          trusted_device_id: input.trustedDevice.id,
          label: input.label ?? input.trustedDevice.name,
        },
        {
          onConflict: "owner_user_id,trusted_device_id",
          ignoreDuplicates: false,
        },
      )
      .select(
        "id,owner_user_id,trusted_user_id,owner_device_id,trusted_device_id,label,created_at",
      )
      .single();

    if (error || !data) {
      throw new AppError(error?.message ?? "Failed to trust paired device.", 500);
    }

    return toTrustedDevice(data as TrustedDeviceRow);
  }

  async assertCanRequest(input: {
    requesterUserId: string;
    requesterDeviceId: string;
    receiverDevice: PublicDevice;
  }) {
    if (input.requesterUserId === input.receiverDevice.userId) {
      return;
    }

    const { data, error } = await supabaseAdmin
      .from("trusted_devices")
      .select("id")
      .eq("owner_user_id", input.requesterUserId)
      .eq("trusted_device_id", input.receiverDevice.id)
      .maybeSingle();

    if (error) {
      throw new AppError(error.message, 500);
    }

    if (!data) {
      throw new AppError("Pair with this device before requesting its screen.", 403);
    }
  }

  async listForUser(userId: string) {
    const { data, error } = await supabaseAdmin
      .from("trusted_devices")
      .select(
        "id,owner_user_id,trusted_user_id,owner_device_id,trusted_device_id,label,created_at",
      )
      .eq("owner_user_id", userId)
      .order("created_at", { ascending: false });

    if (error) {
      throw new AppError(error.message, 500);
    }

    return ((data ?? []) as TrustedDeviceRow[]).map(toTrustedDevice);
  }

  async removeTrust(input: { ownerUserId: string; trustedDeviceId: string }) {
    const { error } = await supabaseAdmin
      .from("trusted_devices")
      .delete()
      .eq("owner_user_id", input.ownerUserId)
      .eq("trusted_device_id", input.trustedDeviceId);

    if (error) {
      throw new AppError(error.message, 500);
    }
  }
}
