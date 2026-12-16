import { randomBytes } from "node:crypto";
import { Router } from "express";
import bcrypt from "bcrypt";
import { pool } from "../db/pool.js";
import { requireAuth } from "./middleware.js";
import { createAuthToken } from "./tokens.js";

export const authRouter = Router();

const bcryptCost = 12;
const invalidPasswordHash = bcrypt.hash(randomBytes(32).toString("hex"), bcryptCost);
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const invalidCredentialsMessage = "Invalid email or password";

type Credentials = { email: string; password: string };

function readCredentials(body: unknown): { value?: Credentials; error?: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Request body must be a JSON object" };
  }

  const candidate = body as Record<string, unknown>;
  if (typeof candidate.email !== "string" || typeof candidate.password !== "string") {
    return { error: "Email and password are required" };
  }

  const email = candidate.email.trim().toLowerCase();
  const password = candidate.password;
  if (email.length > 254 || !emailPattern.test(email)) {
    return { error: "Enter a valid email address" };
  }
  if (Buffer.byteLength(password, "utf8") < 8 || Buffer.byteLength(password, "utf8") > 72) {
    return { error: "Password must be between 8 and 72 bytes" };
  }

  return { value: { email, password } };
}

authRouter.post("/signup", async (request, response) => {
  const parsed = readCredentials(request.body);
  if (!parsed.value) {
    response.status(400).json({ error: parsed.error });
    return;
  }

  const { email, password } = parsed.value;
  try {
    const passwordHash = await bcrypt.hash(password, bcryptCost);
    const result = await pool.query<{ id: string; email: string }>(
      "INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id, email",
      [email, passwordHash],
    );
    const user = result.rows[0];
    response.status(201).json({
      user,
      token: createAuthToken({ sub: user.id, email: user.email }),
    });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
      response.status(409).json({ error: "An account with this email already exists" });
      return;
    }
    response.status(500).json({ error: "Unable to create account" });
  }
});

authRouter.post("/login", async (request, response) => {
  const parsed = readCredentials(request.body);
  if (!parsed.value) {
    response.status(400).json({ error: parsed.error });
    return;
  }

  const { email, password } = parsed.value;
  try {
    const result = await pool.query<{ id: string; email: string; password_hash: string }>(
      "SELECT id, email, password_hash FROM users WHERE lower(email) = lower($1)",
      [email],
    );
    const user = result.rows[0];
    const passwordMatches = await bcrypt.compare(password, user?.password_hash ?? await invalidPasswordHash);
    if (!user || !passwordMatches) {
      response.status(401).json({ error: invalidCredentialsMessage });
      return;
    }

    response.json({
      user: { id: user.id, email: user.email },
      token: createAuthToken({ sub: user.id, email: user.email }),
    });
  } catch {
    response.status(500).json({ error: "Unable to log in" });
  }
});

authRouter.get("/me", requireAuth, (request, response) => {
  response.json({ user: request.authUser });
});
