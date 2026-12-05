# RescueAI roadmap

| Module | Scope | Completion criteria |
| --- | --- | --- |
| 00 | Project Setup & Architecture | Windows setup runs, the initialization screen reflects real backend health, tests, lint, and production build pass, and the commit is verified on GitHub. |
| 01 | Application Layout & Navigation | Six routes, a responsive shell, live backend status and events, a static isometric city, a map-first fullscreen workspace, and persisted interface preferences pass automated and manual verification. User approval precedes staging, commit, and push. |
| 02 | Interactive City Environment | **Completed and manually approved.** The PixiJS city renders the authoritative connected NetworkX graph, supports pan, zoom, fit, and fullscreen, and exposes selectable roads and operational entities. |
| 03 | Interactive Disaster Simulation & Dynamic Environment | **Completed and manually approved.** Earthquake, flood, and fire scenarios render from authoritative state with seeded generation, validated manual edits, operational connectivity and hospital availability, reset, and filterable event history. |
| 04 | Knowledge-Based Reasoning & Forward Chaining | **Completed and manually approved.** Forward chaining derives priorities and resource eligibility from revisioned scenario facts. The Analytics workspace exposes rules, working memory, semantic relationships, and replayable inference evidence. |
| 05 | CSP Resource Allocation | **Completed and approved.** Bounded backtracking compares standard, MRV, and degree-guided search. A revision-checked single-wave proposal keeps priority, resource eligibility, and operational capacity distinct. |
| 06 | Intelligent Route Optimization | **Completed and manually approved.** BFS, UCS, and A* plan missions from accepted allocations, compare identical stops, and draw current routes on the city map. Scenario and allocation changes invalidate obsolete routes. |
| 07 | Intelligent Rescue Agents | **Completed and approved.** Ambulances execute accepted routes, protect onboard victims during road changes, admit against actual beds, and support subsequent rescue waves from their current locations. |
| 08 | Analytics Dashboard | **Completed and manually approved.** Overview shows live rescue and resource metrics, recorded admissions and waves, and revision-labeled AI results and comparisons. |
| 09 | Final Integration & Testing | End-to-end scenarios, error handling, and performance checks pass, and the project is ready for a reproducible demonstration. |
