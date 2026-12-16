import type { NextFunction, Request, Response } from "express";
import { verifyAuthToken } from "./tokens.js";

declare global {
  namespace Express {
    interface Request {
      authUser?: { id: string; email: string };
    }
  }
}

export function requireAuth(request: Request, response: Response, next: NextFunction): void {
  const authorization = request.header("authorization");
  const match = authorization?.match(/^Bearer\s+([^\s]+)$/i);
  if (!match) {
    response.status(401).json({ error: "Authentication required" });
    return;
  }

  try {
    const payload = verifyAuthToken(match[1]);
    request.authUser = { id: payload.sub, email: payload.email };
    next();
  } catch {
    response.status(401).json({ error: "Invalid or expired token" });
  }
}
