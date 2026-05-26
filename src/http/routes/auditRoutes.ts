import { Router } from "express";
import { AuditLogService } from "../../services/auditLogService.js";
import { requireAuth } from "../middleware/auth.js";

export function createAuditRoutes(auditLogService: AuditLogService) {
  const router = Router();

  router.use(requireAuth);

  router.get("/audit-logs", async (request, response, next) => {
    try {
      const auditLogs = await auditLogService.listForUser(request.userId!);
      response.json({ success: true, auditLogs });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
