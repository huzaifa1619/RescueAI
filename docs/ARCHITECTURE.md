# RescueAI architecture

## Frontend

`main.jsx` mounts React. `App.jsx` owns the route table and mounts `AppLayout` around Overview (`/`), Live Simulation (`/simulation`), Disaster Control (`/disaster-control`), Rescue Teams (`/rescue-teams`), AI Analytics (`/ai-analytics`), and Settings (`/settings`). The Module 00 initialization page is available at `/initialization`.

The layout shares backend health, session events, and interface preferences across command-center routes. `useBackendHealth` owns request lifecycle and retries. The API client in `services/` owns the base URL, timeout, and health contract. The event log records interface initialization and health outcomes with their local timestamps. Sidebar collapse, density, and reduced motion persist in localStorage. Base colors and typography live in `styles/index.css`, with shell, panel, spacing, and status tokens in `styles/command-center.css`.

`SimulationViewport` composes the PixiJS canvas, camera controls, graph and route overlays, inspector, legend, and mission controls. The layout loads the city through `useCity`; Overview uses the dashboard endpoint for operational metrics. Native fullscreen uses `/simulation?view=fullscreen` for the map-only layout, which also works when native fullscreen is unavailable.

The city renderer converts logical metres to screen geometry with `x′ = x − y` and `y′ = 0.54(x + y) − elevation`. The camera then translates and scales the projected scene. Layer order covers terrain, roads, landscaping, ground hazards and barriers, shadows, rescue routes, depth-sorted buildings and vehicles, elevated disaster effects, the graph overlay, selection, and labels. Screen-sized victim markers sit above the scenery and use short leaders to show exact ground locations. Hospitals and stations use landmark façades and labels. The viewer fits the whole city on load and restricts pan and zoom to the projected bounds. A resize observer keeps the canvas and camera aligned. Idle rendering is on demand. An active animation schedules one capped frame loop, and reduced motion uses fixed effects. Reset, replacement, and route exit cancel the old animation. React route cleanup also releases the renderer, canvas, pointer listeners, camera animation, and resize observer.

## Backend

`app/main.py` creates the FastAPI application and attaches middleware and routes. `core/config.py` owns metadata and local CORS configuration. `api/` contains HTTP handlers, `models/` holds Pydantic contracts, and `services/` coordinates the application workflow. FastAPI provides OpenAPI and structured responses for framework errors such as unknown routes.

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
| Route feasibility | Module 06 searches the current open-road graph between the assigned ambulance, victims, and hospital. Module 04 reports component-level isolation. |
| Resource allocation | Selecting concrete victims, vehicles, and destinations subject to resource constraints. This is the responsibility of Module 05. Inference leaves the scenario, vehicle state, and bed counts intact. |

Module 05 consumes ranked victims, effective hospital beds, and ambulance candidates from a complete `ReasoningResult` for the same scenario ID and revision. It joins those records to authoritative city access nodes and current open-road components. The reasoning and allocation modules use the existing Python, Pydantic, and NetworkX stack.

### Reasoning API and synchronization

| Endpoint | Response |
| --- | --- |
| `POST /api/ai/reason` | Runs inference for the supplied `scenario_id` and `revision`, or returns that revision's existing result. |
| `GET /api/ai/reasoning` | Current revision, status, and available result. |
| `GET /api/ai/rules` | Permanent rule definitions, including during standby. |
| `GET /api/ai/facts` | Observed facts and inferred facts with provenance for the current revision. |
| `GET /api/ai/semantic-network` | Nodes and relations for the current reasoning result. |

Generation, edits, and reset increment the scenario revision. Idempotent edits and AI event publication leave it unchanged. A scenario edit that commits during inference prevents publication of its obsolete result and log events. Cached inference is valid only for the exact revision. Map and Analytics hide obsolete results and ask for an explicit rerun. The observed view is rebuilt from the current snapshot before inference. Three summary events are normally published per completed run, with detailed evidence kept in Analytics. Reset clears the reasoning view, and the event history remains available for review within the same backend process.

