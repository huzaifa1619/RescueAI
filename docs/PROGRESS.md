# RescueAI progress

## Module 00 · Project Setup & Architecture

Module 00 is complete and its checkpoint is included in `origin/main`.

| Check | Result |
| --- | --- |
| Windows tooling | Node.js 22.23.5, npm 11.2.0, Python 3.14.0, Git 2.52.0 |
| Dependency installation | Frontend dependencies installed with the npm lockfile. Backend dependencies installed in `backend/.venv` and `pip check` passed. |
| Local startup | Vite started on port 5173 and Uvicorn started on port 8000. |
| Live API | `GET /api/health` returned HTTP 200 with the expected service, version, status, and module. Swagger UI responded at `/docs`. |
| Browser integration | Headless Chrome showed the loading state, a successful connection, a failed connection after stopping FastAPI, and recovery after restarting FastAPI and selecting Retry connection. The 320px viewport had no horizontal overflow. |
| Automated checks | Seven backend tests passed. Frontend lint and production build passed. |
| Git hygiene | The module tracks source, documentation, the environment example, and the npm lockfile. Local environments, installed dependencies, caches, and build output are ignored. |

### Scope at the Module 00 checkpoint

The health check runs on page load and manual retry. It verifies API availability. City rendering, simulation, AI decisions, analytics, and live WebSocket updates are planned for later modules.

## Module 01 · Application Layout, Navigation & Visual Identity

**MANUALLY TESTED AND APPROVED**

The command center has six routes, a collapsible desktop sidebar with tooltips, a mobile navigation drawer, live backend status with retry, and a session event log. Overview and Live Simulation share an original isometric SVG city and map legend. Live Simulation adds a focused fullscreen layout and collapsible mission, team, and event panels. Disaster Control, Rescue Teams, and AI Analytics provide configuration or empty states. Settings persists sidebar, motion, and density preferences in localStorage.

| Check | Result |
| --- | --- |
| Navigation | Headless Chrome verified all six routes, active navigation, direct refresh, keyboard access to collapsed navigation tooltips, and mobile drawer dismissal through navigation and Escape. |
| Interface controls | Sidebar and information panels collapsed and expanded. All three preferences persisted on refresh and reset to defaults. |
| Fullscreen | Native fullscreen entered from both the header and viewport. Surrounding panels were hidden and the map expanded. The viewport button and browser exit restored the Live Simulation layout. |
| Backend integration | The live API returned HTTP 200. A real FastAPI shutdown showed the offline state and logged the failed check. Restart and retry showed the online state and logged the connection. |
| Responsive layout | Chrome checked 1920 × 1080, 1440 × 900, 1366 × 768, 768 px, and 320 px. Live Simulation measured about 74% map width at all three desktop sizes and fit those viewports without page scrolling. The mobile header and routes had no horizontal overflow or overlapping header controls. |
| Reserved features | The eight simulation controls and scenario generation and placement controls were disabled. Local scenario selection, numeric input constraints, team filtering, and analytics empty states were verified. |
| Regression and build | Module 00 loading, outage, and retry worked at `/initialization`. All seven backend tests passed. Frontend lint and production build passed. Chrome reported no uncaught JavaScript exceptions or `console.error` calls. |
| Visual review | Overview, Live Simulation, fullscreen, and mobile screenshots were captured under the ignored `.verification/` directory and inspected against the reference. |
| Windows launcher | `start.bat` started FastAPI and Vite in separate terminals from outside the workspace and opened the default browser after readiness. Occupied ports and a missing virtual environment were reported explicitly. |

The city is a static preview and the event log records initialization and connectivity during the current session. Backend health runs on load and manual retry. Simulation, scenario generation, AI algorithms, team allocation, and analytics data are reserved for subsequent modules.

The user manually tested and approved Module 01, including `start.bat`, and authorized publication of this checkpoint to `origin/main`.

## Module 02 · Interactive City Environment & Graph Representation

**COMPLETED — MANUALLY TESTED AND APPROVED**

