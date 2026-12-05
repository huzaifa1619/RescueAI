# RescueAI

RescueAI is a university AI project for simulating disaster response. Its goal is to coordinate rescue agents as incidents evolve, prioritize victims using rule-based reasoning, allocate limited resources with constraint solving, and find routes on a changing city map. The current application includes an interactive PixiJS city, earthquake, flood, and fire scenarios, and explainable victim priorities and resource eligibility.

## Stack

- **Frontend** · JavaScript, React, Vite, Tailwind CSS, React Router, Lucide icons, and PixiJS for the city. Framer Motion and Recharts are available for later modules.
- **Backend** · Python, FastAPI, Uvicorn, Pydantic, and NetworkX for the road graph. NumPy is available for later modules. Pytest and HTTPX support API tests.
- **Communication** · REST for health and city data. WebSocket support is planned for live simulation updates.

## Directory structure

| Path | Purpose |
| --- | --- |
| `frontend/src/` | React routes, command-center layouts and pages, initialization screen, PixiJS city viewport, API client, and design tokens |
| `frontend/public/` | Public static assets |
| `backend/app/` | FastAPI entry point, configuration, routes, models, and packages for planned AI and simulation features |
| `backend/tests/` | FastAPI contract, documentation, and CORS tests |
| `docs/` | Architecture, roadmap, and verification record |
| `AGENTS.md` | Module boundaries and development protocol |

## Install on Windows

Open the repository in VS Code and run these commands from its root in PowerShell. The setup was verified with Node.js 22.23.5, npm 11.2.0, and Python 3.14.0. Use Node.js 20.19+ on the 20.x line, 22.13+ on the 22.x line, or 24+.

```powershell
python -m venv backend/.venv
.\backend\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
npm.cmd --prefix frontend ci
```

## Start locally

Double-click `start.bat` to open the backend and frontend in separate terminals. The launcher opens the browser after both servers respond. The manual commands are below.

In one PowerShell terminal:

```powershell
Set-Location backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

In a separate terminal at the repository root:

```powershell
npm.cmd --prefix frontend run dev
```

Open the [command center](http://localhost:5173). The header displays backend health and offers a retry. The Module 00 [initialization screen](http://localhost:5173/initialization) remains available at `/initialization`.

The default API URL is `http://localhost:8000`. To use a different backend URL, copy `frontend/.env.example` to `frontend/.env.local`, set `VITE_API_BASE_URL`, and restart Vite. The backend allows the `localhost` and `127.0.0.1` frontend origins on port 5173. Set the PowerShell environment variable `$env:RESCUEAI_FRONTEND_ORIGINS` to a comma-separated list before starting Uvicorn if the frontend origin differs.

## Explore Rescue City

Open **Overview** or **Live Simulation**. Drag to pan, scroll over the map to zoom around the pointer, or use the zoom and reset buttons. Reset fits the whole city. The focused map also accepts arrow keys to pan, plus and minus to zoom, and 0 to fit. Select a building, landmark, vehicle, or road to inspect it. **Road Network** overlays the actual intersections and edges. Zoom in to see intersection IDs. Live Simulation includes fullscreen.

Open **Disaster Control** to generate an earthquake, flood, or fire. Set the intensity, victim and closure counts, ambulance availability, and available hospital beds. Enter a seed to reproduce an incident. Live Simulation opens after generation. Use **Map mode** to block or reopen roads or place victims. In **Inspect** mode, click a victim to view or remove it. **Reset Environment** restores the base city. Restarting the backend clears the in-memory scenario.

With a scenario active, open **AI Analytics** and select **Run Inference**. Inspect the priority queue, supporting facts, and rule trace, or choose **Step-by-Step Reasoning** to replay the trace. Select a victim to focus the city map and enable **AI Priority** in Live Simulation. [Reasoning API](docs/ARCHITECTURE.md#reasoning-api-and-synchronization)

Open **Rescue Teams** to generate a single-wave rescue proposal or compare the three CSP solver modes. Inspect assigned and unassigned victims, planned seats, and projected hospital beds. **Accept Plan** makes the proposal available for future routing. Open **CSP & Allocation** in AI Analytics to inspect domains and replay the search. [Allocation API](docs/ARCHITECTURE.md#allocation-api-and-routing-handoff)

## API endpoints

| Method and path | Purpose |
| --- | --- |
| [GET /](http://localhost:8000/) | Application service, version, and module |
| [GET /api/health](http://localhost:8000/api/health) | Backend health and version information |
| [GET /api/city](http://localhost:8000/api/city) | Rescue City, graph, buildings, open spaces, and operational entities |
| [GET /api/city/graph](http://localhost:8000/api/city/graph) | Intersections, road references, lengths, costs, and accessibility |
| [GET /api/city/hospitals](http://localhost:8000/api/city/hospitals) | Hospitals and bed capacity |
| [GET /api/city/rescue-stations](http://localhost:8000/api/city/rescue-stations) | Rescue stations and access nodes |
| [GET /api/city/rescue-vehicles](http://localhost:8000/api/city/rescue-vehicles) | Stationary vehicles, station assignments, and carrying capacities |
| [GET /api/scenario](http://localhost:8000/api/scenario) | Current disaster, operational road graph, victims, and environment events |
| [GET /docs](http://localhost:8000/docs) | Interactive Swagger documentation |
| [GET /openapi.json](http://localhost:8000/openapi.json) | OpenAPI schema |

## Verification commands

From the repository root:

```powershell
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run build
Push-Location backend
.\.venv\Scripts\python.exe -m pytest
Pop-Location
```

To verify the connection from the command center, stop the backend and select **Retry backend connection** in the header. The status should read **Backend Offline**, and the Overview log should record the failed health check. Restart the backend and retry again. The status should read **Backend Online** and the log should record the connection. The Module 00 initialization screen provides the same check through its **Retry connection** button.

## Development roadmap

The project proceeds from setup and navigation to city simulation, disaster events, AI reasoning and allocation, route optimization, rescue agents, analytics, and integration. See [all ten modules](docs/ROADMAP.md), the [architecture](docs/ARCHITECTURE.md), and the [verification record](docs/PROGRESS.md).