## Constraint satisfaction and resource allocation

`algorithms/csp/solver.py` contains the generic recursive search. Its adapter checks candidate values, applies and undoes resource changes, and supplies resource overlaps and an optimistic bound. `algorithms/csp/rescue.py` builds the rescue problem from the real city, scenario, and reasoning result. `services/allocation.py` runs the existing reasoning service when needed, validates each result, and guards plan publication and acceptance against scenario changes.

Each waiting victim is one variable. Its initial domain is the Cartesian product of the city's ambulances and hospitals. Static filtering removes unavailable ambulances, ineligible or full hospitals, and pairs separated by blocked roads. `UNASSIGNED` is always a fallback and is excluded from real domain counts. Connectivity is checked between the actual three access nodes. Smaller connected components remain usable when they contain matching resources.

| Constraint | Enforcement |
| --- | --- |
| C01 victim uniqueness | One variable and at most one assignment per victim |
| C02 availability, C04 eligibility, C08 waiting status | Unary filters from the authoritative snapshot and reasoning |
| C03 ambulance capacity, C05 hospital capacity | Global counters for residual seats and effective beds |
| C06 ambulance access, C07 hospital access | Candidate filtering using open-road component membership |
| C09 revision and references | Matching IDs, complete reasoning, and final revision check under the scenario lock |
| C10 dispatch-wave destination | Assignments sharing an ambulance must share one hospital. Assigning the first victim binds that destination until its last seat reservation is undone. |

The objective is the tuple of assigned counts `(P1, P2, P3, P4)`, compared lexicographically. Standard mode uses stable priority and victim ID order. MRV picks the variable with the fewest currently feasible real pairs. In the third mode, a tie favors the variable interacting with the most remaining victims through a shared ambulance or hospital in their feasible domains. Priority and victim ID settle remaining ties. Each mode uses the same stable ordering of candidate pairs and puts the fallback last. The first equal-scoring incumbent under that mode's traversal wins the tie, so equivalent optimal assignments may differ across modes.

At each node the solver saves a feasible incumbent, since unvisited victims can take the fallback. The bound fills residual seats and beds in priority order using the number of remaining victims with feasible pairs. It relaxes destination coupling and other competition, so it can overestimate, and pruning occurs only when it cannot beat the incumbent. The default node cap is 3,000 and the default retained trace is 240 events. The API accepts 1–20,000 nodes and 0–1,000 trace events. Exhausted or safely bounded search proves the objective. A stopped search returns the incumbent with `limit_reached`. Zero assignable victims are a valid outcome.

For a worked example with one seat per ambulance and one bed per hospital, let A use V1/H1 or V1/H2, and let B use only V2/H1. Standard tries A at V1/H1 and initially finds one assignment. Backtracking restores the bed at H1. A at V1/H2 then permits B at V2/H1 and raises the optimum to two. MRV chooses B first because its domain has one real pair. An independent test gives four variables equally sized domains and verifies that degree selects the one sharing a resource with the most remaining variables.

### Allocation API and routing handoff

| Method and path | Purpose |
| --- | --- |
| `GET /api/ai/allocation` | Current plan and lifecycle status for the authoritative revision |
| `POST /api/ai/allocation/solve` | Propose a plan for `scenario_id` and `revision`, using `standard`, `mrv`, or `mrv_degree` |
| `POST /api/ai/allocation/compare` | Measure all three modes on the same inputs, objective, and node budget without replacing the plan |
| `GET /api/ai/allocation/constraints` | Definitions and examples for C01–C10 |
| `GET /api/ai/allocation/trace` | Current plan ID, revision, retained trace, and truncation flag |
| `POST /api/ai/allocation/accept` and `/clear` | Update or remove the proposal for the supplied `plan_id`, `scenario_id`, and `revision` |

Each accepted assignment supplies `victim_id`, `ambulance_id`, `hospital_id`, `priority`, and the three road-access nodes. Module 06 groups assignments by ambulance and uses the matching open-road snapshot. One ambulance has one receiving hospital per wave.

