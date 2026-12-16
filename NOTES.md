# Project notes

## Built

- `AGENTS.md` — records the project stack and feature goals, the one-step-at-a-time approval workflow, expectations for explanations and testing guidance, and the rule never to commit secrets.
- `NOTES.md` — establishes this progress log so each approved step can record what changed, why, and what remains.
- Express + TypeScript server scaffold under `server/`, with a database-aware `/health` endpoint.
- PostgreSQL connection pool and a transactional SQL migration runner that records applied files in `schema_migrations`.
- `docker-compose.yml` for a local PostgreSQL database, `.env.example` with placeholders, root npm scripts and dependencies, and `.gitignore` rules for local secrets and generated files.

## Why

The server and local database foundation let the project start and connect to PostgreSQL while keeping credentials out of source control. A migration runner gives future schema changes a tracked, repeatable path. No product features or application tables have been implemented yet.

## Try it locally

1. Copy `.env.example` to `.env` and replace the local password placeholder with a password of your choice in both `POSTGRES_PASSWORD` and `DATABASE_URL`.
2. Run `npm install`.
3. Start PostgreSQL with `docker compose up -d db`.
4. Run `npm run db:migrate` to initialize migration tracking.
5. Run `npm run dev` and open `http://localhost:3000/health`. A connected database returns `{"status":"ok","database":"connected"}`.

No automated test suite exists yet. The steps above are a manual smoke check of the server and database connection.

For local PostgreSQL, Compose maps host port `5433` to container port `5432`. Keep `DATABASE_URL` pointed at `localhost:5433` when using the Compose database.

## Left to do

- Set up the React + TypeScript client.
- Design product tables and add the first schema migration.
- Implement sign-up, login, session handling, boards, cards, and role-based access.
- Add WebSocket live updates and a defined strategy for concurrent edits and conflicts.
- Add automated tests and document how to run them.
- Add configuration guidance, deployment setup, and operational documentation.
