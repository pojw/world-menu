# Working on World Menu

Start with [README](README.md) for setup, [current requirements](docs/requirements.md) for user intent, [architecture](docs/architecture.md) for ownership and invariants, and [API](docs/api.md) for the client boundary. Check the implementation and tests before editing. Keep these references current in the same change. Record current decisions only. Distinguish design intent, implemented behaviour and verified results.

The user owns product scope, consequential architecture choices and acceptance. The lead consolidates decisions, owns integration and the documentation above, and delivers code and verification. Resolve routine details independently. Bring significant unresolved trade-offs to the user. Keep this project private and local unless the user authorizes external changes. Never publish, spend or create hosted resources implicitly.

## Coordination

- One lead assigns each workstream its own paths, contract, acceptance cases and test command. Share the current documents, relevant examples and explicit file boundaries. Check working changes first. Agents in a shared checkout see each other's edits.
- The web owner handles frontend/. The API and persistence owner handles backend/ including schema and tests. The content owner handles catalog.json and docs/sources.md. Coordinate illustrations, new fields and cross-cutting changes through the lead before editing another area. Assign a README reviewer to reproduce the documented setup and flag drift. The lead resolves contract conflicts.
- After integration, use a fresh independent test agent. Give it these docs and the working build, without the implementers' assumptions. Run the normal suite, explore additional edge cases and add reproducible regression tests. For each failure report expected vs actual, smallest reproduction, affected layer and test. Route fixes through the lead or assigned owner. Rerun the failing test, a neighbouring case, then the whole suite. Preserve failing assertions until the defect is fixed. Explicitly flag unverified services and devices.
- From the root run ./check.sh. Use isolated test data. Never run development login against hosted data. Keep secrets, session tokens, local database files and identifying sample content out of commits.
