import type { NextFunction, Request, Response } from "express";
import { AppError } from "../../utils/errors.js";

type Bucket = {
  count: number;
  resetAt: number;
};

const buckets = new Map<string, Bucket>();

export function rateLimit(options: {
  windowMs: number;
  max: number;
  keyPrefix: string;
}) {
  return (request: Request, _response: Response, next: NextFunction) => {
    const actor = request.userId ?? request.ip ?? "anonymous";
    const key = `${options.keyPrefix}:${actor}`;
    const now = Date.now();
    const bucket = buckets.get(key);

    if (!bucket || bucket.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }

    bucket.count += 1;
    if (bucket.count > options.max) {
      next(new AppError("Too many requests. Try again shortly.", 429));
      return;
    }

    next();
  };
}
