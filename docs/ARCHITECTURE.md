# RescueAI architecture

## Frontend

`main.jsx` mounts React. `App.jsx` owns the route table and mounts `AppLayout` around Overview (`/`), Live Simulation (`/simulation`), Disaster Control (`/disaster-control`), Rescue Teams (`/rescue-teams`), AI Analytics (`/ai-analytics`), and Settings (`/settings`). The Module 00 initialization page is available at `/initialization`.

The layout shares backend health, session events, and interface preferences across command-center routes. `useBackendHealth` owns request lifecycle and retries. The API client in `services/` owns the base URL, timeout, and health contract. The event log records interface initialization and health outcomes with their local timestamps. Sidebar collapse, density, and reduced motion persist in localStorage. Base colors and typography live in `styles/index.css`, with shell, panel, spacing, and status tokens in `styles/command-center.css`.

`SimulationViewport` composes the PixiJS canvas, camera controls, graph toggle, inspector, legend, and reserved mission controls. Overview and Live Simulation use the same city response loaded by `useCity` in the layout. Native fullscreen uses `/simulation?view=fullscreen` for the map-only layout, which also works when native fullscreen is unavailable.

The city renderer converts logical metres to screen geometry with `x′ = x − y` and `y′ = 0.54(x + y) − elevation`. The camera then translates and scales the projected scene. Layer order covers terrain, roads, landscaping, shadows, reserved rescue routes, depth-sorted buildings and vehicles, reserved disaster effects, the graph overlay, selection, and labels. Hospitals and stations use landmark façades and labels, and vehicle labels remain visible above the scene. The viewer fits the whole city on load and restricts pan and zoom to the projected bounds. A resize observer keeps the canvas and camera aligned. Rendering is on demand, and React route cleanup releases the renderer, canvas, pointer listeners, camera animation, and resize observer.

## Backend

`app/main.py` creates the FastAPI application and attaches middleware and routes. `core/config.py` owns metadata and local CORS configuration. `api/` contains HTTP handlers, and `models/` holds Pydantic contracts. FastAPI provides OpenAPI and structured responses for framework errors such as unknown routes. Future orchestration belongs in `services/`.

`services/city.py` defines the deterministic Rescue City layout and builds an undirected NetworkX graph. Nodes have stable IDs, world coordinates, junction types, and incident road IDs. Edges have IDs, endpoints, Euclidean length in metres, travel cost in seconds, road class, road width in metres, and an initial open state. The renderer derives carriageways and crossings from the same road centers and widths while the overlay follows the unchanged graph centerlines. NetworkX stores the travel cost as `weight`. Pydantic response models define footprints, buildings, hospitals, stations, and vehicles. Hospitals and stations reference both their buildings and accessible graph nodes. Vehicles reference their station and access node and supply a world-space heading for projected ambulance geometry. The city builder accepts hospital and vehicle capacity overrides.

The read-only API serializes a shared immutable city snapshot. Add future scenario and dispatch state alongside that snapshot, keyed by entity ID, and create a scenario-specific graph when road availability changes. The renderer can use those states in its existing effect and route layers while preserving the original terrain and road coordinates.

## AI engine responsibilities

The Python packages under `algorithms/` reserve separate locations for graph search, resource allocation with CSP and backtracking, and rule-based reasoning. These algorithms will consume simulation state and return decisions or candidate plans. The `agents/` package will manage rescue agents and coordinate replanning as conditions change.

## Simulation engine responsibilities

The future backend simulation will maintain authoritative incidents, victims, teams, road availability, and simulation time. It will apply decisions and emit state updates. PixiJS will render the state in the browser and handle viewport interactions and animation. Routing, allocation, and victim prioritization will run in Python independently of animation timing.

Subsequent PixiJS work will extend the existing city, camera, and inspector with:

- Smooth rescue vehicle movement and visible emergency lights.
- Animated fire and smoke, flooded roads, visible earthquake damage, and clear blocked-road markings.
- Color-coded victim severity, hospital occupancy indicators, glowing rescue routes, and animated route recalculation.
- Live visualization of AI decisions and persistent visual distinction between rescue entities and city scenery.

All rendered entities and effects must reflect authoritative simulation state. The rendering layer will stay on PixiJS.

## Communication

The command center and initialization screen send `GET /api/health` directly to FastAPI through the configurable API client. The command center also requests `GET /api/city`. Dedicated read-only endpoints expose the same graph, hospitals, rescue stations, and rescue vehicles. Later modules can use REST for commands and snapshots and introduce a WebSocket transport for live state updates.