Solving and acceptance leave actual positions, beds, and victim status unchanged. Planned arrivals and projected remaining beds live in the plan. Real edits increment the revision and invalidate the proposal, and the frontend discards revision-mismatched results. Search runs outside the scenario lock, with a final atomic revision check before publication. Comparison counts visited nodes, attempts (including fallback), dynamic constraint evaluations and failures, backtracks, and pruning decisions. Static filtering evidence lives in the domain explorer. Trace truncation does not truncate the search or its counters. Module 07 supplies current ambulance access nodes and actual beds for subsequent waves.

## Intelligent route optimization

The routing service reads the existing undirected graph of 64 intersections and 112 roads, then excludes closed roads using the active scenario. Searches use the stored `travel_cost`. BFS expands a FIFO frontier to minimize edge count and sums the actual weights along its final path. UCS orders its heap by accumulated cost. A* orders by `g + h`, using Euclidean distance in city coordinates times the smallest open-edge cost per unit of geometric distance. Each edge costs at least that scaled distance, so the triangle inequality makes the heuristic consistent and admissible. The scale is zero when no nonzero bound is available. Weighted search skips stale queue entries and uses cost and node ID to break ties deterministically.

Each mission uses the allocated ambulance and hospital, with legs through the victims' existing road-access nodes. The selected algorithm evaluates both pickup orders for two victims. Higher medical priority goes first when feasible. Equal-priority pickups favor lower actual route cost, with victim ID order resolving a tie. Comparison fixes the same graph and ordered stops across all three algorithms. It uses the current route plan's stops when available, otherwise priority and victim ID order. The approved Analytics UI labels these measurements as planning expansions for both pickup-order searches and fixed-order expansions for comparison. Route-cost and edge totals cover complete missions.

| Method and path | Purpose |
| --- | --- |
| `GET /api/ai/routing` | Current lifecycle status and available plan |
| `POST /api/ai/routing/solve` | Plan routes for the current accepted allocation with `bfs`, `ucs`, or `astar` |
| `POST /api/ai/routing/compare` | Compare the same ordered missions without replacing the active plan |
| `POST /api/ai/routing/accept` and `/clear` | Accept a complete plan or clear a current plan by ID |

Write requests supply `scenario_id`, `revision`, and `allocation_id`. Accept and clear also supply `plan_id`. Routing is ready after allocation acceptance. Generation yields a reviewable, partial, or failed plan. Scenario edits, reset, and allocation replacement or clear invalidate old routes. The scenario lock makes publication and acceptance conditional on the same revision and allocation ID. Live Simulation draws only complete missions on the actual roads, with route colors, pickup markers, isolation, and direction arrows. The event log records planning outcomes and invalidation, and Analytics shows the expanded node order and up to 12 representative weighted queue expansions per leg.

Module 07 validates and consumes the current accepted route plan at dispatch. Routing is in-memory and covers one wave per ambulance. Displayed route cost uses graph weights. Execution advances on a separate simulation clock using physical road length.

## Intelligent rescue agents

Each assigned ambulance runs a goal-based finite-state machine in `agents/rescue.py`. Dispatch binds the accepted stops and legs. The agent perceives its road position, next stop, road closures, free seats, and hospital availability. It moves to the current stop, verifies a pickup or admission, and transitions to its next leg, completion, or a safe wait. Unassigned ambulances remain on standby. The execution API retains recent decisions and reasons for AI Analytics and records operational milestones in the filterable Rescue Execution log.

The application lifespan runs one 100 ms backend heartbeat. Playback at 0.25×, 0.5×, 1× (default), 2×, or 4× varies how often fixed 100 ms simulation ticks run. Simulated movement remains at a nominal 40 city units per simulated second. A paused wave advances only when stepped, by half a simulated second per step. All operational mutations share the scenario lock. Pickup changes a waiting victim to onboard. Hospital transport marks passengers as transporting. Admission atomically verifies eligibility and remaining beds, consumes one bed per admitted passenger, and makes the ambulance available at that hospital's road-access node. Progress counts admissions.

