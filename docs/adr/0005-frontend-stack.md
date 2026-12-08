# ADR-0005 — Frontend stack and boundary rules

**Status:** accepted (Phase 0)

## Decision
React 19 + TypeScript + Vite, Tailwind v4 for styling, React Router for routes, Zustand for game/
solver state, TanStack Query for server data only (inert in local mode), Framer Motion for
transitions (respecting `prefers-reduced-motion`).

Boundaries:
- `src/core/*` is pure TypeScript with no React imports — rules, engine protocol, detectors, vision,
  puzzle math, storage codecs. This is what unit tests target.
- Components render and dispatch; stores orchestrate; no business logic in JSX.
- `src/server/*` owns transport details; features consume typed interfaces.
- Feature-sliced folders so a module (e.g. `solver/`) can be removed or disabled by a flag.

## Consequences
- (+) Rules and engine logic are testable in plain Node (fast CI, Vitest).
- (+) A future backend or mobile client can reuse `src/core` decisions, and the server mirrors the
  contracts rather than the components.
- (−) Slightly more indirection than a single `hooks/useChess.ts`, which pays off as the module count
  grows.
