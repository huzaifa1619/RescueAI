# RescueAI development protocol

- Implement only the module explicitly requested. Follow the sequence and acceptance criteria in `docs/ROADMAP.md` and stop after the requested module.
- Preserve completed modules unless the user explicitly approves changes. Preserve existing files and unrelated user work.
- Keep the architecture modular, maintainable, and scalable. Introduce only the complexity the current module requires.
- Keep the application runnable locally on Windows through VS Code. Use stable, compatible dependencies and verify Node.js, npm, Python, and Git when setting up the workspace.
- Do not use paid APIs or external AI services. Implement the AI algorithms in Python when their respective modules are requested.
- Keep AI techniques within the course syllabus. Planned techniques include A*, BFS, UCS, CSP, backtracking, rule-based reasoning with forward chaining, and intelligent agents. Other approved topics include DFS, bidirectional search, minimax, alpha-beta pruning, genetic algorithms, propositional logic, semantic networks, perceptrons and multilayer perceptrons, basic machine learning, NLP, and generative AI. Only use techniques relevant to the project.
- Keep credentials, secrets, local environment files, generated dependencies, and build artifacts out of Git. Track environment examples and dependency lockfiles.
- Avoid destructive Git commands and force pushes. Verify the branch, remote, and staged changes before committing. Preserve any existing remote history.
- Follow this order for every module. Implement the module, run the required automated checks, leave changes unstaged for user manual testing, address feedback, obtain explicit approval, then stage, commit, and push.
- Do not run `git add`, commit, or push before the user explicitly approves the current module after manual testing. A module implementation request alone does not grant Git approval.
- Record actual test outcomes, limitations, and pending checkpoints in `docs/PROGRESS.md`. A module is fully complete once manual testing and explicit approval are secured and its commit is verified on GitHub.
