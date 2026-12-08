# CHESS NOW — Phase 0 Architecture

> **Play. Learn. Analyze. Master.**
> Status: **Phase 0 — planning / awaiting product-owner approval.**
> No application code is written until this document is approved.

---

## 0. Environment reality check (read this first)

Architecture must be grounded in what can actually be built and **tested**. Verified in the build
sandbox on 2026-12-08:

| Capability | Available? | Evidence |
|---|---|---|
| Node 22 / npm 10 | ✅ | `node -v` → v22.22.3 |
| npm registry (install deps) | ✅ | installed React 19, Vite 8 |
| Stockfish WASM (browser-capable) | ✅ | ran `stockfish-19-lite-single.wasm` in Node: depth 12 / 359 ms / 465k nps |
| GitHub (git/gh push, PRs, Actions) | ✅ | `git ls-remote` OK |
| **JDK / Maven / Gradle** | ❌ | `java`, `mvn`, `gradle` not installed |
| **Docker daemon** | ❌ | `docker` not installed |
| **PostgreSQL / Redis** | ❌ | `psql`, `redis-server` not installed |
| **LLM API key** (for prose "AI coach") | ❌ | no credentials provided |
| Compute | ⚠️ | 2 vCPU, 3 GB RAM — caps Stockfish threads/hash |

**Consequence:** a Java 21 + Spring Boot + Postgres + Redis + Docker deployment **cannot be
implemented, run, or tested in this environment**. Writing that backend here would violate the
project rule *"Never claim an API works without testing it"* and *"Never generate fake
functionality."*

Therefore this plan splits delivery into:

- **Track A (buildable + verifiable now):** React/TypeScript client, real Stockfish engine in a
  browser worker, real rules engine, real in-browser screenshot recognition, real local persistence.
- **Track B (contracts now, implementation when a runtime exists):** Spring Boot API, Postgres,
  Redis matchmaking, JWT auth, online multiplayer, ratings, tournaments. Schema, API contracts and
  test plan are specified in this Phase 0 so Track A can plug in without rework.

The client must run **both** ways: fully offline/local, and against the future API (`VITE_API_URL`
absent ⇒ local mode). Every UI surface that needs the backend is built against a typed client
interface with a documented local implementation — never a fake promise that resolves to nothing.

---

## 1. What CHESS NOW is

A chess ecosystem for players at every level, with three product pillars:

1. **Play** — vs. Stockfish at genuinely calibrated strengths, vs. a friend in a private room,
   and (later) rated matchmaking.
2. **Improve** — puzzles, interactive lessons, per-game reports with a methodology that can be
   audited, and an explanation layer that shows *why* a move is good using engine facts.
3. **Understand any position** — the signature feature: upload a screenshot, get a reconstructed,
   user-confirmed position, then real engine analysis with explained continuations.

**Non-negotiables.** Legal-move correctness everywhere; the engine decides moves (never an LLM);
no invented explanations, ratings, accuracy numbers or confidence; unclear screenshots are
*corrected by the user*, never guessed at.

---

## 2. Feature breakdown and priority

Priority: **P0** = MVP gate, **P1** = next, **P2** = later.

| Module | Scope | Track | Pri |
|---|---|---|---|
| **A** Identity | Guest profile now; register/login, Google OAuth, password reset, avatars when backend exists | B | P1 |
| **B** Dashboard | Rating, daily puzzle, streak, recent games, "next best action", weakness summary — from real local/server data | A→B | P0 |
| **C1** Play vs engine | 6 calibrated levels, colour choice, time controls, hints, legal-move hints, undo (casual), resign, draw claim, captured pieces, post-game review | A | **P0** |
| **C2** Private room | Create room/code/link, colour assignment, server-authoritative moves + clocks, reconnect, rematch | B (local dev server testable) | P1 |
| **C3** Matchmaking | Queue, rating buckets, rating updates, anti-duplicate joins | B | P2 |
| **D** Coach | Top-3 engine lines (MultiPV), eval bar, threats/pins/forks/hanging-piece detectors, "best alternative" comparison, step-able variations | A | **P0** |
| **E** Screenshot solver | Upload/paste/drag/camera → board detection → piece classification → confidence-correctable editor → FEN + side-to-move/castling confirmation → validation → analysis | A | **P0** (signature) |
| **F** Academy | 5 levels, lessons as real interactive positions with goals, quizzes, progress tracking | A | P1 |
| **G** Puzzles | Curated verified puzzles by motif and mate-in-N, daily puzzle, streak, hints, retry, rating | A | P0 (subset) / P1 |
| **H** Game report | Move-by-move classification (blunder/mistake/inaccuracy), eval graph, accuracy with published formula, openings, PGN download, replay | A | P1 |
| **I** Progress | Rating history, accuracy trend, blunder frequency, motif strengths/weaknesses, training recommendations from real data | A→B | P1 |
| **J** Community | Friends, presence, invites, leaderboards, achievements, tournaments, reporting/blocking | B | P2 |
| **K** Advanced | Opening explorer, what-if, blunder-prevention warnings, challenge modes, spectator, opponent personalities | A/B | P2 |

