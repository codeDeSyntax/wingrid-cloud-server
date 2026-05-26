import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import { z } from "zod";
import { env } from "../config/env.js";
import { AuditLogService } from "../services/auditLogService.js";
import { DeviceService } from "../services/deviceService.js";
import { PairingService } from "../services/pairingService.js";
import { RemoteSessionService } from "../services/remoteSessionService.js";
import { TrustedDeviceService } from "../services/trustedDeviceService.js";
import { TurnService } from "../services/turnService.js";
import { AppError } from "../utils/errors.js";
import { safeAck, safeVoidAck } from "../utils/safeAck.js";
import type {
  ClientToServerEvents,
  RemoteSessionEvent,
  ServerToClientEvents,
  SocketData,
} from "../types.js";
import { PresenceRegistry } from "./presenceRegistry.js";
import { authenticateSocket } from "./socketAuth.js";

const deviceRegisterSchema = z.object({
  deviceId: z.string().min(8),
  name: z.string().min(1).max(120),
  appVersion: z.string().min(1).max(40),
});

const heartbeatSchema = z.object({
  deviceId: z.string().min(8),
});

const pairingCreateSchema = z.object({
  deviceId: z.string().min(8),
});

const pairingJoinSchema = z.object({
  code: z.string().regex(/^\d{6}$/),
  requesterDeviceId: z.string().min(8),
});

const remoteRequestSchema = z.object({
  requesterDeviceId: z.string().min(8),
  receiverDeviceId: z.string().min(8),
});

const remoteActionSchema = z.object({
  sessionId: z.string().min(8),
  deviceId: z.string().min(8),
});

const remoteEndSchema = remoteActionSchema.extend({
  reason: z.string().max(120).optional(),
});

const signalSchema = z.object({
  sessionId: z.string().min(8),
  toDeviceId: z.string().min(8),
  signal: z.unknown(),
});

