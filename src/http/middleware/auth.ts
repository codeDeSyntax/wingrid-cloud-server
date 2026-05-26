import type { NextFunction, Request, Response } from "express";
import { AppError } from "../../utils/errors.js";
import { verifyAccessToken } from "../../supabase/client.js";

declare global {
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

export async function requireAuth(
  request: Request,
  _response: Response,
  next: NextFunction,
) {
  const header = request.header("authorization") ?? "";
  const [, token] = header.match(/^Bearer\s+(.+)$/i) ?? [];

  if (!token) {
    next(new AppError("Missing bearer token.", 401));
    return;
  }

  const user = await verifyAccessToken(token);
  if (!user) {
    next(new AppError("Invalid or expired bearer token.", 401));
    return;
  }

  request.userId = user.id;
  next();
}
