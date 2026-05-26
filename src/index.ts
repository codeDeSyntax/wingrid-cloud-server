import http from "node:http";
import { env } from "./config/env.js";
import { createHttpApp } from "./http/app.js";
import { createSignalingServer } from "./realtime/signalingServer.js";
import { DeviceService } from "./services/deviceService.js";
import { PairingService } from "./services/pairingService.js";
import { RemoteSessionService } from "./services/remoteSessionService.js";
import { AuditLogService } from "./services/auditLogService.js";
import { TrustedDeviceService } from "./services/trustedDeviceService.js";
import { TurnService } from "./services/turnService.js";

const services = {
  auditLogService: new AuditLogService(),
  deviceService: new DeviceService(),
  pairingService: new PairingService(),
  sessionService: new RemoteSessionService(),
  trustedDeviceService: new TrustedDeviceService(),
  turnService: new TurnService(),
};

const app = createHttpApp(services);
const server = http.createServer(app);
createSignalingServer(server, services);

server.listen(env.PORT, () => {
  console.log(`Wingrid cloud server listening on :${env.PORT}`);
  console.log(`HTTP health: http://localhost:${env.PORT}/health`);
  console.log("Socket.IO signaling is enabled.");
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    server.close(() => {
      process.exit(0);
    });
  });
}
