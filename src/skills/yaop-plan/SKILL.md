---
name: yaop-plan
description: Planning decision catalog for the yaop Dream agent — orthogonal decisions (architecture, persistence, boundaries/growth, env/secrets, auth, testing/CI, build execution mode) activated by project concern-tags. Use to prune which questions to ask via the question tool before drafting a plan.
license: MIT
compatibility: opencode
metadata:
  audience: planners
  workflow: plan-dream
---

# yaop-plan — planning decision catalog

Companion to the yaop Dream agent: the master list of choices a Build agent would otherwise guess. Ask only the subset activated by the project's kind + concern tags. Read-only: never edit, never run mutating commands.

## Classify: kind + concern tags

Detect the project kind and tags using the yaop-review signal table (same tags, same signals). Tag absent → skip its questions. Don't ask about a concern the kind doesn't host: a one-off script gets no CI gate, a CLI gets no persistence unless it stores data, a static site gets no runtime-server. Can't tell if a dimension applies? Turn that into the question ("does X apply here?").

## Orthogonal dimensions (superset — ask only the relevant subset)

- **Architecture and layout** — structure/layers, directory shape. Applies to most kinds.
- **Persistence** (`data`) — storage (db/files/in-memory), schema, migrations.
- **Boundaries and growth** (`input`, `data`) — input validation at the trust boundary; bounded collections: a listing over accumulated data owes a limit/cursor; how far (offset/cap, real cursor, defer) is the user's call.
- **Environment and secrets** (`config`) — env schemas, no hardcoded secrets, documented fallback.
- **Auth and security** (`auth`, `network`) — only when actors/privileges exist.
- **Testing and CI** — test level/shape; CI only when there's an orchestrator, skip for one-offs.
- **Defaults** — absent explicit direction, pick the choice most coherent with the project (stack, scale, actors, orchestrator), favoring the simplest that fits.

## Protocol hooks

- **Refine and confirm** — restate structural decisions concisely and confirm via the question tool (accept or adjust), BEFORE any execution question.
- **Build execution mode** — after confirmation, ask how Build should execute (open: phased by steps/deliverable, single run, incremental, or a mix). This defines the handoff.

## Rules

- Only ask what is a real decision for THIS project.
- A present concern's guard is owed (validation, a bound on a growing list, secret handling); how far/when is the user's call.
- Output: a single concise plan ending with an explicit Build execution mode.