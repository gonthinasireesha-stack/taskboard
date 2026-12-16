import "dotenv/config";
import express from "express";
import { fileURLToPath } from "node:url";
import { authRouter } from "./auth/routes.js";
import { boardRouter } from "./boards/routes.js";
import { pool } from "./db/pool.js";

const app = express();
const port = Number(process.env.PORT ?? 3000);

app.use(express.json());
app.use("/api/auth", authRouter);
app.use("/api/boards", boardRouter);

app.get("/health", async (_request, response) => {
  try {
    await pool.query("SELECT 1");
    response.json({ status: "ok", database: "connected" });
  } catch {
    response.status(503).json({ status: "error", database: "unavailable" });
  }
});

const clientDist = fileURLToPath(new URL("../../client/dist/", import.meta.url));
const clientIndex = fileURLToPath(new URL("../../client/dist/index.html", import.meta.url));
app.use(express.static(clientDist));
app.get("/{*path}", (request, response, next) => {
  if (request.path === "/health" || request.path === "/api" || request.path.startsWith("/api/")) {
    next();
    return;
  }

  response.sendFile(clientIndex);
});

const server = app.listen(port, "0.0.0.0", () => {
  console.log(`Task board API listening on port ${port}`);
});

async function shutdown(): Promise<void> {
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
