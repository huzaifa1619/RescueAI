# RescueAI progress

## Module 00 · Project Setup & Architecture

Implementation and local acceptance checks are complete. The release checkpoint is publication of the Module 00 commit on `origin/main`. Compare `git rev-parse main` with `git ls-remote origin refs/heads/main` to verify the published commit.

| Check | Result |
| --- | --- |
| Windows tooling | Node.js 22.23.5, npm 11.2.0, Python 3.14.0, Git 2.52.0 |
| Dependency installation | Frontend dependencies installed with the npm lockfile. Backend dependencies installed in `backend/.venv` and `pip check` passed. |
| Local startup | Vite started on port 5173 and Uvicorn started on port 8000. |
| Live API | `GET /api/health` returned HTTP 200 with the expected service, version, status, and module. Swagger UI responded at `/docs`. |
| Browser integration | Headless Chrome showed the loading state, a successful connection, a failed connection after stopping FastAPI, and recovery after restarting FastAPI and selecting Retry connection. The 320px viewport had no horizontal overflow. |
| Automated checks | Seven backend tests passed. Frontend lint and production build passed. |
| Git hygiene | The module tracks source, documentation, the environment example, and the npm lockfile. Local environments, installed dependencies, caches, and build output are ignored. |

## Current scope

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
