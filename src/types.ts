export type DeviceStatus = "online" | "offline";

export type RemoteSessionStatus =
  | "requested"
  | "accepted"
  | "denied"
  | "active"
  | "ended"
  | "expired";

export type PublicDevice = {
  id: string;
  userId: string;
  name: string;
  appVersion: string;
  status: DeviceStatus;
  lastSeenAt: string;
};

export type PairingCodeRecord = {
  id: string;
  code: string;
  deviceId: string;
  userId: string;
  expiresAt: string;
  usedAt: string | null;
};

export type TrustedDeviceRecord = {
  id: string;
  ownerUserId: string;
  trustedUserId: string;
  ownerDeviceId: string;
  trustedDeviceId: string;
  label: string | null;
  createdAt: string;
};

export type RemoteSessionRecord = {
  id: string;
  requesterDeviceId: string;
  receiverDeviceId: string;
  requesterUserId: string;
  receiverUserId: string;
  status: RemoteSessionStatus;
  createdAt: string;
  acceptedAt: string | null;
  endedAt: string | null;
};

export type ClientToServerEvents = {
  "device:register": (
    payload: DeviceRegisterPayload,
    ack: SocketAck<PublicDevice>,
  ) => void;
  "device:heartbeat": (payload: DeviceHeartbeatPayload, ack: SocketAck) => void;
  "pairing:create": (payload: PairingCreatePayload, ack: SocketAck<PairingCodeResponse>) => void;
  "pairing:join": (payload: PairingJoinPayload, ack: SocketAck<PairingJoinResponse>) => void;
  "remote:request": (payload: RemoteRequestPayload, ack: SocketAck<RemoteSessionRecord>) => void;
  "remote:accept": (payload: RemoteSessionActionPayload, ack: SocketAck<RemoteSessionRecord>) => void;
  "remote:deny": (payload: RemoteSessionActionPayload, ack: SocketAck<RemoteSessionRecord>) => void;
  "remote:end": (payload: RemoteSessionEndPayload, ack: SocketAck<RemoteSessionRecord>) => void;
  "webrtc:signal": (payload: WebRtcSignalPayload, ack: SocketAck) => void;
};

export type ServerToClientEvents = {
  "device:online": (device: PublicDevice) => void;
  "device:offline": (payload: { deviceId: string }) => void;
  "remote:request": (payload: RemoteSessionEvent) => void;
  "remote:accepted": (payload: RemoteSessionEvent) => void;
  "remote:denied": (payload: RemoteSessionEvent) => void;
  "remote:ended": (payload: RemoteSessionEvent) => void;
  "webrtc:signal": (payload: WebRtcSignalPayload & { fromDeviceId: string }) => void;
  "server:error": (payload: { message: string }) => void;
};

export type SocketData = {
  userId?: string;
  deviceId?: string;
};

export type SocketAck<T = undefined> = (
  response:
    | { success: true; data: T }
    | { success: false; error: string },
) => void;

export type DeviceRegisterPayload = {
  deviceId: string;
  name: string;
  appVersion: string;
};

export type DeviceHeartbeatPayload = {
  deviceId: string;
};

export type PairingCreatePayload = {
  deviceId: string;
};

export type PairingCodeResponse = {
  code: string;
  expiresAt: string;
};

export type PairingJoinPayload = {
  code: string;
  requesterDeviceId: string;
};

export type PairingJoinResponse = {
  targetDevice: PublicDevice;
  trust: TrustedDeviceRecord;
};

export type RemoteRequestPayload = {
  requesterDeviceId: string;
  receiverDeviceId: string;
};

export type RemoteSessionActionPayload = {
  sessionId: string;
  deviceId: string;
};

export type RemoteSessionEndPayload = {
  sessionId: string;
  deviceId: string;
  reason?: string;
};

export type RemoteSessionEvent = {
  session: RemoteSessionRecord;
  fromDevice: PublicDevice | null;
};

export type WebRtcSignalPayload = {
  sessionId: string;
  toDeviceId: string;
  signal: unknown;
};

export type IceServerConfig = {
  urls: string | string[];
  username?: string;
  credential?: string;
};
