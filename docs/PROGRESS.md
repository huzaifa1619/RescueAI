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