### Definition of "done" per module

Every feature is tracked as `not started → in progress → implemented → tested → production ready`.
Nothing reaches *production ready* without: automated tests, error/empty/loading states, works in
the running app, responsive at 360 px and 1440 px, keyboard accessible, and docs updated. Backend
features cannot pass *tested* in this environment and will be labelled accordingly.

---

## 3. Technical architecture

```
┌──────────────────────────── Browser (Track A) ────────────────────────────┐
│  React 19 + TS + Vite                                                      │
│  ├─ Routes: / (dashboard) /play /analysis /puzzles /learn /solver /report  │
│  ├─ Zustand stores: gameStore, settingsStore, solverStore, puzzleStore      │
│  ├─ TanStack Query: server data only (disabled in local mode)              │
│  ├─ Rules authority: chess.js 1.4 (BSD-2)                                  │
│  ├─ Engine: Stockfish 19 WASM in Web Worker  ← UCI over postMessage        │
│  ├─ CV: canvas pipeline (board detect → squares → classify)                │
│  └─ Persistence: IndexedDB (games, analyses, solver sessions) + localStorage│
└───────────────┬───────────────────────────────────────────────────────────┘
                │ typed REST + STOMP/WebSocket (Track B, behind feature flag)
┌───────────────▼──────────── Spring Boot 3 / Java 21 (Track B) ────────────┐
│  api-gateway (REST + WS)  ├─ Auth (JWT, HTTP-only cookies, Argon2id)       │
│  game-service (authoritative rules via chesslib, clocks, idempotent moves) │
│  analysis-service (Stockfish workers + job queue)                          │
│  vision-service (OpenCV, optional server-side upgrade of Module E)         │
│  PostgreSQL 16 (source of truth) · Redis 7 (matchmaking, presence, cache)  │
│  Object storage (avatars, uploaded screenshots, TTL)                       │
└───────────────────────────────────────────────────────────────────────────┘
```

**Why this split.** Everything in Track A is real, testable engineering that produces a usable
product today. Track B is specified precisely enough (contracts + schema + state machines) that it
can be implemented and tested the moment a Java/Postgres runtime exists — without touching client
feature code.

**Client state rules.** Business logic lives in `src/core` (pure TS, no React). React components
render; stores orchestrate; nothing validates a move except the rules module. The engine never
mutates game state — it answers UCI-shaped questions.

---

## 4. Folder structure (Track A now, Track B reserved)

```
chessnow/
├── docs/                      # this plan, ADRs, schema, contracts, test strategy
├── public/
│   ├── engine/                # vendored stockfish lite-single (.js + .wasm + Copying.txt)
│   └── pieces/                # SVG piece set (own work, MIT-safe)
├── src/
│   ├── core/                  # pure, framework-free, unit-tested
│   │   ├── chess/             # rules facade over chess.js: legality, FEN/PGN, SAN
│   │   ├── engine/            # UCI worker client, difficulty presets, MultiPV parsing
│   │   ├── analysis/          # detectors (forks, pins, hanging, mate threats), report math
│   │   ├── vision/            # board detection, square extraction, piece classification
│   │   └── puzzles/           # puzzle model, validation, rating math
│   ├── features/              # feature-sliced UI + its store
│   │   ├── play/  analysis/  solver/  puzzles/  learn/  dashboard/  report/
│   ├── components/            # design-system primitives (Button, Card, Tabs, Tooltip…)
│   ├── stores/                # zustand (game, settings, solver, puzzle, session)
│   ├── server/                # typed API client + WS client (Track B), mock-free local impl
│   ├── lib/                   # storage (IndexedDB), sound, format, feature flags
│   ├── routes/                # React Router route table
│   └── styles/                # Tailwind v4 entry + design tokens
├── tests/                     # fixtures: FEN/PGN corpora, labeled board images
└── (Track B) backend/         # Spring Boot multi-module — created when runtime available
```

---

## 5. Database architecture (Track B — full DDL in `docs/DATABASE.md`)

PostgreSQL 16, normalised, UUIDv7 PKs, `created_at`/`updated_at` on every row,
`ON DELETE` chosen deliberately per relation, and partial/unique indexes for hot paths.

