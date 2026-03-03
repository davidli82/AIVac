# AGENTS.md

## Cursor Cloud specific instructions

### Architecture overview

AIVac is a UCSD course planning app with three services. See `CLAUDE.md` and `STARTUP_GUIDE.md` for full details.

| Service | Directory | Dev command | Port |
|---------|-----------|-------------|------|
| React Frontend | `mern/client` | `npm run dev` | 5173 |
| Express API | `mern/server` | `node server.js` | 5050 |
| FastAPI Backend | `app` | `uvicorn main:app --host 0.0.0.0 --port 8000` | 8000 |

### Running services

- **Frontend + Express** are sufficient for a working demo (course search, drag-and-drop planner). No database is needed — course data comes from `mern/server/controllers/v5.json`.
- **FastAPI backend** is optional; it powers the AI chat feature and requires `OPENAI_API_KEY` and `PINECONE_API_KEY` environment variables. Without it, the rest of the app works fine.
- The Express server's search route is **POST only** (`POST /search-courses`), not GET.

### Lint

- `npm run lint` (from `mern/client`) uses ESLint 8. There are pre-existing lint errors (Cypress globals, unused vars) in the codebase — these are not regressions.

### Build

- `npm run build` (from `mern/client`) runs `vite build` and succeeds.

### Gotchas

- `langchain-hub` in `app/requirements.txt` is deprecated and no longer on PyPI. Install Python deps with: `pip install langgraph langchain_openai langchain_community langchain_anthropic pinecone-client langchain-pinecone pypdf langchain-text-splitters langchain-core fastapi pydantic uvicorn anthropic python-dotenv python-multipart` (skip `langchain-hub`).
- The Express server does not log "Server running on port 5050" — `app.listen` callback is empty. Verify with `curl http://localhost:5050/`.
- Frontend hardcodes `http://localhost:5050` for API calls; Express hardcodes `http://localhost:8000` for FastAPI proxy.