Starting requires waiting victims, a current accepted allocation, and a current accepted route. Dispatch records the handoff and retires the planning records as current proposals. The active wave retains its mission copy and blocks competing planning and destructive environment edits while running or paused. Roads can still be edited. An ambulance already on a newly affected road segment clears that segment to its far node before reevaluating its remaining route. It enters only open segments. Replanning uses the selected search algorithm and keeps the original hospital and remaining pickup order. An unreachable or ineligible destination causes a wait with passengers retained. Agents retry when relevant road access or hospital eligibility changes. Execution reports current-wave and incident-wide completed missions separately.

The first wave starts at the ambulances' road-access nodes. Later waves start at each vehicle's actual last destination. The map interpolates within the current authorized segment and reuses the city scene. Agents move independently at fixed speed, and pickups and admissions occur at road-access nodes. Hospital assignments stay fixed within a wave, and occupied beds stay occupied until reset. State persists for the backend process. Confirmed execution reset restores the original incident state and retains the log.

| Method and path | Purpose |
| --- | --- |
| `GET /api/ai/execution` | Wave, scenario revision, road positions, onboard and admitted victims, and operational counts |
| `POST /api/ai/execution/start` | Dispatch using `scenario_id`, `revision`, and `route_plan_id` |
| `POST /api/ai/execution/pause`, `/resume`, and `/step` | Control live progression or advance one paused step |
| `POST /api/ai/execution/speed` | Set `speed` to 0.25, 0.5, 1, 2, or 4 |
| `POST /api/ai/execution/reset` | Restore the pre-execution scenario with `confirmed: true` |
| `POST /api/ai/execution/next-wave` | Refresh inference and propose a CSP allocation using remaining waiting victims and actual resources |

Each new proposal goes through the existing approval and routing controls. A proposal with no feasible assignments reports that the remaining waiting victims cannot currently be reached or accommodated.

## Operational analytics dashboard

Overview uses the read-only `GET /api/dashboard` endpoint. The dashboard service captures the current scenario, execution counters and history, and existing AI results under the services' locks. It holds the captured snapshot while deriving metrics and releases the locks before serializing the response. Overview refreshes when existing application events, scenario revisions, or agent state transitions change. Reading the dashboard runs no reasoning, allocation, routing, or comparisons.

| Metric | Definition and source |
| --- | --- |
| Rescue success | Admitted victims divided by all incident victims. Standby and zero victims display 0%. |
| Current waiting priorities | The inference result for the exact active revision. An older or incomplete result carries a status without current priority values. |
| Fleet occupancy | Actual onboard passengers divided by the fleet's configured seats. Planned assignments count only in the CSP summary. |
| Hospital capacity | Effective beds equal remaining beds plus actual admissions. The gap between configured and effective capacity represents unavailable beds after damage. |
| Rescue timeline and waves | Execution records cumulative admissions at simulation ticks and writes one summary per completed wave. Running speed and deliberate paused steps advance simulated time. Time between waves and normal pause time do not. Wave history counts missions that entered a blocked state at least once. |
| AI measurements | The latest recorded result for each technique has its scenario revision and freshness. Dispatch marks its planning results as used. The retained comparison uses fixed ordered stops and one graph snapshot per comparison run. |

Scenario replacement and reset clear the displayed wave and admission history. Confirmed execution reset also clears the dashboard's earlier AI measurements for that incident. The dashboard retains only the latest measurement per technique and the latest comparison in memory. It uses the shared event history for recent activity.

## Final integration

Overview, Live Simulation, Rescue Teams, and AI Analytics display a contextual next action from their shared scenario, inference, allocation, routing, and execution state. The guidance links to existing controls. The API keeps each approval and execution transition revision-checked. A proposal with zero feasible assignments stays available for inspection and returns a conflict on acceptance. After dispatch, the execution service owns the mission copy while the planning records become historical.

