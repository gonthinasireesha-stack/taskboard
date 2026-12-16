# Project guidance

## Project

Build a small collaborative task board (similar to Trello) with:

- React and TypeScript for the client
- Express and TypeScript for the server
- PostgreSQL for persistent data
- WebSockets for live updates
- Sign-up and login, boards, cards, roles, conflict handling, tests, and deployment

The initial server scaffold uses Express 5, TypeScript, PostgreSQL (`pg`), dotenv, and Docker Compose for local database development. Confirm project conventions before adding further tools or architecture choices.

## Working with the user

- Work one step at a time. Before each step, explain the plan and wait for the user's OK.
- After each completed step, explain in plain language what changed and why.
- After each step, tell the user how to test or review it. If no runnable app or tests exist yet, say so and give the appropriate manual review steps.
- Update `NOTES.md` after every step with what was built, why it was built, and what remains.
- Keep changes focused on the approved step. Do not silently move on to the next step.

## Engineering practices

- Use TypeScript consistently in client and server code.
- Validate and authorize requests on the server; do not rely on client-side role checks for security.
- Keep credentials and other secrets out of source control, examples, logs, and documentation. Use environment variables and provide a safe example file with placeholders when configuration is added.
- Handle concurrent edits deliberately. Define how updates are ordered or conflicts are detected before relying on live delivery alone.
- Add or update tests alongside behavior changes, and document how to run them.
- Document setup, configuration, migrations, tests, and deployment as those capabilities are implemented.

## Secrets

Never commit secrets. Before committing, check staged changes for credentials, tokens, private keys, and real connection strings. Use placeholders in examples.
