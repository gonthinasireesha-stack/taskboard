import "dotenv/config";
import express from "express";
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

const server = app.listen(port, () => {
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
