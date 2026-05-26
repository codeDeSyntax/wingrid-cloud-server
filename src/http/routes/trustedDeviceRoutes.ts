import { Router } from "express";
import { z } from "zod";
import { TrustedDeviceService } from "../../services/trustedDeviceService.js";
import { requireAuth } from "../middleware/auth.js";

const trustedDeviceParams = z.object({
  trustedDeviceId: z.string().min(8),
});

export function createTrustedDeviceRoutes(trustedDeviceService: TrustedDeviceService) {
  const router = Router();

  router.use(requireAuth);

  router.get("/trusted-devices", async (request, response, next) => {
    try {
      const trustedDevices = await trustedDeviceService.listForUser(request.userId!);
      response.json({ success: true, trustedDevices });
    } catch (error) {
      next(error);
    }
  });

  router.delete("/trusted-devices/:trustedDeviceId", async (request, response, next) => {
    try {
      const params = trustedDeviceParams.parse(request.params);
      await trustedDeviceService.removeTrust({
        ownerUserId: request.userId!,
        trustedDeviceId: params.trustedDeviceId,
      });
      response.json({ success: true });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
