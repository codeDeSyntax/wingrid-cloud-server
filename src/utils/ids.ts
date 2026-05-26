import crypto from "node:crypto";

export function createId(prefix: string) {
  return `${prefix}_${crypto.randomUUID()}`;
}

export function createPairingCode() {
  const value = crypto.randomInt(100000, 1000000);
  return String(value);
}