export function createSignalingServer(
  httpServer: HttpServer,
  services: {
    deviceService: DeviceService;
    pairingService: PairingService;
    sessionService: RemoteSessionService;
    trustedDeviceService: TrustedDeviceService;
    turnService: TurnService;
    auditLogService: AuditLogService;
  },
) {
  const io = new Server<
    ClientToServerEvents,
    ServerToClientEvents,
    Record<string, never>,
    SocketData
  >(httpServer, {
    cors: {
      origin: env.PUBLIC_ORIGIN === "*" ? true : env.PUBLIC_ORIGIN,
      credentials: true,
    },
    maxHttpBufferSize: 256 * 1024,
  });

  const presence = new PresenceRegistry();

  io.use(authenticateSocket);

  io.on("connection", (socket) => {
    socket.on("device:register", (payload, ack) => {
      void safeAck(ack, async () => {
        const body = deviceRegisterSchema.parse(payload);
        const device = await services.deviceService.upsertDevice({
          id: body.deviceId,
          userId: socket.data.userId!,
          name: body.name,
          appVersion: body.appVersion,
          status: "online",
        });

        presence.register(device.id, socket);
        socket.join(device.id);
        socket.data.deviceId = device.id;
        await services.auditLogService.record({
          userId: socket.data.userId!,
          deviceId: device.id,
          action: "device.registered",
        });
        socket.broadcast.emit("device:online", device);
        return device;
      });
    });

    socket.on("device:heartbeat", (payload, ack) => {
      void safeVoidAck(ack, async () => {
        const body = heartbeatSchema.parse(payload);
        await assertSocketOwnsDevice(socket.data.userId!, body.deviceId, services.deviceService);
        await services.deviceService.markHeartbeat(body.deviceId, socket.data.userId!);
        socket.data.deviceId = body.deviceId;
      });
    });

    socket.on("pairing:create", (payload, ack) => {
      void safeAck(ack, async () => {
        const body = pairingCreateSchema.parse(payload);
        await assertSocketOwnsDevice(socket.data.userId!, body.deviceId, services.deviceService);
        const pairing = await services.pairingService.createPairingCode({
          userId: socket.data.userId!,
          deviceId: body.deviceId,
        });
        await services.auditLogService.record({
          userId: socket.data.userId!,
          deviceId: body.deviceId,
          action: "pairing.created",
          metadata: { expiresAt: pairing.expiresAt },
        });
        return { code: pairing.code, expiresAt: pairing.expiresAt };
      });
    });

    socket.on("pairing:join", (payload, ack) => {
      void safeAck(ack, async () => {
        const body = pairingJoinSchema.parse(payload);
        await assertSocketOwnsDevice(
          socket.data.userId!,
          body.requesterDeviceId,
          services.deviceService,
        );
        const pairing = await services.pairingService.consumePairingCode(body.code);
        const targetDevice = await services.deviceService.getDevice(pairing.deviceId);
        if (!targetDevice) {
          throw new AppError("Paired device is no longer available.", 404);
        }
        const trust = await services.trustedDeviceService.createTrust({
          ownerUserId: socket.data.userId!,
          trustedUserId: targetDevice.userId,
          ownerDeviceId: body.requesterDeviceId,
          trustedDevice: targetDevice,
        });
        await services.auditLogService.record({
          userId: socket.data.userId!,
          deviceId: body.requesterDeviceId,
          action: "pairing.joined",
          metadata: { targetDeviceId: targetDevice.id },
        });
        return { targetDevice, trust };
      });
    });

    socket.on("remote:request", (payload, ack) => {
      void safeAck(ack, async () => {
        const body = remoteRequestSchema.parse(payload);
        const requester = await assertSocketOwnsDevice(
          socket.data.userId!,
          body.requesterDeviceId,
          services.deviceService,
        );
        const receiver = await services.deviceService.getDevice(body.receiverDeviceId);
        if (!receiver) {
          throw new AppError("Receiving device is unavailable.", 404);
        }
        if (!presence.isOnline(receiver.id)) {
          throw new AppError("Receiving device is offline.", 409);
        }
        await services.trustedDeviceService.assertCanRequest({
          requesterUserId: requester.userId,
          requesterDeviceId: requester.id,
          receiverDevice: receiver,
        });

        const session = await services.sessionService.createRequest({
          requesterDeviceId: requester.id,
          receiverDeviceId: receiver.id,
          requesterUserId: requester.userId,
          receiverUserId: receiver.userId,
        });

        emitToDevice(presence, receiver.id, "remote:request", {
          session,
          fromDevice: requester,
        });
        await services.auditLogService.record({
          userId: requester.userId,
          deviceId: requester.id,
          sessionId: session.id,
          action: "remote.requested",
          metadata: { receiverDeviceId: receiver.id },
        });
        return session;
      });
    });

    socket.on("remote:accept", (payload, ack) => {
      void safeAck(ack, async () => {
        const body = remoteActionSchema.parse(payload);
        const session = await services.sessionService.updateStatus({
          sessionId: body.sessionId,
          deviceId: body.deviceId,
          nextStatus: "accepted",
        });
        const receiver = await services.deviceService.getDevice(session.receiverDeviceId);
        emitToDevice(presence, session.requesterDeviceId, "remote:accepted", {
          session,
          fromDevice: receiver,
        });
        await services.auditLogService.record({
          userId: socket.data.userId!,
          deviceId: body.deviceId,
          sessionId: session.id,
          action: "remote.accepted",
        });
        return session;
      });
    });

    socket.on("remote:deny", (payload, ack) => {
      void safeAck(ack, async () => {
        const body = remoteActionSchema.parse(payload);
        const session = await services.sessionService.updateStatus({
          sessionId: body.sessionId,
          deviceId: body.deviceId,
          nextStatus: "denied",
        });
        const receiver = await services.deviceService.getDevice(session.receiverDeviceId);
        emitToDevice(presence, session.requesterDeviceId, "remote:denied", {
          session,
          fromDevice: receiver,
        });
        await services.auditLogService.record({
          userId: socket.data.userId!,
          deviceId: body.deviceId,
          sessionId: session.id,
          action: "remote.denied",
        });
        return session;
      });
    });

    socket.on("remote:end", (payload, ack) => {
      void safeAck(ack, async () => {
        const body = remoteEndSchema.parse(payload);
        const session = await services.sessionService.updateStatus({
          sessionId: body.sessionId,
          deviceId: body.deviceId,
          nextStatus: "ended",
        });
        const fromDevice = await services.deviceService.getDevice(body.deviceId);
        const targetDeviceId =
          body.deviceId === session.requesterDeviceId
            ? session.receiverDeviceId
            : session.requesterDeviceId;
        emitToDevice(presence, targetDeviceId, "remote:ended", {
          session,
          fromDevice,
        });
        await services.auditLogService.record({
          userId: socket.data.userId!,
          deviceId: body.deviceId,
          sessionId: session.id,
          action: "remote.ended",
          metadata: { reason: body.reason ?? "not provided" },
        });
        return session;
      });
    });

    socket.on("webrtc:signal", (payload, ack) => {
      void safeVoidAck(ack, async () => {
        const body = signalSchema.parse(payload);
        const session = await services.sessionService.getSession(body.sessionId);
        if (!session) {
          throw new AppError("Remote session not found.", 404);
        }

        if (session.status !== "accepted" && session.status !== "active") {
          throw new AppError("WebRTC signaling is not allowed for this session state.", 409);
        }

        const fromDeviceId = socket.data.deviceId;
        if (!fromDeviceId) {
          throw new AppError("Register a device before sending WebRTC signaling.", 403);
        }

        const isParticipant =
          fromDeviceId === session.requesterDeviceId ||
          fromDeviceId === session.receiverDeviceId;
        if (!isParticipant) {
          throw new AppError("Device is not part of this session.", 403);
        }

        if (
          body.toDeviceId !== session.requesterDeviceId &&
          body.toDeviceId !== session.receiverDeviceId
        ) {
          throw new AppError("Target device is not part of this session.", 403);
        }

        if (session.status === "accepted") {
          await services.sessionService.updateStatus({
            sessionId: session.id,
            deviceId: fromDeviceId,
            nextStatus: "active",
          });
        }

        emitToDevice(presence, body.toDeviceId, "webrtc:signal", {
          sessionId: body.sessionId,
          toDeviceId: body.toDeviceId,
          fromDeviceId,
          signal: body.signal,
        });
        void services.auditLogService.record({
          userId: socket.data.userId!,
          deviceId: fromDeviceId,
          sessionId: session.id,
          action: "webrtc.signaled",
        });
      });
    });

    socket.on("disconnect", () => {
      const deviceId = presence.unregister(socket);
      if (!deviceId) return;

      void services.deviceService.markOffline(deviceId).finally(() => {
        socket.broadcast.emit("device:offline", { deviceId });
      });
    });
  });

  return io;
}

async function assertSocketOwnsDevice(
  userId: string,
  deviceId: string,
  deviceService: DeviceService,
) {
  const device = await deviceService.getDevice(deviceId);
  if (!device || device.userId !== userId) {
    throw new AppError("Device does not belong to this account.", 403);
  }
  return device;
}

function emitToDevice<EventName extends keyof ServerToClientEvents>(
  presence: PresenceRegistry,
  deviceId: string,
  event: EventName,
  payload: Parameters<ServerToClientEvents[EventName]>[0],
) {
  const target = presence.getSocket(deviceId);
  if (!target) {
    throw new AppError("Target device is offline.", 409);
  }

  const emit = target.emit as (
    eventName: EventName,
    eventPayload: Parameters<ServerToClientEvents[EventName]>[0],
  ) => boolean;
  emit(event, payload);
}
