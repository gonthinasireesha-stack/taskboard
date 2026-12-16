import { Router, type Request, type Response } from "express";
import { pool } from "../db/pool.js";
import { requireAuth } from "../auth/middleware.js";

export const boardRouter = Router();
boardRouter.use(requireAuth);

const boardColumns = "id, owner_id, title, description, created_at, updated_at";
const cardColumns = "id, board_id, title, description, status, version, created_at, updated_at";
const statuses = new Set(["todo", "doing", "done"]);

type BoardInput = { title?: string; description?: string | null };
type CardInput = BoardInput & { status?: string };

function validId(value: string): boolean {
  return /^[1-9]\d*$/.test(value);
}

function bodyObject(body: unknown): Record<string, unknown> | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  return body as Record<string, unknown>;
}

function parseBoardInput(body: unknown, partial: boolean, allowEmptyPartial = false): BoardInput | string {
  const input = bodyObject(body);
  if (!input) return "Request body must be a JSON object";
  if (Object.keys(input).some((key) => !["title", "description"].includes(key))) {
    return "Only title and description are allowed";
  }

  const result: BoardInput = {};
  if ("title" in input) {
    if (typeof input.title !== "string" || !input.title.trim() || input.title.trim().length > 120) {
      return "Title must be between 1 and 120 characters";
    }
    result.title = input.title.trim();
  } else if (!partial) {
    return "Title is required";
  }

  if ("description" in input) {
    if (input.description !== null && (typeof input.description !== "string" || input.description.length > 5000)) {
      return "Description must be at most 5000 characters or null";
    }
    result.description = input.description as string | null;
  }

  if (partial && !allowEmptyPartial && Object.keys(result).length === 0) return "At least one field is required";
  return result;
}

function parseCardInput(body: unknown, partial: boolean): CardInput | string {
  const input = bodyObject(body);
  if (!input) return "Request body must be a JSON object";
  if (Object.keys(input).some((key) => !["title", "description", "status"].includes(key))) {
    return "Only title, description, and status are allowed";
  }

  const boardInput = parseBoardInput(
    Object.fromEntries(Object.entries(input).filter(([key]) => key !== "status")),
    partial,
    true,
  );
  if (typeof boardInput === "string") return boardInput;

  const result: CardInput = { ...boardInput };
  if ("status" in input) {
    if (typeof input.status !== "string" || !statuses.has(input.status)) {
      return "Status must be todo, doing, or done";
    }
    result.status = input.status;
  }
  if (partial && Object.keys(result).length === 0) return "At least one field is required";
  return result;
}

function inputError(response: Response, error: string): void {
  response.status(400).json({ error });
}

function userId(request: Request): string {
  return request.authUser!.id;
}

boardRouter.post("/", async (request, response) => {
  const input = parseBoardInput(request.body, false);
  if (typeof input === "string") return inputError(response, input);

  try {
    const result = await pool.query(
      `INSERT INTO boards (owner_id, title, description) VALUES ($1, $2, $3) RETURNING ${boardColumns}`,
      [userId(request), input.title, input.description ?? null],
    );
    response.status(201).json({ board: result.rows[0] });
  } catch {
    response.status(500).json({ error: "Unable to create board" });
  }
});

boardRouter.get("/", async (request, response) => {
  try {
    const result = await pool.query(
      `SELECT ${boardColumns} FROM boards WHERE owner_id = $1 ORDER BY created_at, id`,
      [userId(request)],
    );
    response.json({ boards: result.rows });
  } catch {
    response.status(500).json({ error: "Unable to list boards" });
  }
});

boardRouter.get("/:boardId", async (request, response) => {
  const { boardId } = request.params;
  if (!validId(boardId)) return inputError(response, "Invalid board id");
  try {
    const result = await pool.query(
      `SELECT ${boardColumns} FROM boards WHERE id = $1 AND owner_id = $2`,
      [boardId, userId(request)],
    );
    if (!result.rowCount) return response.status(404).json({ error: "Board not found" });
    response.json({ board: result.rows[0] });
  } catch {
    response.status(500).json({ error: "Unable to get board" });
  }
});

boardRouter.patch("/:boardId", async (request, response) => {
  const { boardId } = request.params;
  if (!validId(boardId)) return inputError(response, "Invalid board id");
  const input = parseBoardInput(request.body, true);
  if (typeof input === "string") return inputError(response, input);

  const values: unknown[] = [];
  const sets: string[] = [];
  if ("title" in input) {
    values.push(input.title);
    sets.push(`title = $${values.length}`);
  }
  if ("description" in input) {
    values.push(input.description);
    sets.push(`description = $${values.length}`);
  }
  values.push(boardId, userId(request));
  try {
    const result = await pool.query(
      `UPDATE boards SET ${sets.join(", ")}, updated_at = now() WHERE id = $${values.length - 1} AND owner_id = $${values.length} RETURNING ${boardColumns}`,
      values,
    );
    if (!result.rowCount) return response.status(404).json({ error: "Board not found" });
    response.json({ board: result.rows[0] });
  } catch {
    response.status(500).json({ error: "Unable to update board" });
  }
});

