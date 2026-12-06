# RescueAI presentation and viva guide

Follow the [Windows setup](../README.md#install-on-windows) and start RescueAI. Confirm **Backend Online** in the header. **Overview** begins with zero active victims and 116 base beds.

## Main demonstration

Use **Earthquake**, **Medium**, seed `712`, **12 victims**, **0 blocked roads**, and **5 available rescue vehicles**. Set configured beds to **H01 36**, **H02 48**, and **H03 32**. Use **Backtracking with MRV and Degree** and **A***.

1. Generate the incident in **Disaster Control**. Show the affected buildings and H01's reduced effective capacity in Live Simulation or Overview.
2. Select **Run Inference** in **AI Analytics**. Show the priority queue and open **Inference Trace** or **Semantic Network**. Explain how rules use observed facts to infer priorities and resource eligibility.
3. In **Rescue Teams**, generate and accept the allocation. Explain the CSP checks for road access, ambulance seats, and hospital beds. The first verified proposal assigned 10 victims and left two waiting.
4. Generate and accept A* routes. Select **Compare Algorithms**. BFS minimizes edges, UCS minimizes weighted cost, and A* uses a lower-bound heuristic. All three use the same stops and road snapshot in the comparison.
5. Open **Live Simulation** and select **Start Rescue Mission**. Pause, step, and resume. Inspect an ambulance and its passengers. In **Intelligent Agents**, show its latest decision and the reason for it.
6. After wave 1, select **Generate Next Rescue Wave**, accept the new allocation and routes, then start it.
7. In **Overview**, show the admission timeline, two completed waves, six completed missions, and 100% rescue success. H01 admitted 12 victims and had 15 effective beds remaining. System-wide availability was 95 beds.

## Dynamic road closure

Repeat the earthquake setup. Start wave 1 and pause early while ambulances are heading to their first pickups. Turn on **Road Network** and zoom in to see intersection IDs. In **Block road** mode, select **R065**, the segment between **N35** and **N36**. Resume and filter the log to **Rescue Execution** to see the replan. Compare the active route with the faint completed segments. This closure was verified during wave 1.

## Partially feasible alternative

Generate **Fire**, **High**, seed `981`, **12 victims**, **8 blocked roads**, and **5 ambulances**. Configure beds as **H01 0**, **H02 4**, and **H03 2**. H02 closes due to fire. The verified wave admitted two victims to H03. The remaining ten waited after the last beds were used. Show the resulting no-feasible-assignment proposal and its disabled acceptance.

## Flood demonstration

Generate **Flood**, **Medium**, seed `654`, **12 victims**, **0 initially blocked roads**, and **5 ambulances**. Configure beds as **H01 36**, **H02 48**, and **H03 32**. Follow the main demonstration workflow. The verified run flooded 12 roads and rescued all 12 victims across two waves.

Use **Reset Mission** to undo execution for the current incident. Use **Reset Environment** to return to standby.
