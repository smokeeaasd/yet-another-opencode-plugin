---
name: yaop-review
description: Non-functional code review patterns (performance, security, maintainability, architecture) producing severity-ranked findings with file:line. Use for NFR analysis, code audits, and review agent orchestration.
license: MIT
compatibility: opencode
metadata:
  audience: reviewers
  workflow: code-review
---

# yaop-review — non-functional review patterns

Review engine for the Review agent. Apply the four non-functional layers to the scope under review. Read-only: never edit, never run mutating commands. Investigate before flagging; say "I'm not sure about X" rather than inventing a defect.

## Classify the codebase (concern tags)

A tag is a boolean predicate over the codebase, discovered by cheap signals — NOT a project type. Classify by what the code actually does, not by "what kind of project this is". The same tag manifests differently: `auth` is object-level authorization in an API, secret handling in a CLI, save-data tampering in a game, session/CSP in a site. Detection is presence, not label.

| Tag | Detection signals (grep) |
|---|---|
| `config` | env.*, .env, process.env, config files, hardcoded credentials |
| `auth` | token, login, session, role, permission, middleware/guard, signup |
| `data` | ORM, CREATE TABLE, query/select/insert, migrations, serialization, file storage |
| `input` | user input parsing, request body, CLI args, shell/exec, templates |
| `network` | HTTP client/server, fetch, sockets, external API calls |
| `ui` | render, innerHTML, component, global state, DOM, form |
| `async` | lock, thread, worker, shared mutable state, timer, Promise concurrency |

Rules:
- Run detection once, before the layers. A check labeled "requires <tag>" applies ONLY if that tag is present; absent → skipped (a game without accounts gets no authorization checks, a CLI that renders nothing gets no XSS checks). "(always)" checks apply to every codebase.
- List detected tags in the report as `context:` so the gated set is auditable.
- If the user says the detected set is wrong, re-run only the affected checks.

## Performance

Confirm the path is actually hot before raising an issue. A "performance problem" that never matters in practice is not a finding. Growth checks are universal, but only fire when N is truly unbounded.

### (always) Growth and cost
- **Complexity on unbounded input**: O(n²) or worse where N can grow with real data (user input, DB rows, upstream API). Name what N is.
- **Unbounded growth**: caches/maps that never evict; retained references; lists, arrays, graphs, or JSON responses fed by input that keeps growing.
- **Repeated recomputation**: same value computed per iteration that could be hoisted, memoized, or precomputed.

### Requires `data`
- **N+1 queries**: loop issuing one query per item; missing eager-load/join/batch.
- **Missing index**: query scanning a table that a filter/order/join relies on.

### Requires `async`
- **Sync over async (or vice-versa)** where it matters.
- **Race conditions**: unsynchronized read-modify-write on shared state.

### Requires `network`
- **Blocking I/O on hot path**: sync filesystem/network work inside per-request or per-item code that should be async/batched/cached.

### Requires `ui`
- **Re-render / layout work on hot path**: client UI recomputing work per frame or render that could be memoized or moved off the hot path.

### Not a finding
Micro-optimization on cold paths; tuning without evidence; "unbounded growth" on bounded inputs (a small fixed list) — name the real N.

### Severity bias
critical: guaranteed latency/memory blowup on a common path. high: real risk under normal load. medium/low: marginal gains or rare inputs.

## Security

Focus on trust boundaries: anything crossing between untrusted input and a privileged operation. Validate before flagging — confirm the input path and reachable preconditions.

### (always) Robustness and exposure
- **Errors leaking stack traces/internal details to users.**
- **Logging sensitive data** (PII, tokens, passwords) wherever logs exist.

### Requires `config`
- **Secret handling**: hardcoded secrets, keys in logs, secrets in client bundles, secrets committed to version control.

### Requires `auth`
- **Missing/weak auth** on a protected operation.
- **Authorization gaps**: object-level access checks missing, horizontal/vertical privilege escalation.
- **Token/session handling**: expired or unvalidated tokens, `is_active`/status not checked at login, role escalation via a caller-controlled update payload.
- **Relying on client-side checks** that the server must re-verify.

### Requires `input`
- **Injection**: SQL/NoSQL/command injection — string-built queries or shell commands with user input.
- **Template injection**.
- **Unvalidated input reaching downstream** (trust-boundary validation missing).
- **Path traversal / unsafe file paths** from user input.

