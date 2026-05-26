import { Router } from "express";
import { TurnService } from "../../services/turnService.js";
import { requireAuth } from "../middleware/auth.js";

export function createTurnRoutes(turnService: TurnService) {
  const router = Router();

  router.use(requireAuth);

  router.get("/ice-servers", (request, response) => {
    response.json({
      success: true,
      iceServers: turnService.getIceServers(request.userId!),
    });
  });

  return router;
}
