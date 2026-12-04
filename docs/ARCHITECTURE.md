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

The symbolic reasoning subsystem lives in `app/ai`. `scenario_facts.py` translates the authoritative scenario, immutable city references, and operational road components into observed facts. `facts.py` defines predicates, ordered arguments, variable patterns, rules, and evidence. `knowledge_base.py` holds 20 permanent declarative rules. `working_memory.py` indexes unique facts by predicate and stores provenance. `inference_engine.py` matches and executes rules independently of the disaster model. `reasoning_service.py` owns scenario integration and the published results.

### Facts and inference

A fact is a predicate and an ordered tuple of symbols or numbers, such as `severity(VIC-01, critical)` or `available_beds(H01, 0)`. Rule terms beginning with `?` bind to observed or inferred values. A repeated variable must keep the same value across all conditions. Initial facts come from the current snapshot. Each inferred fact keeps its supporting facts, rule ID, and pass for every distinct derivation.

| Facts | Predicates |
| --- | --- |
| Incident and hazard geometry | `is_a`, `disaster_type`, `disaster_intensity`, `position`, `zone_type`, `zone_intensity`, `zone_radius`, `part_of`, `inside_zone`, `on_flooded_road`, `road_hazard`, `damage_level`, `affected_by` |
| Victims, roads, and regions | `severity`, `status`, `located_at`, `near_building`, `connects`, `road_status`, `node_region`, `main_region`, `isolated_region` |
| Hospital and vehicle observations | `occupies`, `hospital_status`, `configured_beds`, `available_beds`, `hospital_accepts_rescues`, `has_available_beds`, `belongs_to`, `vehicle_capacity`, `vehicle_status` |
| Inferred conclusions | `immediate_medical_need`, `urgent_medical_need`, `routine_medical_need`, `environmental_danger`, `priority_candidate`, `compounded_risk`, `hospital_ineligible`, `hospital_eligible`, `hospital_eligible_limited`, `dispatch_candidate`, `dispatch_unavailable`, `accessibility_warning` |

Each pass matches the rules against the facts available at its start. It adds conclusions after matching, so those facts can satisfy conditions in the next pass. Rule IDs and fact order give stable trace ordering. Each distinct rule and support tuple fires at most once, even when rules form a cycle. When there are no new facts, inference has reached a fixed point. If reasoning reaches the pass limit before the fixed point, the service returns `limit_reached` with partial evidence and withholds final priorities and eligibility. Set `RESCUEAI_REASONING_MAX_PASSES` to override the default of 32. Every trace row includes actual bindings, matched facts, and whether the conclusion was newly added.

### Worked example

1. Working memory contains `severity(VIC-01, critical)` and `status(VIC-01, waiting)`.
2. In pass 1, R01 binds `?victim` to `VIC-01` and infers `immediate_medical_need(VIC-01)` from those facts.
3. In pass 2, R07 matches that conclusion and infers `priority_candidate(VIC-01, P1)`. When the same victim also has `environmental_danger(VIC-01)`, R10 derives P2 and R11 records compounded risk. The queue chooses P1 as the highest urgency and retains the supporting rules.

The isolated Python test also derives `candidate(a)` in three passes, then verifies that a cyclic rule cannot add an already-observed fact. Analytics replays the backend executions and shows progressive working memory. A NetworkX multigraph separately represents semantic subjects, predicates, and objects. Its explorer starts with one victim and shows that entity's immediate relationships. Nodes can be followed from the graph or selected from a list. This graph is distinct from the weighted physical road network.

### Policy and handoff

| Rules | Outcomes |
| --- | --- |
| R01–R03 | Immediate, urgent, or routine medical need for waiting victims by severity |
| R04–R06 | Danger inferred from fire zone membership, an affected flood corridor, or high-intensity earthquake zone membership |
| R07–R11 | P1 for critical, P3 for moderate, P4 for minor, P2 for environmental danger, and a fact for compounded critical risk |
| R12–R16 | Hospital exclusion for closure, zero beds, or refusal, plus eligibility for operational and limited hospitals that accept rescues and have beds |
| R17–R18 | Ambulance dispatch candidacy follows scenario availability |
| R19–R20 | Victim and hospital access warnings for nodes outside the main connected road component |

The queue takes the highest applicable urgency. Ties favor danger, injury severity, then lexical victim ID. Accessibility is reported independently of medical urgency. Fire and earthquake membership use the actual ground position and zone radius. Flood exposure uses the actual mapped roads, with a three-metre margin beyond the carriageway. Components describe connectivity and do not establish a route from a particular origin. The illustrative priorities are for a simulated incident.

| Decision | Meaning and source |
| --- | --- |
| Medical priority | The rule-derived urgency of a waiting victim. Hazard exposure can raise urgency. A disconnected access node carries a separate warning. |
| Operational eligibility | A hospital can receive victims when it accepts rescues and has effective beds. An available ambulance is a dispatch candidate with a known carrying capacity. Both are candidate classifications. |
| Route feasibility | Travel from a specific origin to a destination through the current open-road graph. Module 04 reports component-level isolation. Route validation and optimization belong to Module 06. |
| Resource allocation | Selecting concrete victims, vehicles, and destinations subject to resource constraints. This is the responsibility of Module 05. Inference leaves the scenario, vehicle state, and bed counts intact. |

Module 05 can consume the ranked victims, hospital eligibility with effective bed counts, and ambulance candidates with carrying capacity from `ReasoningResult`. Use a complete result carrying the same scenario ID and revision as the latest authoritative snapshot. `GET /api/city` supplies stable entity IDs and access nodes, and `GET /api/scenario` supplies current open-road IDs and connected components. Join these records by ID when checking resource constraints and reporting disconnected candidates. The reasoning engine uses the existing Python, Pydantic, and NetworkX stack.

### Reasoning API and synchronization

| Endpoint | Response |
| --- | --- |
| `POST /api/ai/reason` | Runs inference for the supplied `scenario_id` and `revision`, or returns that revision's existing result. |
| `GET /api/ai/reasoning` | Current revision, status, and available result. |
| `GET /api/ai/rules` | Permanent rule definitions, including during standby. |
| `GET /api/ai/facts` | Observed facts and inferred facts with provenance for the current revision. |
| `GET /api/ai/semantic-network` | Nodes and relations for the current reasoning result. |

Generation, edits, and reset increment the scenario revision. Idempotent edits and AI event publication leave it unchanged. A scenario edit that commits during inference prevents publication of its obsolete result and log events. Cached inference is valid only for the exact revision. Map and Analytics hide obsolete results and ask for an explicit rerun. The observed view is rebuilt from the current snapshot before inference. Three summary events are normally published per completed run, with detailed evidence kept in Analytics. Reset clears the reasoning view, and the event history remains available for review within the same backend process.

The Python packages under `algorithms/` remain available for future graph search and CSP work. The `agents/` package is reserved for future rescue agents and replanning.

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