Core groups: **identity** (`users`, `user_profiles`, `user_preferences`), **social**
(`friendships`, `friend_requests`, `notifications`), **play** (`games`, `game_participants`,
`game_moves`, `game_invitations`, `matchmaking_queue`), **learning** (`puzzles`, `puzzle_attempts`,
`courses`, `lessons`, `lesson_progress`), **analysis** (`game_analyses`, `analysis_variations`,
`uploaded_positions`), **progression** (`chess_ratings`, `achievements`, `user_achievements`),
**competition** (`tournaments`, `tournament_participants`).

Key correctness decisions:
- `game_moves` has `UNIQUE (game_id, ply)` **and** `UNIQUE (game_id, client_move_id)` ⇒ duplicate
  move submissions are rejected by the database, not just by app logic.
- Clocks are server timestamps (`turn_started_at`, `white_ms_left`), never client-reported.
- `puzzle_attempts` stores `time_ms`, `hints_used`, `result` for real rating math.
- Retention: uploaded screenshots 30 days (deleted unless saved to a game/analysis);
  finished game PGNs kept; raw analysis cached 90 days; `uploaded_positions` deletable on request.

## 6. API architecture (contracts in `docs/API-CONTRACT.md`)

REST `/api/v1` (JSON, RFC 7807 errors, cursor pagination, `Idempotency-Key` on POSTs that create
games), plus STOMP-over-WebSocket `/ws` for live play. Thin controllers → services → repositories;
Bean Validation DTOs; one `@RestControllerAdvice`; 404 vs 403 never leaking existence.

Endpoints: `auth/*`, `users/*`, `games/*` (create, list, resign, draw-claim, moves),
`analysis/{gameId}`, `positions/analyze`, `puzzles/*`, `lessons/*`, `friends/*`, `leaderboards/*`,
`tournaments/*`, `queue/*`.

WS: `/app/game/{id}/move`, `/app/game/{id}/draw`, `/app/game/{id}/resign`,
`/topic/game/{id}` (authoritative event stream with monotonically increasing `seq` for reconnect
replay), `/topic/queue/{userId}`.

## 7. Chess engine integration

- **Binary:** `stockfish-19-lite-single.wasm` (GPLv3, 1.85 MB) vendored in `public/engine/`,
  loaded in a **Web Worker**; UCI over `postMessage`. Single-threaded ⇒ no SharedArrayBuffer, so no
  COOP/COEP headers and it works on plain static hosting (GitHub Pages, Netlify, Vercel, S3).
- **Interface:** `EngineClient` (`init`, `setStrength`, `analyse({fen, multipv, depth, movetime})`,
  `stop`, `quit`) with parsed `info` lines → typed `EngineLine { depth, seldepth, scoreCp|mate,
  pv, multipv }`. Swappable for a server-side Stockfish pool later with zero UI change.
- **Strength calibration:** `UCI_LimitStrength=true` + `UCI_Elo` (≈800–2850), plus capped depth and
  small random blunder budget for the two lowest levels. Each level is validated by **gauntlet
  games** against a fixed baseline and the measured Elo/PGN stored in `docs/ENGINE-CALIBRATION.md`.
  Labels are only printed next to measured numbers — no arbitrary names.
- **Analysis:** MultiPV 3 + `go depth N` (or `movetime`), transposition-aware; blunder/mistake/
  inaccuracy classification uses win-probability delta with the published logistic formula, and
  accuracy uses the standard per-move accuracy + harmonic mean. Formula and thresholds are shown in
  the UI ("how is this computed?"), not hidden.

## 8. Screenshot recognition architecture (Module E)

All client-side (privacy: the image never leaves the device unless the user saves it).

1. **Ingest** — file/paste/drag/camera; validate MIME + size; downscale to ≤1280 px on the long edge.
2. **Board detection** — grayscale → adaptive threshold → contour candidates → quadrilateral scoring
   (aspect ratio ≈1, area, convexity, interior grid-line energy). Fallback for cropped boards:
   largest low-variance rectangular region; manual 4-corner drag as last resort (always available).
3. **Warp** — perspective transform to a square 512×512 board.
4. **Square grid** — 8×8 sampling; per-square background lightness → orientation-agnostic
   (light/dark) classification and a check that the two clusters are well separated.
5. **Orientation** — infer from piece distribution (pawns on rank 2/7) *and* light-square colour,
   then **ask the user to confirm** ("Is White at the bottom?") — never silently assume.
