# RescueAI architecture

## Frontend

`main.jsx` mounts React. `App.jsx` owns the route table and mounts `AppLayout` around Overview (`/`), Live Simulation (`/simulation`), Disaster Control (`/disaster-control`), Rescue Teams (`/rescue-teams`), AI Analytics (`/ai-analytics`), and Settings (`/settings`). The Module 00 initialization page is available at `/initialization`.

The layout shares backend health, session events, and interface preferences across command-center routes. `useBackendHealth` owns request lifecycle and retries. The API client in `services/` owns the base URL, timeout, and health contract. The event log records interface initialization and health outcomes with their local timestamps. Sidebar collapse, density, and reduced motion persist in localStorage. Base colors and typography live in `styles/index.css`, with shell, panel, spacing, and status tokens in `styles/command-center.css`.

`SimulationViewport` composes the map, legend, and reserved controls. The SVG `CityPreview` component renders static illustration geometry without a simulation state or route graph. Module 02 can replace that component with a PixiJS renderer inside the same viewport. Native fullscreen uses `/simulation?view=fullscreen` for the map-only layout, which also works when native fullscreen is unavailable.

## Backend

`app/main.py` creates the FastAPI application and attaches middleware and routes. `core/config.py` owns metadata and local CORS configuration. `api/` contains HTTP handlers, and `models/` holds Pydantic contracts. FastAPI provides OpenAPI and structured responses for framework errors such as unknown routes. Future orchestration belongs in `services/`.

## AI engine responsibilities

The Python packages under `algorithms/` reserve separate locations for graph search, resource allocation with CSP and backtracking, and rule-based reasoning. These algorithms will consume simulation state and return decisions or candidate plans. The `agents/` package will manage rescue agents and coordinate replanning as conditions change.

## Simulation engine responsibilities

The future backend simulation will maintain authoritative incidents, victims, teams, road availability, and simulation time. It will apply decisions and emit state updates. PixiJS will render the state in the browser and handle viewport interactions and animation. Routing, allocation, and victim prioritization will run in Python independently of animation timing.

The future PixiJS scene must support:

- Detailed isometric or 2.5D city rendering, interactive zoom and pan, and entity selection and inspection.
- Smooth rescue vehicle movement and visible emergency lights.
- Animated fire and smoke, flooded roads, visible earthquake damage, and clear blocked-road markings.
- Color-coded victim severity, hospital occupancy indicators, glowing rescue routes, and animated route recalculation.
- Live visualization of AI decisions and persistent visual distinction between rescue entities and city scenery.

All rendered entities and effects must reflect authoritative simulation state. The rendering layer will stay on PixiJS.

## Communication

The command center and initialization screen send `GET /api/health` directly to FastAPI through the configurable API client. Later modules can use REST for commands and snapshots and introduce a WebSocket transport for live state updates. The API layer will translate transport requests into backend service calls, and the renderer will consume state and decision outputs.
