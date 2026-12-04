# RescueAI architecture

## Frontend

`main.jsx` mounts React. `App.jsx` owns the route table and mounts `AppLayout` around Overview (`/`), Live Simulation (`/simulation`), Disaster Control (`/disaster-control`), Rescue Teams (`/rescue-teams`), AI Analytics (`/ai-analytics`), and Settings (`/settings`). The Module 00 initialization page is available at `/initialization`.

The layout shares backend health, session events, and interface preferences across command-center routes. `useBackendHealth` owns request lifecycle and retries. The API client in `services/` owns the base URL, timeout, and health contract. The event log records interface initialization and health outcomes with their local timestamps. Sidebar collapse, density, and reduced motion persist in localStorage. Base colors and typography live in `styles/index.css`, with shell, panel, spacing, and status tokens in `styles/command-center.css`.

`SimulationViewport` composes the PixiJS canvas, camera controls, graph toggle, inspector, legend, and reserved mission controls. Overview and Live Simulation use the same city response loaded by `useCity` in the layout. Native fullscreen uses `/simulation?view=fullscreen` for the map-only layout, which also works when native fullscreen is unavailable.

The city renderer converts logical metres to screen geometry with `x′ = x − y` and `y′ = 0.54(x + y) − elevation`. The camera then translates and scales the projected scene. Layer order covers terrain, roads, landscaping, ground hazards and barriers, shadows, reserved rescue routes, depth-sorted buildings and vehicles, elevated disaster effects, the graph overlay, selection, and labels. Screen-sized victim markers sit above the scenery and use short leaders to show exact ground locations. Hospitals and stations use landmark façades and labels. The viewer fits the whole city on load and restricts pan and zoom to the projected bounds. A resize observer keeps the canvas and camera aligned. Idle rendering is on demand. An active animation schedules one capped frame loop, and reduced motion uses fixed effects. Reset, replacement, and route exit cancel the old animation. React route cleanup also releases the renderer, canvas, pointer listeners, camera animation, and resize observer.

## Backend

`app/main.py` creates the FastAPI application and attaches middleware and routes. `core/config.py` owns metadata and local CORS configuration. `api/` contains HTTP handlers, and `models/` holds Pydantic contracts. FastAPI provides OpenAPI and structured responses for framework errors such as unknown routes. Future orchestration belongs in `services/`.

`services/city.py` defines the deterministic Rescue City layout and builds an undirected NetworkX graph. Nodes have stable IDs, world coordinates, junction types, and incident road IDs. Edges have IDs, endpoints, Euclidean length in metres, travel cost in seconds, road class, road width in metres, and an initial open state. The renderer derives carriageways and crossings from the same road centers and widths while the overlay follows the unchanged graph centerlines. NetworkX stores the travel cost as `weight`. Pydantic response models define footprints, buildings, hospitals, stations, and vehicles. Hospitals and stations reference both their buildings and accessible graph nodes. Vehicles reference their station and access node and supply a world-space heading for projected ambulance geometry. The city builder accepts hospital and vehicle capacity overrides.

The read-only city API serializes a shared immutable city snapshot. Scenario state references the same entity IDs and coordinates. Road edits filter a graph copy and expose accessible edge IDs and connected components. The original topology, weights, and blocked flags stay intact.

## AI engine responsibilities

The Python packages under `algorithms/` reserve separate locations for graph search, resource allocation with CSP and backtracking, and rule-based reasoning. These algorithms will consume simulation state and return decisions or candidate plans. The `agents/` package will manage rescue agents and coordinate replanning as conditions change.

## Simulation engine responsibilities

The disaster service keeps one in-memory snapshot per FastAPI process. A lock serializes mutation and snapshot publication. Generation replaces the active scenario. Reset clears it, restoring the base city while retaining the environment event log during the same process. Restarting FastAPI clears both the incident and its event history. The snapshot includes explicit hospital and vehicle availability, building impacts, hazard zones, and blocked roads. The React layout shares that snapshot across map routes and the configuration form.

A 32-bit seed drives the positions, impacts, and severities. Reusing a seed with the same configuration reproduces those fields. Scenario IDs and creation times are issued on each generation. Victim IDs are scoped to a scenario. Victims expose world position, severity, waiting status, an associated road node, an optional building or hazard zone, and the creation time. Manual placement requires an outdoor point inside the city near a street or sidewalk.

The scenario snapshot includes current hospital availability, even in standby. Each hospital reports `configured_capacity`, effective `available_capacity`, `status`, and `accepts_rescues`. Any hospital affected by fire, or a hospital with high earthquake or flood impact, closes with zero effective beds. Medium earthquake or flood impact limits effective beds to half the configured count. Low impact limits it to three quarters. Limited capacities round down. A hospital with zero effective beds cannot accept rescues, including an operational hospital configured with zero beds. Reset restores all hospitals and the base capacity of 116 beds.

Future allocation must use `accepts_rescues` and `available_capacity` from the current scenario snapshot and keep assignments within the effective capacity. Join `hospital_id` to the immutable city hospital to locate its `road_node`. Future routing must verify that node is reachable from the relevant origin using the latest accessible road IDs and graph components. The city API describes the immutable baseline. Module 03 does not reserve beds or change occupancy during a rescue.

The flood view builds one procedural translucent surface from the flooded road corridors, clipped to the city platform. The shoreline, ripples, and flowing highlights render below buildings, ambulances, and victim markers. The renderer caches static scenery at ordinary zoom, keeps detailed geometry at high zoom, and updates reused ripple and particle shapes. Scenario edits only rebuild the geometry they change.

Future AI modules can use `ScenarioSnapshot.scenario` for the current victims, affected buildings, and available resources. They can join stable road node and entity IDs with the immutable city response. Operational graph components expose isolated regions. Hazard animation uses scenario facts, while graph costs retain their base weights and road closures control traversal. Victims remain waiting and vehicles remain stationary until rescue execution is implemented.

Subsequent PixiJS work will extend the existing city, camera, and inspector with:

- Smooth rescue vehicle movement and visible emergency lights.
- Hospital occupancy changes, glowing rescue routes, and animated route recalculation.
- Live visualization of AI decisions and persistent visual distinction between rescue entities and city scenery.

All rendered entities and effects must reflect authoritative simulation state. The rendering layer will stay on PixiJS.

## Communication

The command center and initialization screen send `GET /api/health` directly to FastAPI through the configurable API client. The command center also requests `GET /api/city` and `GET /api/scenario`. Dedicated read-only endpoints expose the city graph, hospitals, rescue stations, and rescue vehicles.

| Method and path | Scenario action |
| --- | --- |
| `POST /api/scenario/generate` | Validate configuration and publish a new incident |
| `POST /api/scenario/reset` | Clear the active incident and restore base availability |
| `PATCH /api/scenario/roads/{road_id}` | Set accessibility and recompute operational components |
| `POST /api/scenario/victims` | Validate ground placement and add a waiting victim |
| `DELETE /api/scenario/victims/{victim_id}` | Remove a waiting victim |

Mutations return the same snapshot shape as `GET /api/scenario`. If a mutation response is lost or an edit finds the server state has changed, the client fetches that snapshot and reports the original failure. It disables further writes when the refresh cannot confirm the current state. An older backend response prompts a restart so its capacity fields cannot be mistaken for current operational state. Later modules can add WebSocket transport for live state updates.
