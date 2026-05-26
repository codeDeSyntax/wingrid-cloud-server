import { Router } from "express";

export const healthRoutes = Router();

healthRoutes.get("/health", (_request, response) => {
  response.json({
    success: true,
    service: "wingrid-cloud-server",
    status: "ok",
    time: new Date().toISOString(),
  });
});
