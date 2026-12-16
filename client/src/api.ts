export type User = { id: string; email: string };
export type Board = {
  id: string;
  owner_id: string;
  title: string;
  description: string | null;
  created_at: string;
  updated_at: string;
};
export type CardStatus = "todo" | "doing" | "done";
export type Card = {
  id: string;
  board_id: string;
  title: string;
  description: string | null;
  status: CardStatus;
  version: number;
  created_at: string;
  updated_at: string;
};
export type AuthResult = { user: User; token: string };

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

let unauthorizedHandler: (() => void) | null = null;
export function onUnauthorized(handler: () => void): void {
  unauthorizedHandler = handler;
}

async function request<T>(path: string, token?: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);

  let response: Response;
  try {
    response = await fetch(path, { ...init, headers });
  } catch {
    throw new ApiError("Could not reach the server. Check that both apps are running.", 0);
  }

  if (response.status === 401 && token) unauthorizedHandler?.();
  if (!response.ok) {
    let message = "Something went wrong. Please try again.";
    try {
      const data = (await response.json()) as { error?: string };
      if (data.error) message = data.error;
    } catch {
      // Keep the friendly fallback if the server did not send JSON.
    }
    throw new ApiError(message, response.status);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

export const api = {
  signup: (email: string, password: string) =>
    request<AuthResult>("/api/auth/signup", undefined, json("POST", { email, password })),
  login: (email: string, password: string) =>
    request<AuthResult>("/api/auth/login", undefined, json("POST", { email, password })),
  me: (token: string) => request<{ user: User }>("/api/auth/me", token),
  listBoards: (token: string) => request<{ boards: Board[] }>("/api/boards", token),
  createBoard: (token: string, title: string, description: string) =>
    request<{ board: Board }>("/api/boards", token, json("POST", { title, description })),
  deleteBoard: (token: string, id: string) =>
    request<void>(`/api/boards/${id}`, token, json("DELETE")),
  getBoard: (token: string, id: string) => request<{ board: Board }>(`/api/boards/${id}`, token),
  listCards: (token: string, boardId: string) =>
    request<{ cards: Card[] }>(`/api/boards/${boardId}/cards`, token),
  createCard: (token: string, boardId: string, title: string, description: string, status: CardStatus) =>
    request<{ card: Card }>(
      `/api/boards/${boardId}/cards`,
      token,
      json("POST", { title, description, status }),
    ),
  updateCard: (token: string, boardId: string, cardId: string, update: Partial<Pick<Card, "title" | "description" | "status">>) =>
    request<{ card: Card }>(
      `/api/boards/${boardId}/cards/${cardId}`,
      token,
      json("PATCH", update),
    ),
  deleteCard: (token: string, boardId: string, cardId: string) =>
    request<void>(`/api/boards/${boardId}/cards/${cardId}`, token, json("DELETE")),
};