boardRouter.delete("/:boardId", async (request, response) => {
  const { boardId } = request.params;
  if (!validId(boardId)) return inputError(response, "Invalid board id");
  try {
    const result = await pool.query(
      "DELETE FROM boards WHERE id = $1 AND owner_id = $2 RETURNING id",
      [boardId, userId(request)],
    );
    if (!result.rowCount) return response.status(404).json({ error: "Board not found" });
    response.status(204).end();
  } catch {
    response.status(500).json({ error: "Unable to delete board" });
  }
});

boardRouter.post("/:boardId/cards", async (request, response) => {
  const { boardId } = request.params;
  if (!validId(boardId)) return inputError(response, "Invalid board id");
  const input = parseCardInput(request.body, false);
  if (typeof input === "string") return inputError(response, input);

  try {
    const result = await pool.query(
      `INSERT INTO cards (board_id, title, description, status)
       SELECT b.id, $3, $4, $5 FROM boards b WHERE b.id = $1 AND b.owner_id = $2
       RETURNING ${cardColumns}`,
      [boardId, userId(request), input.title, input.description ?? null, input.status ?? "todo"],
    );
    if (!result.rowCount) return response.status(404).json({ error: "Board not found" });
    response.status(201).json({ card: result.rows[0] });
  } catch {
    response.status(500).json({ error: "Unable to create card" });
  }
});

boardRouter.get("/:boardId/cards", async (request, response) => {
  const { boardId } = request.params;
  if (!validId(boardId)) return inputError(response, "Invalid board id");
  try {
    const result = await pool.query(
      `SELECT c.${cardColumns.replaceAll(", ", ", c.")} FROM cards c
       JOIN boards b ON b.id = c.board_id
       WHERE b.id = $1 AND b.owner_id = $2 ORDER BY c.created_at, c.id`,
      [boardId, userId(request)],
    );
    const board = await pool.query("SELECT 1 FROM boards WHERE id = $1 AND owner_id = $2", [boardId, userId(request)]);
    if (!board.rowCount) return response.status(404).json({ error: "Board not found" });
    response.json({ cards: result.rows });
  } catch {
    response.status(500).json({ error: "Unable to list cards" });
  }
});

boardRouter.get("/:boardId/cards/:cardId", async (request, response) => {
  const { boardId, cardId } = request.params;
  if (!validId(boardId) || !validId(cardId)) return inputError(response, "Invalid board or card id");
  try {
    const result = await pool.query(
      `SELECT c.${cardColumns.replaceAll(", ", ", c.")} FROM cards c
       JOIN boards b ON b.id = c.board_id
       WHERE b.id = $1 AND c.id = $2 AND b.owner_id = $3`,
      [boardId, cardId, userId(request)],
    );
    if (!result.rowCount) return response.status(404).json({ error: "Card not found" });
    response.json({ card: result.rows[0] });
  } catch {
    response.status(500).json({ error: "Unable to get card" });
  }
});

boardRouter.patch("/:boardId/cards/:cardId", async (request, response) => {
  const { boardId, cardId } = request.params;
  if (!validId(boardId) || !validId(cardId)) return inputError(response, "Invalid board or card id");
  const input = parseCardInput(request.body, true);
  if (typeof input === "string") return inputError(response, input);

  const values: unknown[] = [];
  const sets: string[] = [];
  if ("title" in input) {
    values.push(input.title);
    sets.push(`title = $${values.length}`);
  }
  if ("description" in input) {
    values.push(input.description);
    sets.push(`description = $${values.length}`);
  }
  if ("status" in input) {
    values.push(input.status);
    sets.push(`status = $${values.length}`);
  }
  values.push(cardId, boardId, userId(request));
  try {
    const result = await pool.query(
      `UPDATE cards c SET ${sets.join(", ")}, version = c.version + 1, updated_at = now()
       FROM boards b WHERE c.id = $${values.length - 2} AND c.board_id = $${values.length - 1}
       AND b.id = c.board_id AND b.owner_id = $${values.length} RETURNING ${cardColumns.split(", ").map((column) => `c.${column}`).join(", ")}`,
      values,
    );
    if (!result.rowCount) return response.status(404).json({ error: "Card not found" });
    response.json({ card: result.rows[0] });
  } catch {
    response.status(500).json({ error: "Unable to update card" });
  }
});

boardRouter.delete("/:boardId/cards/:cardId", async (request, response) => {
  const { boardId, cardId } = request.params;
  if (!validId(boardId) || !validId(cardId)) return inputError(response, "Invalid board or card id");
  try {
    const result = await pool.query(
      `DELETE FROM cards c USING boards b
       WHERE c.id = $1 AND c.board_id = $2 AND b.id = c.board_id AND b.owner_id = $3
       RETURNING c.id`,
      [cardId, boardId, userId(request)],
    );
    if (!result.rowCount) return response.status(404).json({ error: "Card not found" });
    response.status(204).end();
  } catch {
    response.status(500).json({ error: "Unable to delete card" });
  }
});
