# RescueAI architecture

## Frontend

`main.jsx` mounts React. `App.jsx` owns the route table, currently containing the initialization page at `/`. The page renders status rows from `components/` and reads connection state from `hooks/useBackendHealth.js`. The hook owns request lifecycle and retry behavior, and the API client in `services/` owns the base URL, timeout, and health contract. Shared colors and typography live in the Tailwind theme in `styles/index.css`.

The `layouts/`, `simulation/`, `assets/`, and `utils/` directories reserve locations for shared layout, PixiJS rendering, assets, and utilities as features are added. Framer Motion and Recharts are available for the later interaction and analytics modules.

## Backend

`app/main.py` creates the FastAPI application and attaches middleware and routes. `core/config.py` owns metadata and local CORS configuration. `api/` contains HTTP handlers, and `models/` holds Pydantic contracts. FastAPI provides OpenAPI and structured responses for framework errors such as unknown routes. Future orchestration belongs in `services/`.

## AI engine responsibilities

The Python packages under `algorithms/` reserve separate locations for graph search, resource allocation with CSP and backtracking, and rule-based reasoning. These algorithms will consume simulation state and return decisions or candidate plans. The `agents/` package will manage rescue agents and coordinate replanning as conditions change.

## Simulation engine responsibilities

The future backend simulation will maintain authoritative incidents, victims, teams, road availability, and simulation time. It will apply decisions and emit state updates. PixiJS will render the state in the browser and handle viewport interactions and animation. Routing, allocation, and victim prioritization will run in Python independently of animation timing.

## Communication

The initialization screen sends `GET /api/health` directly to FastAPI through the configurable API client. Later modules can use REST for commands and snapshots and introduce a WebSocket transport for live state updates. The API layer will translate transport requests into backend service calls, and the renderer will consume state and decision outputs.
