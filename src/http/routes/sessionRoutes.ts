import { Router } from "express";
import { RemoteSessionService } from "../../services/remoteSessionService.js";
import { requireAuth } from "../middleware/auth.js";

export function createSessionRoutes(sessionService: RemoteSessionService) {
  const router = Router();

  router.use(requireAuth);

  router.get("/remote-sessions", async (request, response, next) => {
    try {
      const sessions = await sessionService.listForUser(request.userId!);
      response.json({ success: true, sessions });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
