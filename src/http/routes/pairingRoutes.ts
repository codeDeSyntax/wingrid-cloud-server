import { Router } from "express";
import { z } from "zod";
import { DeviceService } from "../../services/deviceService.js";
import { PairingService } from "../../services/pairingService.js";
import { TrustedDeviceService } from "../../services/trustedDeviceService.js";
import { AppError } from "../../utils/errors.js";
import { requireAuth } from "../middleware/auth.js";

const createPairingSchema = z.object({
  deviceId: z.string().min(8),
});

const joinPairingSchema = z.object({
  code: z.string().regex(/^\d{6}$/),
  requesterDeviceId: z.string().min(8),
});

export function createPairingRoutes(
  pairingService: PairingService,
  deviceService: DeviceService,
  trustedDeviceService: TrustedDeviceService,
) {
  const router = Router();

  router.use(requireAuth);

  router.post("/pairing-codes", async (request, response, next) => {
    try {
      const body = createPairingSchema.parse(request.body);
      const device = await deviceService.getDevice(body.deviceId);
      if (!device || device.userId !== request.userId) {
        throw new AppError("Device does not belong to this account.", 403);
      }

      const pairing = await pairingService.createPairingCode({
        userId: request.userId!,
        deviceId: body.deviceId,
      });

      response.json({
        success: true,
        code: pairing.code,
        expiresAt: pairing.expiresAt,
      });
    } catch (error) {
      next(error);
    }
  });

  router.post("/pairing-codes/resolve", async (request, response, next) => {
    try {
      const body = joinPairingSchema.parse(request.body);
      const requesterDevice = await deviceService.getDevice(body.requesterDeviceId);
      if (!requesterDevice || requesterDevice.userId !== request.userId) {
        throw new AppError("Requester device does not belong to this account.", 403);
      }

      const pairing = await pairingService.consumePairingCode(body.code);
      const targetDevice = await deviceService.getDevice(pairing.deviceId);
      if (!targetDevice) {
        throw new AppError("Paired device is no longer available.", 404);
      }

      const trust = await trustedDeviceService.createTrust({
        ownerUserId: request.userId!,
        trustedUserId: targetDevice.userId,
        ownerDeviceId: requesterDevice.id,
        trustedDevice: targetDevice,
      });

      response.json({ success: true, targetDevice, trust });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
