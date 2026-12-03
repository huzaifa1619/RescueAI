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