6. **Classification** — per-square feature vector (silhouette occupancy, colour mass, template
   correlation against the app's own 12 piece renderings at multiple scales/weights), producing
   `{ piece: 'P'|…'k'|null, confidence: 0..1 }`.
7. **Confirm + correct** — board editor prefilled with *only* confident squares highlighted; every
   square editable by drag/select; empty-square and both-kings checks; validator warns on
   implausible setups (impossible checks, too many pawns, unreachable material) without pretending
   to prove reachability.
8. **Missing data is asked, never invented** — side to move, castling rights, en-passant target.
   FEN is emitted with those fields exactly as the user confirmed.
9. **Analysis** — only after confirmation: engine lines, threats, explanation, step-able variations.

**Accuracy policy.** Recognition quality is *measured*, not claimed: a labeled fixture set
(`tests/fixtures/boards/*` with per-square ground truth) yields a published per-square accuracy and
a full-board exact-match rate in `docs/VISION-ACCURACY.md`. Until measured on real screenshots from
lichess/chess.com/Chess24/mobile, the UI says "verify the detected position" rather than claiming
universal compatibility.

## 9. Multiplayer architecture (Track B, local dev server now)

- **Authoritative server:** client sends `{gameId, from, to, promotion, clientMoveId}`; server
  validates with chesslib against its own state, applies clocks from server time, persists, and
  broadcasts `{seq, move, fen, whiteMs, blackMs, status}`. Duplicate `clientMoveId` ⇒ idempotent
  no-op. Client never authors its own clock or result.
- **Reconnect:** on join, client sends last seen `seq`; server replays events after it, then live
  stream continues. Missed messages are therefore recoverable, and stale tabs cannot desync silently.
- **Rooms:** 8-char codes, unlisted, creator-chosen side or random, join-window expiry, max 2 seats.
- **Clocks:** authoritative timestamps; increment applied server-side on move; timeout adjudicated by
  the server with a grace window for network jitter.
- **Dev/test path:** a Node WebSocket server in-repo (same protocol, in-memory or SQLite state) lets
  two browser tabs play a real game here and lets the protocol be integration-tested today. It is
  explicitly labelled *local dev server — not a production deployment.*

## 10. Security

- Argon2id password hashing; JWT access (15 min) + rotating refresh in **HTTP-only, Secure,
  SameSite=Lax** cookies; CSRF double-submit token on state-changing routes.
- Authorisation on every object (game, analysis, room) — no IDOR; 403/404 policy documented.
- Bean Validation + strict DTO allow-lists; JPA parameter binding only (no string SQL).
- Upload pipeline: MIME sniff, extension allow-list, 8 MB cap, image re-encode, EXIF stripped,
  private bucket, short-lived signed URLs, TTL cleanup.
- Rate limits at the edge and per-route (login, register, analyse, room-create) via Redis counters.
- WebSocket authorisation at SUBSCRIBE time; per-socket quotas; no engine help in rated games.
- Helmet-class headers + strict CSP; React auto-escaping, no `dangerouslySetInnerHTML` on user data.
- Secrets only from env/secret manager (`VITE_*` contains nothing secret); `.env` git-ignored.
- Fair play: rated games disable engine/hint UI; suspicious-pattern review is advisory only —
  never an automatic ban.

## 11. UI/UX direction

Dark premium theme using the client's palette as design tokens: `#101114` canvas, `#191B21`
surfaces, `#8B7CFF` primary, `#35CFA2` secondary, `#F5F5F7` / `#A5A7B0` text. Subtle depth via
layered borders and low-opacity gradients (no noisy glow). Elegant serif display for headings
("Play. Learn. Analyze. Master."), clean sans for UI, tabular numerals for clocks/eval.

Board is the centrepiece: warm ivory/walnut or the slate theme; crisp SVG pieces; last-move,
check, legal-target dots, drag ghost, subtle capture/move animation (≤180 ms, `prefers-reduced-motion`
respected). Eval bar on the board edge; move list with `Nf3?!/?/??` glyphs; analysis rail with top-3
lines, each line steppable.

Feedback everywhere: loading skeleton → result; empty states that teach; errors that state what
failed and what to do; toasts for saves/copies. Mobile-first stacking (board → eval → moves), with
thumb-reachable controls, tap-tap move entry, and landscape optimisation. AA contrast throughout,
visible focus rings, full keyboard play (`Enter`/`Space` select, arrows to move, `Esc` cancel),
ARIA live announcements for check/mate/clock, tooltips on every icon-only control.

## 12. Phases and milestones

See `docs/ROADMAP.md` for exit criteria. Summary:

| Phase | Deliverable | Track | Gate |
|---|---|---|---|
| 0 | This plan + schema + contracts + ADRs | — | **your approval** |
| 1 | Design system + shell + routes + responsive layout | A | visual review |
| 2 | Chess core (rules, FEN/PGN, clocks, history) + tests | A | perft + rule suite green |
| 3 | Stockfish worker + 6 calibrated levels + playable game | A | full game vs engine, no console errors |
| 4 | Coach: eval bar, top-3 lines, detectors, explanations | A | explains real positions correctly |
| 5 | Screenshot solver end-to-end + measured accuracy | A | measured fixtures, correction flow |
| 6 | Puzzles + academy progress + persistence | A | puzzles solved/validated by tests |
| 7 | Game report + progress dashboard | A | accuracy math unit-tested |
| 8 | Backend: auth, games, Postgres, Redis, WS | B | integration + multiplayer tests |
| 9 | Multiplayer UI, matchmaking, tournaments, social | B | 2-client end-to-end |
| 10 | Docker, CI/CD, monitoring, security audit, hardening | B | green CI + audit checklist |

## 13. Biggest risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| No Java/Postgres runtime here | Track B cannot be verified | Contracts + DDL now; build/test when runtime exists; never label untested code "done" |
| Screenshot accuracy lower than expected | Signature feature disappoints | Confidence + mandatory correction UI; measured accuracy on labeled fixtures; manual board editor always available; no universal-compatibility claims |
| Stockfish WASM size/startup on mobile | Slow first analysis | 1.85 MB lite build, lazy-load on first use, pre-warm in worker, WASM cache |
| 2 vCPU sandbox | Slow engine/CI | Cap `Threads=1`, Hash≈16 MB, movetime caps; perf budgets documented |
| GPL-3.0 of Stockfish | Repo license forced to GPL-3.0 | Decide license now (ADR-0002); alternative is own MIT engine, weaker |
| "AI coach" without LLM key | Generic explanations | Deterministic detectors + engine facts; templated, attributable prose; LLM behind optional interface |
| Clock/desync bugs in multiplayer | Corrupted games | Server-authoritative clocks, `seq` replay, idempotent moves, integration tests |
| Rule-engine disagreement (client vs server) | Illegal/desynced games | chess.js client + chesslib server, both validated against a shared FEN/PGN corpus and perft vectors |
| Scope breadth | Nothing finished | Strict MVP gate below; feature tracker; one milestone at a time |

## 14. Recommended MVP (approved scope for the first build)

**In:** design system + shell; chess core with full rules & tests; Stockfish worker with 6 calibrated
levels; clocks; PGN/FEN import-export; undo/resign/draw/hint; eval bar + top-3 lines + tactical
detectors + explanations; screenshot solver with correction UI and measured accuracy; ~40 curated
puzzles + daily puzzle + streaks; local game history/stats (IndexedDB); post-game report with
published accuracy math; responsive + keyboard accessible.

**Out (explicitly deferred, shown as "coming with accounts" not as dead buttons):** accounts/OAuth,
online multiplayer, matchmaking, ratings, tournaments, leaderboards, friends, server-side analysis
cache, mobile apps.

## 15. Complexity and dependencies

| Workstream | Rough effort | Depends on |
|---|---|---|
| Design system + shell | 1 milestone | — |
| Chess core + tests | 1–2 | chess.js |
| Engine integration + calibration | 2 | Stockfish WASM |
| Coach/analysis layer | 2 | engine, detectors |
| Screenshot solver | 3–4 | CV pipeline, fixtures from you |
| Puzzles + academy | 2–3 | curated content (needs verified sources) |
| Report/progress | 1–2 | engine analysis |
| Backend (Spring/Postgres/Redis/WS) | 6–8 | **runtime availability** |
| CI/CD + deployment | 1 | hosting decision |

---

## Strongest architectural recommendation

1. **Ship Track A first as a real, self-contained product** — rules (chess.js), engine (Stockfish
   WASM), vision (browser CV), persistence (IndexedDB). It is fully buildable and testable here
   today, and it is genuinely useful the moment it exists.
2. **Freeze Track B contracts now** (schema, REST/WS, event model) and implement the backend in a
   separate milestone on infrastructure that can actually run Java and Postgres — do not fake it in
   this sandbox.
3. **Keep the engine as the only source of chess truth for recommendations**, with chess.js as the
   rules authority and deterministic detectors producing human explanations. No LLM claims.
4. **Treat the screenshot solver as a confidence-first workflow**, not a magic scanner: detect,
   show confidence, require confirmation, then analyse.
5. **License the repo GPL-3.0** while Stockfish is vendored (ADR-0002); if closed-source is a
   requirement, swap in an own-engine adapter instead.