GitHub `main` matched the approved Module 01 checkpoint `49c814754697882caf873f62712011f76078790e` before Module 02 began. The working tree was clean at that checkpoint.

Rescue City includes 64 intersections, 112 undirected roads, 44 buildings, 3 hospitals, 5 rescue stations, 5 standby vehicles, 3 parks, 2 plazas, and 12 parking areas. Hospital capacity starts at 116 available out of 116 total beds. All 112 roads start open.

| Check | Result |
| --- | --- |
| Backend | All 12 Pytest tests passed, including the seven Module 00 regressions. Tests verified graph connectivity, unique IDs, references, positive and consistent costs, valid capacities, determinism, road and parking clearances, and all five city endpoints. |
| Map and data | Chrome rendered one PixiJS canvas per map route. It verified API-derived dashboard statistics, a genuine city log entry, and inspection of buildings, hospitals, stations, vehicles, roads, and intersections. |
| Camera and overlay | Wheel zoom, drag pan, zoom buttons, fit/reset, native fullscreen, and the aligned Road Network overlay passed. The desktop overlay shows junction IDs when zoomed in. |
| Layout and lifecycle | Chrome checked 1920 × 1080, 1440 × 900, 1366 × 768, 768 px, and 320 px. The map occupied 74% of the Live Simulation workspace width at the three desktop sizes. Route changes detached the old canvas. Navigation, the mobile drawer, and saved reduced motion passed. |
| Resilience and build | A real backend outage showed the city error state. Restart and retry restored the canvas and counts. Chrome reported no uncaught exceptions or `console.error` calls. Frontend lint and production build passed. |
| Windows startup | The approved `start.bat` started both servers from outside the project, opened the command center after readiness, and reported occupied ports and a missing virtual environment. |
| Visual review | Overview, Live Simulation, native fullscreen, zoom, the Road Network overlay, hospital inspection, and mobile layouts were captured and inspected. Screenshots are in the ignored `.verification/` directory. |

The city is a deterministic standby environment. Vehicles are stationary, and the reserved disaster and mission controls are disabled. City data is fetched on load and on retry. Touch supports one-finger pan and use of the camera buttons.

The user confirmed that Module 02 passed manual testing and visual inspection, including the refinements below, and explicitly approved the checkpoint for commit and push to GitHub `main`.

### Module 02 manual-feedback refinements

Ambulances now use heading-aware isometric geometry with wheels, windscreens, medical markings, and light bars. The ambulance body is 2.2 times as long as before. Roads are 10.8 m wide on secondary streets and 14 m wide on main streets, an increase of approximately 52–54%. The 64 intersections, 112 roads, graph coordinates, costs, and entity IDs are preserved. High-rise heights are 25% lower, building setbacks clear the carriageway and sidewalks, and smaller landmark labels avoid ambulance bodies. Hover shows an entity summary and selection opens the full inspector.

All 12 backend tests, frontend lint, and the production build passed. Chrome verified hover and selection on all five ambulances, road inspection and overlay alignment, pan, zoom, camera reset, fullscreen, all five viewport sizes, route cleanup, and recovery from a backend outage. Default, zoomed, fullscreen, and graph-overlay captures were visually inspected. Updated images are under `.verification/module-02-refined-*.png`.

## Module 03 · Interactive Disaster Simulation & Dynamic Environment

**COMPLETED — MANUALLY TESTED AND APPROVED**

The project owner confirmed that Module 03 passed manual testing and approved publishing it to `main` on December 4, 2026.

GitHub `main` matched the approved Module 02 checkpoint `0c2b61915392cf6aa73d934939a788027e4f6ccb` before implementation. The layout, city topology, 64 intersections, 112 weighted roads, 44 buildings, ambulance graphics, hospital capacity, camera, and fullscreen remain available.

