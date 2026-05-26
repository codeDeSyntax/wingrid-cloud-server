import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "../config/env.js";
import { AuditLogService } from "../services/auditLogService.js";
import { DeviceService } from "../services/deviceService.js";
import { PairingService } from "../services/pairingService.js";
import { RemoteSessionService } from "../services/remoteSessionService.js";
import { TrustedDeviceService } from "../services/trustedDeviceService.js";
import { TurnService } from "../services/turnService.js";
import { errorHandler, notFound } from "./middleware/errorHandler.js";
import { rateLimit } from "./middleware/rateLimit.js";
import { createAuditRoutes } from "./routes/auditRoutes.js";
import { createDeviceRoutes } from "./routes/deviceRoutes.js";
import { healthRoutes } from "./routes/healthRoutes.js";
import { createPairingRoutes } from "./routes/pairingRoutes.js";
import { createSessionRoutes } from "./routes/sessionRoutes.js";
import { createTrustedDeviceRoutes } from "./routes/trustedDeviceRoutes.js";
import { createTurnRoutes } from "./routes/turnRoutes.js";

export function createHttpApp(services: {
  deviceService: DeviceService;
  pairingService: PairingService;
  sessionService: RemoteSessionService;
  trustedDeviceService: TrustedDeviceService;
  turnService: TurnService;
  auditLogService: AuditLogService;
}) {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.PUBLIC_ORIGIN === "*" ? true : env.PUBLIC_ORIGIN,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "256kb" }));
  app.use("/api", rateLimit({ keyPrefix: "api", windowMs: 60_000, max: 240 }));

  app.use(healthRoutes);
  app.use("/api", createDeviceRoutes(services.deviceService));
  app.use(
    "/api",
    createPairingRoutes(
      services.pairingService,
      services.deviceService,
      services.trustedDeviceService,
    ),
  );
  app.use("/api", createSessionRoutes(services.sessionService));
  app.use("/api", createTrustedDeviceRoutes(services.trustedDeviceService));
  app.use("/api", createTurnRoutes(services.turnService));
  app.use("/api", createAuditRoutes(services.auditLogService));

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
