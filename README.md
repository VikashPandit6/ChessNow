# CHESS NOW

> **Play. Learn. Analyze. Master.**

An AI-powered chess ecosystem: play Stockfish at calibrated strengths, solve tactical puzzles, work
through an interactive academy, analyse any position — including one recovered from a screenshot —
and understand *why* a move is good.

**Current status: Phase 0 — architecture complete, awaiting product-owner approval.**
No application code has been written yet, by design. See `docs/FEATURE-STATUS.md` for the honest
per-feature state (nothing is marked production ready).

---

## What makes it different

1. **The engine is the authority.** Recommendations come from real Stockfish — never a language
   model. Commentary is generated from engine facts plus deterministic tactical detection, so it can
   always be traced back to a concrete evaluation and principal variation.
2. **Analyze Any Position.** Upload, paste or drag a screenshot. The board is detected,
   perspective-corrected and each square classified *with a confidence score*. You correct anything
   uncertain, confirm whose turn it is, and only then does analysis run. Missing information is
   asked for, never invented.
3. **Honest numbers.** Accuracy, difficulty labels and vision accuracy are measured and documented,
   with the formula visible in the UI rather than hidden behind a marketing claim.

## Architecture at a glance

| Layer | Choice | Why |
|---|---|---|
| UI | React 19 + TypeScript + Vite, Tailwind v4, Zustand, React Router | modern, fast, static-hostable |
| Rules | chess.js 1.4 (BSD-2) — single source of legality truth | proven, permissive, PGN/SAN built in |
| Engine | Stockfish 19 `lite-single` WASM in a Web Worker (1.85 MB) | genuine strength, offline, no server needed |
| Analysis | MultiPV + tactical detectors + templated explanations | attributable, no hallucination |
| Vision | in-browser canvas pipeline with confidence + correction UI | private, no upload, honest failure mode |
| Persistence | IndexedDB + localStorage | real local history, no fake backend |
| Backend (next) | Spring Boot 3 / Java 21, PostgreSQL 16, Redis 7, STOMP WebSockets | specified in `docs/API-CONTRACT.md` |

The backend is **specified but not implemented**: this build environment has no JDK, Docker,
PostgreSQL or Redis, and the project rules forbid shipping untested or simulated APIs
(see ADR-0003). Contracts, schema and state machines are frozen so it can be built without rework.

## Documentation

| File | Contents |
|---|---|
| `docs/PHASE-0-ARCHITECTURE.md` | product understanding, modules, architecture, risks, MVP, recommendation |
| `docs/DATABASE.md` | PostgreSQL schema with indexes, constraints, transaction and retention rules |
| `docs/API-CONTRACT.md` | REST + WebSocket contracts, engine adapter, fair-play rules |
| `docs/ROADMAP.md` | phases with verification gates |
| `docs/FEATURE-STATUS.md` | per-feature tracker |
| `docs/TESTING.md` | perft/rules/engine/vision/UI/backend test strategy |
| `docs/adr/*` | architecture decision records |

## Running it

Nothing to run yet — Phase 0 is documentation only. From Phase 1 onward:

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # unit tests (Vitest)
npm run build    # production build
```

## Licence

Intended to ship under **GPL-3.0** because Stockfish is GPL-3.0 and is distributed with the app
(ADR-0002). If a closed-source distribution is required, the engine adapter must be replaced with an
own implementation first — flagged as a decision for the product owner.