The disaster engine generates seeded earthquake, flood, and fire scenarios and atomically publishes edits to the in-memory snapshot. Earthquakes add cracks, facade and roof damage, rubble, and short-lived dust. Floods animate water highlights over inundated roads and mark submerged foundations. Fires add flames, smoke, and glowing windows. The map shows severity-coded waiting victims, barricades, and red blocked edges in Road Network mode. Operators can block and reopen roads and place and remove waiting victims. Replacement and reset ask for confirmation.

| Check | Result |
| --- | --- |
| Backend and API | All 24 Pytest tests passed, including 12 pre-existing tests. An additional sweep validated 360 maximum-count scenarios across 40 seeds, three disaster types, and three intensities. |
| Configuration and authoritative state | Chrome verified default limits, randomization, generation, capacity overrides, replacement, shared statistics and events, scenario persistence on refresh, and loss of in-memory state after a backend restart. |
| Manual edits and accessibility | Chrome verified closing and reopening a real graph edge, invalid placement feedback, placement and removal of a critical victim, victim and blocked-road inspection, and matching event and count updates. Backend tests verified disconnected components and idempotent duplicate requests. |
| Graphics and regressions | Chrome verified distinct animated frames for all three disasters, reduced-motion still frames, screenshots, fullscreen, five viewport sizes, pan, zoom, canvas cleanup, cancelled and repeated confirmed resets, and backend outage recovery. No uncaught JavaScript exceptions or console errors were reported. Lint and the production build passed. |
| Previous modules and startup | The Module 02 browser suite passed again, including all five ambulances, graph and camera interaction, and Module 00 health recovery. The Windows launcher opened the default browser after both servers were ready and handled occupied ports and a missing virtual environment. |
| Rendering measurement | At 1366 × 768 with 30 victims and 20 closures, headless Chrome with the SwiftShader software renderer logged 23 redraws per roughly three seconds for both high-intensity fire and flood. This measures the software-rendered test environment. Physical-laptop GPU performance remains for manual review. |

Configuration, earthquake, flood, fire, critical victim inspection, blocked-road inspection, fullscreen, Road Network, reset, and mobile screenshots are in the ignored `.verification/` directory. The three scene-only GIFs were recorded from Chrome screencasts.

The scenario and its events are stored in one backend process. Refresh preserves the incident while that process runs. Restart clears it. Environmental effects are visual simulation, and ambulances remain stationary while rescue controls stay disabled.

### Module 03 manual-feedback fixes

- **Scenario reliability.** The existing FastAPI console showed successful CORS preflights and mutations and two HTTP 422 victim-placement rejections. The original generic browser error was not retained in that console. In isolated Chrome, a dropped response reproduced a transport failure after FastAPI had already returned HTTP 200 and committed the mutation. The client now reads the authoritative snapshot without replaying the write, preserves the failure message, and blocks edits when it cannot confirm the state. The lost-generation and lost-reset browser checks passed.
- **Flood rendering.** Flooded corridors join into one translucent surface with clipped banks, moving wakes, and widening ripples. Road markings, barricades, victims, and ambulances remain visible. Updated default, zoomed, and fullscreen screenshots and a recording are under the ignored `.verification/` directory.
- **Hospital status.** The scenario API, statistics, map labels, and inspector use the backend's effective bed availability. A burning or severely damaged hospital closes to rescues. Limited hospitals advertise reduced capacity, and reset restores all 116 base beds.
- **Performance.** At 1366 × 768 with 30 victims and 20 closures, headless Chrome with SwiftShader recorded 39 fire redraws in 3.02 seconds and 41 flood redraws in 3.00 seconds, about 12.9 and 13.7 redraws per second. The earlier software baseline was about 7.6 for each. Static scenery is cached at ordinary zoom, particles and ripples reuse their geometry, and hidden tabs pause the effects loop. Physical GPU performance was not measured.
- **Regression checks.** All 25 backend tests, frontend lint, production build, and the isolated Module 02 and Module 03 browser suites passed. The launcher correctly rejected occupied ports while the original manual-testing session remained running.

### Module 03 event log refinement

