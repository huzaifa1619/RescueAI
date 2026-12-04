# RescueAI roadmap

| Module | Scope | Completion criteria |
| --- | --- | --- |
| 00 | Project Setup & Architecture | Windows setup runs, the initialization screen reflects real backend health, tests, lint, and production build pass, and the commit is verified on GitHub. |
| 01 | Application Layout & Navigation | Six routes, a responsive shell, live backend status and events, a static isometric city, a map-first fullscreen workspace, and persisted interface preferences pass automated and manual verification. User approval precedes staging, commit, and push. |
| 02 | Interactive City Environment | **Completed and manually approved.** The PixiJS city renders the authoritative connected NetworkX graph, supports pan, zoom, fit, and fullscreen, and exposes selectable roads and operational entities. |
| 03 | Disaster Simulation | Scenarios create and update incidents, victims, hazards, and blocked roads in simulation state, with controls to start, pause, and reset. |
| 04 | Knowledge-Based Reasoning Engine | Forward-chaining rules derive victim priorities from scenario facts and expose which rules supported each decision. |
| 05 | CSP Resource Allocation | Backtracking assigns eligible rescue resources within scenario constraints and reports infeasible assignments. |
| 06 | Route Optimization | A*, BFS, and UCS produce valid routes for their respective objectives, handle unreachable targets, and account for changing roads. |
| 07 | Intelligent Rescue Agents | Agents observe state, execute assignments, replan when conditions change, and record their decisions. |
| 08 | AI Analytics Dashboard | Live metrics and decision logs reflect simulation events and support scenario review. |
| 09 | Final Integration & Testing | End-to-end scenarios, error handling, and performance checks pass, and the project is ready for a reproducible demonstration. |
