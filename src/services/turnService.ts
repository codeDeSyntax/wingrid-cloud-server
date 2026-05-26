import crypto from "node:crypto";
import { env, listFromCsv } from "../config/env.js";
import type { IceServerConfig } from "../types.js";

export class TurnService {
  getIceServers(userId: string): IceServerConfig[] {
    const stunUris = listFromCsv(env.STUN_URIS);
    const turnUris = listFromCsv(env.TURN_URIS);
    const servers: IceServerConfig[] = [];

    if (stunUris.length > 0) {
      servers.push({ urls: stunUris });
    }

    if (turnUris.length > 0 && env.TURN_SECRET) {
      const expiresAt = Math.floor(Date.now() / 1000) + env.TURN_TTL_SECONDS;
      const username = `${expiresAt}:${userId}`;
      const credential = crypto
        .createHmac("sha1", env.TURN_SECRET)
        .update(username)
        .digest("base64");

      servers.push({
        urls: turnUris,
        username,
        credential,
      });
    }

    return servers;
  }
}
