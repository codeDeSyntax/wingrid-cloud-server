import { Router } from "express";
import { z } from "zod";
import { DeviceService } from "../../services/deviceService.js";
import { requireAuth } from "../middleware/auth.js";

const registerDeviceSchema = z.object({
  deviceId: z.string().min(8),
  name: z.string().min(1).max(120),
  appVersion: z.string().min(1).max(40),
});

export function createDeviceRoutes(deviceService: DeviceService) {
  const router = Router();

  router.use(requireAuth);

  router.get("/devices", async (request, response, next) => {
    try {
      const devices = await deviceService.listUserDevices(request.userId!);
      response.json({ success: true, devices });
    } catch (error) {
      next(error);
    }
  });

  router.post("/devices/register", async (request, response, next) => {
    try {
      const body = registerDeviceSchema.parse(request.body);
      const device = await deviceService.upsertDevice({
        id: body.deviceId,
        userId: request.userId!,
        name: body.name,
        appVersion: body.appVersion,
        status: "online",
      });
      response.json({ success: true, device });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
