import "dotenv/config";
import jwt from "jsonwebtoken";

function loadJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("JWT_SECRET must be set to a random value at least 32 characters long.");
  }
  return secret;
}

const jwtSecret = loadJwtSecret();

export type AuthTokenPayload = {
  sub: string;
  email: string;
};

export function createAuthToken(user: AuthTokenPayload): string {
  return jwt.sign({ email: user.email }, jwtSecret, {
    algorithm: "HS256",
    subject: user.sub,
    expiresIn: "1h",
  });
}

export function verifyAuthToken(token: string): AuthTokenPayload {
  const payload = jwt.verify(token, jwtSecret, { algorithms: ["HS256"] });
  if (typeof payload === "string" || typeof payload.sub !== "string" || typeof payload.email !== "string") {
    throw new Error("Invalid authentication token");
  }
  return { sub: payload.sub, email: payload.email };
}