Overview and Live Simulation show newest events first with the timestamp and category above the full message. **Expand Log** opens the full event history with a category filter. Auto-scroll follows new entries when enabled and keeps the same entries in view as new events arrive when disabled. The inline and expanded views share the selected category, and the log retains the session history across navigation and panel collapse. The backend snapshot supplies category labels and retains its environment events through a scenario reset.

The focused Chrome check verified 82 actual events, collapsed-panel access, Escape and focus return, filtering, both auto-scroll modes, and a 320 px mobile layout. All 20 before-and-after comparisons across five window sizes, both routes, and standby and active states showed a taller log with no reduction in map width or height. The active Live Simulation log at 1366 × 768 increased from 72 to 128 px. Panel, expanded history, and mobile screenshots are in the ignored `.verification/` directory.

The approval check passed all 26 backend tests, the 360-scenario sweep, frontend lint and production build, and the Module 00–03 browser regressions. The focused log and interrupted-request checks also passed.

### Known limitations and constraints for future AI modules

- The scenario and environment event history live in one backend process. Reset restores the baseline while retaining environment events. Restart clears both. Browser system events are retained across route changes and panel collapse for the current page session.
- Victims remain waiting and ambulances remain stationary. Module 03 exposes road closures, connected components, and resource availability. AI prioritization, dispatch, routing, and bed occupancy changes are planned for later modules.
- Hospital eligibility comes from the scenario snapshot. Fire-affected hospitals and hospitals with high earthquake or flood impact close with zero effective beds. Medium and low earthquake or flood impact leave 50% and 75% of configured beds, respectively, rounded down. Use `accepts_rescues` and `available_capacity` for allocation, and verify the hospital access node is reachable through the current open-road network. Reset restores all 116 base beds. See [the architecture notes](ARCHITECTURE.md#simulation-engine-responsibilities).
- Rendering measurements used headless Chrome with SwiftShader. Physical GPU performance remains unmeasured.

## Module 04 · Knowledge-Based Reasoning & Forward Chaining

**COMPLETED — MANUALLY TESTED AND APPROVED**

The project owner confirmed that all manual acceptance checks passed and authorized the commit and push. Final launcher verification passed on December 5, 2026.

Implementation started from approved Module 03 checkpoint `e5ee709f63b0626e2b1147313c9cdb1c2eb28db4`. The backend uses 20 hand-authored rules to infer victim priorities, environmental and accessibility warnings, hospital eligibility, and ambulance dispatch candidacy. Conclusions retain their rule IDs and matched facts. The Analytics workspace exposes the knowledge base, observed and inferred working memory, chronological trace and actual step replay, and the interactive semantic network. The Live Simulation overlay adds priority rings alongside the original injury markers. The approved log receives a few summary events per run.

The API identifies each result by scenario ID and revision. A road or victim edit invalidates the previous result. An edit that commits during an inference run prevents publication of obsolete conclusions and events. Repeating inference on the same revision reuses the result. Reset clears the current reasoning views and preserves the permanent rules.

### Automated verification and evidence

- All 45 Pytest tests passed, including 19 Module 04 tests and the 26 existing tests. Frontend lint and the production build passed.
- A supplemental check ran inference on seeded earthquake, flood, and fire incidents, exercising all 20 declarative rules. Comparing authoritative snapshots before and after inference confirmed that the scenario revision, waiting victims, hospital beds, and vehicle availability were preserved. The only snapshot additions were AI Reasoning log events.
- Headless Chrome verified rule and fact exploration, filtered evidence, step replay, graph navigation, queue sorting and filtering, victim and hospital reasoning, map focus and overlays, log filtering, revision invalidation, reset, outage and recovery, fullscreen, reduced motion, and a 320 px layout. It also confirmed that the observed view updates after a road edit before inference is rerun.
- All five previous browser regression suites passed. They covered initialization and application navigation, the interactive city, disaster generation and editing, the approved event log, and recovery when a committed scenario response is lost.
- The original `start.bat` passed from outside the workspace on ports 8000 and 5173. It opened separate server windows and the default browser after both HTTP readiness checks passed. Chrome rendered Rescue City and fetched health, city, scenario, and all 20 AI rules with HTTP 200 and the correct CORS origin. The occupied-port and missing-environment checks passed.
- The alternate-port timeout reproduced when a second Vite dev command used the same project, configuration, and development mode. Vite rejected it before binding to free port 5176 because the project already had a dev server at port 5173. The original launcher passed with both default ports free.

| High-intensity scenario | Observed facts | Inferred facts | Rule activations | Inference passes | Backend duration | Run click to visible queue |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Earthquake, seed 712 | 912 | 123 | 125 | 2 | 55.3 ms | 157 ms |
| Flood, seed 654 | 950 | 135 | 138 | 2 | 68.7 ms | 198 ms |
| Fire, seed 981 | 881 | 109 | 112 | 2 | 74.3 ms | 217 ms |

Each run used 30 victims and 20 road closures. In the approval browser suite, headless Chrome with SwiftShader recorded 32 redraws in 3.019 seconds at 1440 × 1000 with the fire scenario and AI overlay enabled at fit zoom, about 10.6 redraws per second. The mean measured JavaScript render-call time was 1.19 ms.

The requested screenshots, mobile evidence, performance JSON, and a five-frame trace replay GIF are in the ignored `.verification/` directory with the `module-04-` prefix.

### Files

| Area | Added | Updated |
| --- | --- | --- |
| Backend | `app/ai/` subsystem, `app/api/reasoning.py`, `app/models/reasoning.py`, `tests/test_reasoning.py` | Application and settings, scenario response model, revisioned scenario store |
| Frontend | `src/components/reasoning/` explorers and tables, `src/hooks/useReasoning.js`, `src/styles/reasoning.css` | Analytics and Live Simulation pages, root layout and status, scenario hook and API client, map viewport, renderer, camera, inspection, and overlay integration |
| Documentation | — | README, architecture, progress, and roadmap |

### Manual testing checklist

- Generate a seeded disaster and open **AI Analytics**. Run inference, filter and sort the queue, inspect a victim's explanation, and check an ineligible hospital's effective bed count.
- Open **Knowledge Base**, **Working Memory**, and **Inference Trace**. Compare R01 and R07 with their supporting facts. Use **Next Step**, **Run All**, and **Restart** to inspect the replay.
- Open **Semantic Network**, select a victim or hospital, follow a relationship, and use pan, zoom, and reset.
- Follow a victim to **Live Simulation** and toggle **AI Priority**. Compare the priority ring to the original injury marker. Open **Expand Log** and filter to **AI Reasoning**.
- Edit a road or victim and confirm the old queue and overlay clear. Rerun inference, then reset the environment and verify that the permanent rules still appear.

### Known limitations

- The priority ladder is an educational policy for this simulation. Exposure uses scenario geometry. Isolated nodes raise warnings independently of medical urgency, and hospital eligibility uses effective beds independently of route validation.
- Results, scenario data, and environment history are held in one backend process. The browser follows snapshot responses and revalidates an active scenario on reconnect. Cross-client live updates require a future transport.
- Active results are advisory. Vehicle movement, assignments, route search, and bed reservation are future modules.
- Browser rendering measurements use SwiftShader software rendering. Physical GPU performance remains unmeasured.

See [the architecture notes](ARCHITECTURE.md#ai-engine-responsibilities) for supported predicates, rule definitions, the API, the worked inference example, and the resource-allocation handoff.

## Module 05 · Constraint Satisfaction and Resource Allocation

**COMPLETED — REVIEWED AND APPROVED**

The project owner approved Module 05 for finalization on December 6, 2026. H01 shows zero configured beds in the fire verification because the test explicitly sets `hospital_capacity.H01` to zero. The card shows that scenario value and lists effective beds separately.

The working tree is based on the approved Module 04 checkpoint `3b6b8719ed1741077ff70d9c6efdba8150a36f2f`. The CSP solver implements backtracking, dynamic constraint evaluation, MRV, degree tie-breaking, and safe lexicographic pruning. It plans one dispatch wave under C01–C10. FastAPI exposes plan, comparison, constraint, trace, acceptance, and clearing endpoints. The React application adds the Rescue Teams planning view, CSP explorers and recorded replay, and a selectable Live Simulation overlay. The System & Environment Log includes the CSP Allocation category.

### Measured verification

- All 73 backend tests passed. The 28 new cases include exhaustive small oracles, resource restoration, constraint filtering in disconnected regions, bounded search, plan lifecycle, and a concurrent-edit test that rejects an obsolete solver result.
- Frontend lint and production build passed. All six prior browser suites passed, covering the command center, city environment, simulation, event log, request recovery, and Module 04 inference. The shell suite checks the new Rescue Teams standby controls in place of the former placeholder.
- The Module 05 browser suite passed across all three maximum-load scenarios with 30 victims and 20 road closures. It checked assigned and unassigned explanations, both capacity displays, solver selection and comparison, constraints and domains, recorded backtracking and heuristic events, map focus, the combined overlays, event filtering, fullscreen, mobile width, reduced motion, acceptance and clearing, road-edit invalidation, reset, and backend recovery. It compared scenario and city responses to confirm there was no rescue execution.
- The original Windows launcher passed from outside the project on ports 8000 and 5173. It opened two server terminals and the browser, and Chrome rendered Rescue City and fetched the allocation constraints with correct CORS. Occupied-port detection and the missing virtual environment check passed.

| Maximum-load browser case | Solver | Assigned | Unassigned | Nodes | Search time |
| --- | --- | ---: | ---: | ---: | ---: |
| Earthquake, seed 712 | Standard | 8 | 22 | 11 | 13.44 ms |
| Flood, seed 654 | MRV | 10 | 20 | 25 | 67.80 ms |
| Fire, seed 981 | MRV and degree | 8 | 22 | 22 | 20.98 ms |

Each case proved its objective optimal. The measured **Compare Solvers** run used the fire scenario at revision 3. All modes proved the objective `(8, 0, 0, 0)`, and the existing proposal stayed intact.

| Mode | Search time | Nodes | Dynamic constraint checks |
| --- | ---: | ---: | ---: |
| Standard | 30.93 ms | 14 | 2,172 |
| MRV | 11.39 ms | 22 | 4,056 |
| MRV and degree | 40.45 ms | 22 | 4,056 |

Times measure the Python search in this run, excluding reasoning and network time. Screenshots, replay GIF, and measurement JSON are in the ignored `.verification/` folder under `module-05-*`.

### Manual acceptance

1. Generate a scenario and solve from **Rescue Teams**. Check the priority breakdown, assignment explanations, unassigned reasons, vehicle destinations, and actual versus projected beds.
2. Compare modes and inspect **CSP & Allocation** in AI Analytics. Replay a variable selection and a backtrack. Check the remaining seats and beds before and after the undo.
3. Focus a victim, ambulance, or hospital in Live Simulation. Toggle **Resource Allocation** alongside the priority and road overlays. Open the expanded log and select **CSP Allocation**.
4. Accept a proposal and inspect unchanged actual capacity and stationary ambulances. Change a road or victim and confirm the plan invalidates. Generate and clear a replacement plan, then reset the scenario.

### Boundaries and files

The module plans one wave per ambulance and stores proposals in memory. It checks open-road components and defers route order and travel optimization to Module 06. Results ending at the node limit are feasible incumbents. Trace retention can truncate the playback, while counters continue to describe the full bounded search.

The new solver, adapter, API, typed plan models, allocation service, and tests are in `backend/`. The new allocation workspace, replay, hook, and overlay are in `frontend/src/`. Integration changes connect the existing reasoning service, scenario events, Rescue Teams, AI Analytics, and Live Simulation. [CSP design and routing interface](ARCHITECTURE.md#constraint-satisfaction-and-resource-allocation)

## Module 06 — Intelligent Route Optimization

Status as of December 6, 2026 is completed and manually approved. The Module 05 baseline is `1f76531`.

- BFS, UCS, and A* use the current open weighted roads and accepted allocation. The planner retains ordered pickup and hospital stops, connected road IDs, search evidence, and unreachable legs. Rescue Teams provides the planning controls, Live Simulation draws feasible routes, and AI Analytics compares identical ordered missions. Scenario and allocation changes invalidate routes and add a summary event.
- Automated verification passed 83 backend tests, including 10 routing tests, plus frontend lint and production build. The focused Chrome integration verified disaster generation, CSP allocation, routing, comparison, map isolation, zoom and fullscreen, mobile width, the knowledge base, acceptance, and invalidation after blocking an actual planned road. Operational state remained intact through acceptance.
- In the seed 712 earthquake comparison, each algorithm completed five missions covering 56 road segments in total. BFS cost 214.022 with 325 expansions. UCS and A* both cost 205.668 with 353 and 119 expansions respectively. The measured search times were 2.926 ms, 2.585 ms, and 1.879 ms for this run.
- The final review confirmed that A* expanded 237 nodes while planning both pickup orders and 119 while comparing the selected fixed order. Analytics labels the two measurements separately.
- Routes last for the life of the backend process and cover one wave per ambulance. A partial or failed plan cannot be accepted. Costs use the existing graph weights. Module 07 can consume accepted ordered routes for the matching allocation and scenario revision. [Routing design and API](ARCHITECTURE.md#intelligent-route-optimization)

## Module 07 — Intelligent Rescue Agents

Completed and approved on December 6, 2026 after the final visual corrections. The approved Module 06 baseline is `096b19e`.

- Accepted allocations and routes can now dispatch simultaneous ambulance agents. Live Simulation shows movement, pickups, admissions, and safe waits or reroutes. Play, pause, step, speed, and confirmed reset control authoritative backend progression. Rescue Teams shows wave progress and actual admissions. AI Analytics shows each agent's perceptions and decisions.
- Subsequent rescue waves reuse forward chaining, CSP, and routing with waiting victims, actual beds, and each ambulance's last road-access node. Each wave requires operator approval of its new allocation and routes.
- The backend regression run passed the 83 existing tests. All eight new execution tests passed on the focused rerun. Frontend lint and production build passed, including the subsequent verification fixes.
- The focused Chrome run verified inference and accepted CSP/A* plans, simultaneous PixiJS movement, pause, step, speed changes, agent decisions, road closure and replanning, both rescue waves, filtered execution events, and confirmed reset. A targeted camera check passed fullscreen resize and zoom during a paused wave. In the seed 712 earthquake, closing R065 triggered a reroute. Wave 1 admitted 10 victims and wave 2 admitted the final 2. All 12 went to H01. Effective beds fell from 107 to 95 and returned to 107 on reset.
- The simulation uses graph-bound movement, fixed hospital assignments during a wave, and in-memory operational state. An ambulance can clear a segment it already occupies before replanning. [Agent architecture and API](ARCHITECTURE.md#intelligent-rescue-agents)
- Final review verified all 91 backend tests. The corrections separate current-wave and cumulative mission counts, identify the last agent action, show running, paused, and completed execution globally, and guard execution and planning actions in the UI and API. Dispatch records an explicit handoff from accepted plans to active missions.

## Module 08 — Analytics Dashboard

Completed and manually approved on December 6, 2026. The approved Module 07 baseline is `f4692ec`.

- Overview shows live incident and rescue metrics, current waiting priorities when inference matches the scenario, actual fleet occupancy, and hospital bars that separate damage from admissions. The dashboard adds recorded admission timelines and wave history, revision-labeled AI measurements, fixed-order route comparisons, and a preview of the shared event log.
- All 97 backend tests passed, including six dashboard tests. Frontend lint and production build passed. The focused Chrome workflow verified standby, planning, live execution, pause, both waves, and reset at 1366×768 and 1440×960.
- The seed 712 earthquake recorded 10 admissions in wave 1 and two in wave 2, with six completed missions and 100% rescue success. H01 had 36 configured beds, 27 effective beds, 12 admissions, and 15 beds remaining. System capacity fell from 107 to 95 beds, and environment reset restored 116 beds and cleared the recorded waves.
- Analytics is read-only and retains data in memory. The dashboard shows the latest recorded measurement for each AI technique and the latest explicit comparison. The timeline shows recorded cumulative admissions in simulated time. [Metric definitions and data sources](ARCHITECTURE.md#operational-analytics-dashboard)
- The final check confirmed that dashboard reads preserve both standby and active simulation state and invoke no AI or execution operation. The active-wave priority notice explains when rescue activity makes the earlier inference stale.

## Module 09 — Final Integration

The project owner confirmed that all 16 manual acceptance checks passed on December 6, 2026 and approved Module 09 for publication. The Module 08 baseline was `7b000c8`. Interactive Ctrl+C shutdown and restart passed manual testing.

- Contextual guidance links the existing inference, planning, and execution controls. The header identifies routes ready for dispatch. Backend reconnection refreshes the city and scenario without a page reload. Empty CSP proposals explain why acceptance is unavailable, and the backend rejects attempts to accept them. Ambulance resource details use the last actual road-access node.
- Final verification passed all 98 backend tests, including the regression for empty-plan acceptance. Frontend lint and production build passed. The Module 09 Chrome suite checked all six command-center pages, backend recovery, both desktop sizes, movement, road edits, focus and inspection, map controls, fullscreen, event log settings, subsequent waves, and both resets.
- The medium earthquake (seed 712, 12 victims) admitted 10 and then two across two waves, including a successful replan after R065 was blocked. The medium flood (seed 654, 12 victims) flooded 12 roads and admitted all 12 victims across two waves. The high fire (seed 981, 12 victims, eight closures, configured beds 0/4/2) admitted two at H03. The remaining ten waited with zero effective beds available.
- The final default launcher ports are 8000 and 5175. A default launch verified browser connectivity and restart while a separate process occupied the former frontend port 5173.
- The final automated clean-copy launcher check ran from outside the project directory on alternative ports 8002 and 5176. It verified FastAPI health, browser access to initialization, the dashboard and city, CORS, occupied-port and duplicate-launch refusal, missing virtual environment reporting, and restart after stopping the test-owned processes. An initial initialization-page wait timed out; the isolated rerun passed without an application change.
- Removed the unused NumPy, Framer Motion, and Recharts dependencies. Updated setup and workflow instructions, and added a reproducible presentation script. [Demonstration guide](DEMO_GUIDE.md)

## Post-completion refinements

The project owner manually tested and approved both refinements on December 6, 2026 and authorized their GitHub publication. The approved v0.1.0 baseline is `f9d9c1a`.

- Victim markers, including labels and overlays, render at 150% of their previous dimensions. The body diameter is about 25 CSS pixels, including the outline. Hit testing follows the larger outline, and spacing accounts for the label and badges.
- Rescue playback offers 0.25×, 0.5×, 1× (default), 2×, and 4×. All running speeds use the same fixed simulation tick. Paused manual steps still advance half a simulated second per action.
- All 100 backend tests passed, including the 98 existing tests and two new regressions for fractional timing and outcome parity. Frontend lint and production build passed.
- Headless Chrome at 1366×768 and 1440×960 verified marker size, selection and inspection at default zoom and in fullscreen at 125%, both slow speeds, live speed changes, pause, step, resume, road closure and replanning, pickup, removal, and reset. Separate live runs of the same seed 712 two-victim mission at 0.25× and 0.5× used identical routes and both admitted two victims at H01 with equal remaining hospital capacity. Verification screenshots are kept locally under `.verification/`.
- The Module 09 browser regression passed. The earthquake and flood still admitted all 12 victims each. The capacity-limited fire admitted two and left ten waiting.
