# Wingrid Cloud Server

This backend is the future cloud layer for Wingrid remote viewing. It is intentionally separate from the desktop app for now; the desktop app can keep using LAN discovery while this server is developed, deployed, and tested independently.

## What It Provides

- Supabase Auth validation for all HTTP and Socket.IO clients.
- Account-aware device registration and heartbeat tracking.
- Six-digit pairing codes for trusting another Wingrid device.
- Trusted-device access control before any remote screen request can be made.
- Socket.IO signaling for WebRTC offers, answers, ICE candidates, and session lifecycle events.
- Session records for requested, accepted, active, denied, ended, and expired remote sessions.
- TURN/STUN ICE server endpoint with time-limited coturn credentials.
- Audit logging for pairing, device, and remote-session actions.
- Hardened Express defaults with Helmet, CORS, body limits, Zod validation, and rate limiting.

## Architecture

```txt
Wingrid Desktop A
  -> Supabase Auth login
  -> Socket.IO to this server
  -> pairing / request / signaling messages
  -> WebRTC media directly to Desktop B when possible

Wingrid Cloud Server
  -> validates auth tokens
  -> stores devices, pairing codes, trusted devices, sessions, audit logs
  -> relays signaling messages only
  -> returns STUN/TURN configuration

Wingrid Desktop B
  -> Supabase Auth login
  -> Socket.IO to this server
  -> approves or denies remote view requests
  -> sends selected screen/window media by WebRTC
```

The server does not receive or store screen video. Media should flow through WebRTC peer-to-peer. TURN is only used as a relay fallback when NAT/firewall rules prevent direct peer connection.

## Setup

1. Create a Supabase project.
2. Run `supabase/schema.sql` in the Supabase SQL editor.
3. Copy `.env.example` to `.env`.
4. Fill in Supabase URL, anon key, and service role key.
5. Configure a coturn server if you need reliable cross-network WebRTC.
6. Install dependencies and run:

```bash
pnpm install
pnpm run dev
```

## Required Environment

- `SUPABASE_URL`: Supabase project URL.
- `SUPABASE_ANON_KEY`: Public anon key.
- `SUPABASE_SERVICE_ROLE_KEY`: Service role key. Keep this server-only.
- `PUBLIC_ORIGIN`: Allowed frontend origin, or `*` during local development.
- `TURN_SECRET`: coturn static auth secret.
- `TURN_URIS`: comma-separated TURN URIs.
- `STUN_URIS`: comma-separated STUN URIs.

## HTTP API

All `/api/*` routes require:

```txt
Authorization: Bearer <supabase-access-token>
```

- `GET /health`
- `GET /api/devices`
- `POST /api/devices/register`
- `POST /api/pairing-codes`
- `POST /api/pairing-codes/resolve`
- `GET /api/trusted-devices`
- `DELETE /api/trusted-devices/:trustedDeviceId`
- `GET /api/remote-sessions`
- `GET /api/ice-servers`
- `GET /api/audit-logs`

## Socket.IO Events

Clients authenticate with:

```ts
io(serverUrl, {
  auth: { token: supabaseAccessToken },
});
```

Client-to-server:

- `device:register`
- `device:heartbeat`
- `pairing:create`
- `pairing:join`
- `remote:request`
- `remote:accept`
- `remote:deny`
- `remote:end`
- `webrtc:signal`

Server-to-client:

- `device:online`
- `device:offline`
- `remote:request`
- `remote:accepted`
- `remote:denied`
- `remote:ended`
- `webrtc:signal`
- `server:error`

## Security Notes

- Devices must authenticate with Supabase before using HTTP or realtime routes.
- A device cannot request another account's screen until pairing creates a trusted-device record.
- The receiving device still has to approve each remote session.
- TURN credentials are generated with short-lived coturn REST auth.
- The service role key is only used on the backend and must never be bundled into Electron.
- Screen media is not stored by this server.

## Current Integration Status

This backend is not wired into the Electron app yet. The current Wingrid app should continue using LAN discovery and local signaling until the cloud integration phase begins.