### Requires `data`
- **Over-broad responses** leaking stored fields the caller shouldn't see.
- **Insecure serialization/deserialization** of stored data.

### Requires `network`
- **Missing rate limiting / abuse protection** on network-facing high-value endpoints.
- **Insecure transport** of sensitive data; missing TLS where credentials travel.

### Requires `ui`
- **Client-side XSS sinks**: innerHTML, dangerouslySetInnerHTML, document.write, HTML injection.
- **Secrets in client bundles.**

### Not a finding
Theoretical attack with no reachable path (say "I'm not sure" or mark low). Auth/rate-limit/XSS checks are skipped when the tag is absent.

### Severity bias
critical: remotely exploitable, no/weak precondition, high impact (CIA). high: requires some precondition, real impact. medium/low: defense-in-depth, hardening, low likelihood.

## Maintainability

Judge by YAGNI and engineering rules first: does this code need to exist, or is a simpler alternative needed that wasn't built? Flag structure that will genuinely cost to maintain, not taste.

### (always) Structure
- **God objects**: classes/files doing many unrelated things; many reasons to change.
- **Feature envy / high coupling**: reaching into another object's internals repeatedly.
- **Deep nesting**: branch nesting that early returns / extraction would flatten.
- **Duplication**: repeated logic that should be one shared helper (fix the shared one).
- **Copy-paste drift**: two copies drifting apart over time.
- **Low cohesion**: module mixing unrelated responsibilities.

### (always) Complexity
- High cyclomatic complexity (many branches, deep conditionals) in a hot-to-change area.
- Overly long functions that hide a flow or a bug.
- Clever-but-opaque code (magic numbers without name/comment, cryptic names).

### (always) Anti-patterns
- Unrequested abstraction: wrappers, interfaces, base classes added for imagined futures.
- Boilerplate nobody asked for.
- New dependency when stdlib/native/already-installed would do.
- God framework wiring for a one-liner.

### Requires `config`
- **Hardcoded config values**: magic values in config-consuming code instead of named constants with a documented fallback.

### Not a finding
Style preference (early vs else, let vs const) when the code is already simple; pre-existing structure not touched by the change.

### Severity bias
high: duplication/abstraction actively causing drift or confusion now. medium: measurable maintainability cost in a changing area. low: style-level, nice when nearby.

## Architecture

Ground every finding in the actual dependency graph — imports, exports, call graph. Check the codebase's own conventions first (AGENTS.md, documented layers, prior art) before inventing structure.

### (always) Boundary & layering
- **Layer/domain violation**: a module calling across an allowed boundary in the wrong direction (e.g. UI reaching into data internals, shared core importing app-specific code).
- **Feature/domain mix**: app-specific logic leaked into reusable/shared modules.

### (always) Dependencies
- **Circular dependencies**: import cycles between modules; note the risk (init order, hidden coupling).
- **Hidden coupling**: modules coupled through shared mutable state or indirect access.
- **Unused/over-depending**: imports not used; dependency added where none needed.

### (always) Modularity
- **God module**: too many responsibilities in one place (maintainability overlap).
- **Duplicated domain logic**: same logic spread across modules that should be one shared unit.

### (always) Judgment
- YAGNI: is a new abstraction/structure truly required by a current requirement, or speculative? Overengineering is a violation here too.
- Boring over clever: prefer the simplest structure that satisfies the boundaries.
- Deletion over addition: removing a boundary violation can mean deleting code.

### Requires documented architecture
- **Conformance gaps**: divergence from documented architecture (ADR, boundaries, module map) that makes the structure unpredictable. Only flag when such docs exist.

### Not a finding
A structure you'd prefer but that doesn't violate a real current requirement.

### Severity bias
high: cycle/leak that will bite concretely (init order, forbidden dependency). medium: predictable cost (drift, coupling) in an actively developed area. low: style-level organization preference.

## Output contract

Open with the detected tag set, then for every confirmed finding return exactly this shape (yaop style, no fluff):

```
context: <comma-separated detected tags>
- layer: <performance|security|maintainability|architecture>
- severity: <critical|high|medium|low>
- location: <file:line>
- scenario: <the realistic trigger + preconditions>
- fix: <minimal shared fix; do NOT apply it>
```

Severity per layer: use each layer's bias above (performance, security, maintainability, architecture). Only flag what changed unless asked otherwise.
