# Project notes

## Built

- `AGENTS.md` — records the project stack and feature goals, the one-step-at-a-time approval workflow, expectations for explanations and testing guidance, and the rule never to commit secrets.
- `NOTES.md` — establishes this progress log so each approved step can record what changed, why, and what remains.
- Express + TypeScript server scaffold under `server/`, with a database-aware `/health` endpoint.
- PostgreSQL connection pool and a transactional SQL migration runner that records applied files in `schema_migrations`.
- `docker-compose.yml` for a local PostgreSQL database, `.env.example` with placeholders, root npm scripts and dependencies, and `.gitignore` rules for local secrets and generated files.
- Sign-up and login endpoints with bcrypt password hashes, case-insensitive duplicate-email rejection, validated inputs, parameterized SQL, and one generic error for incorrect login credentials.
- A `users` migration and JWT bearer authentication. Tokens are signed with `JWT_SECRET`, expire after one hour, and protect `GET /api/auth/me`.
- A generated local `JWT_SECRET` was added to the ignored `.env`; `.env.example` contains only a placeholder.
- Board and card tables with owner and board foreign keys, cascade deletion, timestamps, and indexes.
- Authenticated board and nested card CRUD endpoints. Every query scopes access to the signed-in board owner; cards use `todo`, `doing`, or `done`, start at version 1, and increment their version on each update.
- React + TypeScript frontend in `client/`, built with Vite and configured to proxy `/api` to the Express server on port 3000.
- Production server mode serves the built `client/dist` assets from Express, falls back to `index.html` for frontend routes such as refreshed board URLs, and leaves `/api` and `/health` routing intact. The server binds to `0.0.0.0` using Render's `PORT` environment variable (defaulting to 3000 locally).
- The production migration command runs the compiled migration runner with Node. Build first so `server/dist/db/migrate.js` exists; migration SQL remains in `server/src/db/migrations` in the repository.
- Sign-up/login screens, logout, board list/create/delete, a three-column board view, and card create/edit/delete/move controls. The client shows loading, empty, and error states, confirms destructive actions, and clears an expired/invalid token before redirecting to login.

## Why

The server and local database foundation let the project start and connect to PostgreSQL while keeping credentials out of source control. The auth endpoints provide the first product capability and store only password hashes. A migration runner gives schema changes a tracked, repeatable path.

## Try it locally

1. Copy `.env.example` to `.env` and replace the local password placeholder in both `POSTGRES_PASSWORD` and `DATABASE_URL`; set a random `JWT_SECRET` of at least 32 characters.
2. Run `npm install` and `npm install --prefix client`.
3. Start PostgreSQL with `docker compose up -d db`.
4. Run `npm run build` to build both apps and the server migration runner.
5. Run `npm run db:migrate` to create the database tables.
6. In one terminal, run `npm run dev` to start the API on port 3000.
7. In another terminal, run `npm run dev:client` to start Vite on port 5173.
8. Open **http://localhost:5173**. Vite forwards `/api` requests to the API on port 3000. The API health check is at `http://localhost:3000/health`.

### Render single web service

- Keep the service root directory at the repository root so both the server and `client/` files are available.
- Build command: `npm ci --include=dev && npm ci --prefix client --include=dev && npm run build`.
- Start command: `npm start` (runs `node server/dist/index.js`).
- Migration command: `npm run db:migrate`, after the build has completed. Configure this as Render's pre-deploy command when the selected service plan supports it. Render only offers pre-deploy commands on paid services; on a free service, append `&& npm run db:migrate` to the build command instead.
- Set `DATABASE_URL` to the Render PostgreSQL internal URL and `JWT_SECRET` to a new random secret in the Render service's environment variables. Do not copy the local `.env` file to the repo or publish its values.
- The single web service serves the browser app and its `/api` endpoints on the same origin, so no production API URL or CORS setting is needed.
- Production smoke checks after `npm run build` and `npm start`: `/` returned the app HTML, `/boards/sample-refresh` returned the app HTML after a simulated page refresh, `/health` returned `200` with the database connected, and `/api/not-a-route` remained a `404` rather than falling through to the frontend. `npm run db:migrate` also exited successfully against the configured local database.

Auth endpoints:

- `POST /api/auth/signup` with `{"email":"person@example.com","password":"at-least-8-characters"}` creates an account and returns a user and one-hour token.
- `POST /api/auth/login` accepts the same JSON shape and returns a user and token. Wrong email and wrong password both return `401` with the same message.
- `GET /api/auth/me` requires `Authorization: Bearer <token>` and returns the authenticated user.

Board and card endpoints (all require a bearer token):

- `POST /api/boards`, `GET /api/boards`, `GET /api/boards/:boardId`, `PATCH /api/boards/:boardId`, and `DELETE /api/boards/:boardId` manage the signed-in user's boards.
- `POST /api/boards/:boardId/cards`, `GET /api/boards/:boardId/cards`, `GET /api/boards/:boardId/cards/:cardId`, `PATCH /api/boards/:boardId/cards/:cardId`, and `DELETE /api/boards/:boardId/cards/:cardId` manage cards on an owned board.
- Cards require a title, default to `todo` and version `1`, and allow `todo`, `doing`, or `done`. Each successful card update increments its version. Version-based conflict rejection is future work.

Manual board/card checks completed against the local server and database: board and card create/list/read/update/delete, all three statuses, version increments, and invalid status rejection. A second account could not list, read, create cards on, update, or delete the first account's board or cards; denied deletes left the owner's data intact. Temporary test users and board/card data were removed afterward.

Manual auth checks completed: successful sign-up and login, no password fields in responses, duplicate email (including different letter casing) rejected, malformed input rejected, wrong email and wrong password return the same `401` error, and the protected route rejects missing/invalid tokens and accepts a valid token. These checks were run against the local server and database; there is not yet a persistent automated test suite.

Frontend integration checks completed through the Vite `/api` proxy: sign-up, token verification, rejected wrong credentials and invalid status, board create/list/delete, card create/edit/move through all statuses/list/delete, and token rejection. The temporary test account and its data were removed. Both the server and client production builds passed. UI interaction coverage is still manual; there is no persistent automated browser test suite yet.

For local PostgreSQL, Compose maps host port `5433` to container port `5432`. Host port `5432` was already occupied, so `docker-compose.yml` and `DATABASE_URL` in `.env` and `.env.example` were changed to use `5433`; the database container still listens on `5432`. Keep `DATABASE_URL` pointed at `localhost:5433` when using the Compose database. The current local `.env` already has a generated `JWT_SECRET`; when setting up a new checkout, add a random secret of at least 32 characters in place of the `.env.example` placeholder.

## Left to do

- Add shared-board roles and permissions beyond owner-only access.
- Decide whether the app also needs refresh tokens, account verification, or password reset flows.
- Add WebSocket live updates and a defined strategy for concurrent edits and conflicts.
- Add persistent automated tests and document how to run them.
- Add configuration guidance, deployment setup, and operational documentation.
