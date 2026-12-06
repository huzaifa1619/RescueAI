# RescueAI

RescueAI is a university AI project that simulates disaster response in an interactive isometric city. Road closures, victim urgency, ambulance seats, and hospital damage constrain which victims can be reached and admitted. The objective is to turn those constraints into an explainable rescue plan, execute it, and account for the actual results. RescueAI is an educational simulation. It has not been validated for real-world emergency dispatch.

## Features and technology

- Seeded earthquake, flood, and fire incidents in a PixiJS city with 64 intersections and 112 weighted roads.
- Explainable victim priorities, constrained ambulance and hospital assignments, and comparable rescue routes.
- Concurrent ambulance agents with pickup, hospital admission, dynamic replanning, and subsequent rescue waves.
- Live operational analytics for vehicle occupancy, actual beds, admissions, and wave history.

The frontend uses React, React Router, Vite, Tailwind CSS, Lucide, and PixiJS. Python, FastAPI, Uvicorn, Pydantic, and NetworkX supply the revisioned REST API and road graph. Pytest and HTTPX support verification. The backend keeps operational state in memory.

## AI techniques

| Technique | Implementation and role |
| --- | --- |
| Semantic network | [Semantic network](backend/app/ai/semantic_network.py) links observed and inferred entities and relationships for inspection. |
| Rule-based reasoning and forward chaining | The [knowledge base](backend/app/ai/knowledge_base.py) defines 20 rules. The [inference engine](backend/app/ai/inference_engine.py) matches facts to rule premises until a fixed point or pass limit. The trace explains priority and resource eligibility. |
| Constraint satisfaction and backtracking | The [CSP adapter](backend/app/algorithms/csp/rescue.py) applies ten constraints for waiting victims, eligibility, capacities, road access, revision, and shared hospital destinations. The [solver](backend/app/algorithms/csp/solver.py) searches with backtracking and retains a feasible result within a node limit. |
| MRV and Degree | Minimum Remaining Values chooses the victim with the fewest viable assignments. The Degree heuristic favors the tied victim whose options compete with the most other victims. |
| BFS, UCS, and A* | The [road search algorithms](backend/app/algorithms/search/routing.py) implement BFS by edge count, UCS by accumulated cost, and A* with a scaled straight-line lower bound. Comparison uses one open-road snapshot and identical stops. |
| Goal-based agents and finite-state execution | The [ambulance agents](backend/app/agents/rescue.py) and [execution service](backend/app/services/execution.py) progress through dispatch, movement, pickup, transport, admission, completion, or safe waiting. |

## Install on Windows

Install Git, Python 3.14, and Node.js with npm. The project was verified with Python 3.14.0, Node.js 22.23.5, npm 11.2.0, and Git for Windows 2.52.0. The frontend declares Node 20.19+ on the 20.x line, 22.13+ on the 22.x line, or 24+.

Open the repository in VS Code. From its root, run these commands in PowerShell.

```powershell
py -3.14 -m venv backend/.venv
.\backend\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
npm.cmd --prefix frontend ci
```

## Start, stop, and restart

Double-click `start.bat`. It starts FastAPI on port 8000 and Vite on port 5175 in separate terminals, then opens the default browser after both respond. Open the [command center](http://localhost:5175) or the [interactive API documentation](http://localhost:8000/docs). After a backend restart, use **Retry backend connection** in the header.

Stop each server with Ctrl+C in its own terminal or close both terminals. Launch `start.bat` again once those ports are free. A repeated launch reports any port conflict.

If the default ports are occupied, run the launcher with two free ports. The launcher supplies the matching API URL and frontend origin to its workers. These environment settings apply to that PowerShell session.

```powershell
$env:RESCUEAI_BACKEND_PORT = '8002'
$env:RESCUEAI_FRONTEND_PORT = '5176'
.\start.bat
```

To start the default configuration manually, run the backend command in the first terminal.

```powershell
Set-Location backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Run `npm.cmd --prefix frontend run dev` from the repository root in the second terminal. The standalone Vite command serves the frontend on port 5173.

## Complete rescue workflow

1. Generate a seeded incident in **Disaster Control**. Inspect hazards, victims, roads, and hospitals in **Live Simulation**.
2. In **AI Analytics**, select **Run Inference**. Review the priority queue, rule trace, or semantic network.
3. In **Rescue Teams**, generate the allocation, review its assignments and projected resource use, then select **Accept Plan**.
4. Select a search algorithm, generate routes, and accept them. **Compare Algorithms** records a fixed-order comparison.
5. Start execution from **Live Simulation** or **Rescue Teams**. Pause, resume, step, or change speed from the map toolbar. Admission consumes actual beds.
6. After a wave completes, use **Generate Next Rescue Wave** for remaining waiting victims. Review and accept its new allocation and routes.
7. Review progress and admissions in **Overview**. **Reset Mission** restores the pre-execution incident. **Reset Environment** restores the base city.

## Reproducible demonstration

Use a medium earthquake with seed `712`, 12 victims, 0 initially blocked roads, 5 available ambulances, and configured beds H01 `36`, H02 `48`, H03 `32`. Use the default MRV and Degree solver and A*. The verified run admitted 10 victims in wave 1 and 2 in wave 2. To demonstrate replanning, block R065 between N35 and N36 early in wave 1. [Presentation and viva guide](docs/DEMO_GUIDE.md)

## Verification

Run these commands from the repository root.

```powershell
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run build
Push-Location backend
.\.venv\Scripts\python.exe -m pytest
Pop-Location
```

For manual verification, follow the demo and compare the dashboard with the vehicle and hospital inspectors. Confirm that paused ambulances hold position and that a single step advances the simulation. [Verification record](docs/PROGRESS.md)

## Limitations

- Each FastAPI process hosts one in-memory incident. Restarting the backend clears the incident and its history.
- Agents move independently at a fixed simulated speed along the road graph. Pickup and admission occur at road-access nodes, and the assigned hospital stays fixed within a wave.
- Isolation or resource shortages can leave victims waiting. The operator reviews each subsequent wave.
- Medical priorities and resource estimates model a course exercise. Recorded timings reflect the local run.

Modules 00–09 are complete. See the [architecture](docs/ARCHITECTURE.md) and [roadmap](docs/ROADMAP.md).
