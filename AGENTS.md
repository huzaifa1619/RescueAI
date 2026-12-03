# RescueAI development protocol

- Implement only the module explicitly requested. Follow the sequence and acceptance criteria in `docs/ROADMAP.md` and stop after the requested module.
- Preserve completed modules unless the user explicitly approves changes. Preserve existing files and unrelated user work.
- Keep the architecture modular, maintainable, and scalable. Introduce only the complexity the current module requires.
- Keep the application runnable locally on Windows through VS Code. Use stable, compatible dependencies and verify Node.js, npm, Python, and Git when setting up the workspace.
- Do not use paid APIs or external AI services. Implement the AI algorithms in Python when their respective modules are requested.
- Keep AI techniques within the course syllabus. Planned techniques include A*, BFS, UCS, CSP, backtracking, rule-based reasoning with forward chaining, and intelligent agents. Other approved topics include DFS, bidirectional search, minimax, alpha-beta pruning, genetic algorithms, propositional logic, semantic networks, perceptrons and multilayer perceptrons, basic machine learning, NLP, and generative AI. Only use techniques relevant to the project.
- Keep credentials, secrets, local environment files, generated dependencies, and build artifacts out of Git. Track environment examples and dependency lockfiles.
- Avoid destructive Git commands and force pushes. Verify the branch, remote, and staged changes before committing. Preserve any existing remote history.
- Run the module's required checks before committing or pushing. Record actual test outcomes and limitations in `docs/PROGRESS.md`. A module is fully complete once the required checks pass and its commit is verified on GitHub.