The frontend refreshes city and scenario reads when backend health returns online. Recovery reads authoritative state after a failed mutation and leaves retries to the operator. Rescue Teams uses the ambulance's latest road-access node when displaying operational resources outside a proposal.

The Windows launcher resolves both servers relative to its own location. Its default ports are 8000 and 5175. If supplied, `RESCUEAI_BACKEND_PORT` and `RESCUEAI_FRONTEND_PORT` select distinct local ports. The launcher supplies the workers with the corresponding API URL and CORS origin, checks occupancy before opening the terminals, and waits for both HTTP endpoints before opening the browser. [Installation and startup](../README.md#install-on-windows)

## Simulation engine responsibilities

The disaster service keeps one in-memory snapshot per FastAPI process. A lock serializes mutation and snapshot publication. Generation replaces the active scenario. Reset clears it, restoring the base city while retaining the environment event log during the same process. Restarting FastAPI clears both the incident and its event history. The snapshot includes explicit hospital and vehicle availability, building impacts, hazard zones, and blocked roads. The React layout shares that snapshot across map routes and the configuration form.

A 32-bit seed drives the positions, impacts, and severities. Reusing a seed with the same configuration reproduces those fields. Scenario IDs and creation times are issued on each generation. Victim IDs are scoped to a scenario. Victims expose world position, severity, rescue status, an associated road node, an optional building or hazard zone, and the creation time. Manual placement requires an outdoor point inside the city near a street or sidewalk.

The scenario snapshot includes current hospital availability, even in standby. Each hospital reports `configured_capacity`, effective `available_capacity`, `status`, and `accepts_rescues`. Any hospital affected by fire, or a hospital with high earthquake or flood impact, closes with zero effective beds. Medium earthquake or flood impact limits effective beds to half the configured count. Low impact limits it to three quarters. Limited capacities round down. A hospital with zero effective beds cannot accept rescues, including an operational hospital configured with zero beds. Reset restores all hospitals and the base capacity of 116 beds.

Allocation uses `accepts_rescues` and `available_capacity` from the current scenario snapshot and keeps assignments within effective capacity. Routing uses the receiving hospital's `road_node` and the current open roads. The execution service adjusts occupancy on admission. The city API describes the immutable baseline.

The flood view builds one procedural translucent surface from the flooded road corridors, clipped to the city platform. The shoreline, ripples, and flowing highlights render below buildings, ambulances, and victim markers. The renderer caches static scenery at ordinary zoom, keeps detailed geometry at high zoom, and updates reused ripple and particle shapes. Scenario edits only rebuild the geometry they change.

The current scenario records victims, affected buildings, available resources, and completed vehicle road positions. Operational graph components expose isolated regions. Hazard animation uses scenario facts, while graph costs retain their base weights and road closures control traversal. The execution service holds in-progress ambulance poses and mission state.

PixiJS renders live ambulance positions, color-coded active and completed routes, and the current incident effects. Inspectors show operational vehicle and hospital data.

## Communication

The command center and initialization screen send `GET /api/health` directly to FastAPI through the configurable API client. The command center also requests `GET /api/city` and `GET /api/scenario`. Dedicated read-only endpoints expose the city graph, hospitals, rescue stations, and rescue vehicles.

| Method and path | Scenario action |
| --- | --- |
| `POST /api/scenario/generate` | Validate configuration and publish a new incident |
| `POST /api/scenario/reset` | Clear the active incident and restore base availability |
| `PATCH /api/scenario/roads/{road_id}` | Set accessibility and recompute operational components |
| `POST /api/scenario/victims` | Validate ground placement and add a waiting victim |
| `DELETE /api/scenario/victims/{victim_id}` | Remove a waiting victim |

Scenario mutations return the same snapshot shape as `GET /api/scenario`. If a mutation response is lost or an edit finds the server state has changed, the client fetches that snapshot and reports the original failure. It disables further writes when the refresh cannot confirm the current state. The browser polls REST endpoints for live execution and scenario updates.
