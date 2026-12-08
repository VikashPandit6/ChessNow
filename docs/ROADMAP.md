# CHESS NOW — Roadmap

Milestones are sequential. Each one ends with a verification gate; nothing advances on "looks right".
Track A = buildable and testable in this environment. Track B = requires Java/Postgres/Redis runtime.

## Phase 0 — Architecture *(this deliverable)*
**Output:** `docs/PHASE-0-ARCHITECTURE.md`, `DATABASE.md`, `API-CONTRACT.md`, `ROADMAP.md`,
`FEATURE-STATUS.md`, `TESTING.md`, ADR-0001…0005.
**Gate:** product-owner approval before any application code.

## Phase 1 — Design system & shell (A)
Design tokens (palette, type scale, spacing, radii, motion), Tailwind v4 setup, primitives
(Button, Card, Tabs, Dialog, Tooltip, Toast, Skeleton, EmptyState, ErrorState), app shell with
top bar + responsive layout, React Router routes with real page skeletons, accessibility baseline.
**Gate:** keyboard reachable everywhere, AA contrast, 360/768/1440 px layouts reviewed.

## Phase 2 — Chess core (A)
`src/core/chess` facade over chess.js: legal moves, SAN, FEN, PGN, check/mate/stalemate/draws,
history with undo/redo, clock model, PGN import/export.
**Gate:** perft vectors + rules suite green; FEN/PGN round-trip tests; no rule logic in React.

## Phase 3 — Play vs Stockfish (A)
Vendored Stockfish worker + `EngineClient`; six levels calibrated via right-sizing `UCI_Elo`/depth
and gauntlet results; board interaction (drag + tap, highlights, promotion picker, check banner);
clocks supporting bullet/blitz/rapid/increment; resign, draw claim by rules, hint, undo (casual).
**Gate:** complete games vs each level with no console errors; calibration table produced;
duplicate/late move attempts rejected by the core.

## Phase 4 — Coach & analysis (A)
MultiPV 3 analysis, eval bar (smoothed, with mate handling), line stepper, tactical detectors
(fork, pin, skewer, hanging piece, discovered attack, mate threat, back-rank, overloaded defender),
templated explanations that quote engine facts, "what if" comparison of played vs best move.
**Gate:** detector unit tests on constructed positions; explanations never contradict eval.

## Phase 5 — Screenshot solver (A)
Ingest → board detect → warp → grid → orientation → classify with confidence → correction editor →
confirm side-to-move/castling/ep → validation → analysis. Manual board editor as universal fallback.
**Gate:** labeled fixture set with measured per-square accuracy + whole-board exact match recorded in
`docs/VISION-ACCURACY.md`; ambiguous images route to correction, never a confident wrong answer.

## Phase 6 — Puzzles & academy (A)
Puzzle model with provenance, curated set per motif and mate-in-N, daily puzzle, streak, hints,
retry, rating updates; five-level academy with interactive positions, quizzes, progress persistence.
**Gate:** every puzzle's solution verified by the engine at build time; no unsourced puzzle data.

## Phase 7 — Report, progress, persistence (A)
Full-game analysis pipeline, blunder/mistake/inaccuracy classification, accuracy math with published
methodology, eval graph, opening identification, PGN download; IndexedDB history, personal stats,
weakness summary derived from real moves.
**Gate:** accuracy math unit-tested against known score sequences; report reproducible from PGN.

## Phase 8 — Backend foundation (B)
Spring Boot modules, Postgres migrations (Flyway), auth with rotating refresh + CSRF, users,
game persistence, Redis presence/matchmaking skeleton, Docker compose, integration tests.
**Gate:** auth + game API integration tests; no secrets in repo; contract tests against client types.

## Phase 9 — Online multiplayer (B)
Authoritative WebSocket play, rooms/invites, clocks from server time, reconnect via `seq` replay,
idempotent moves, rematch; client UI against the same `GameTransport` interface used locally.
**Gate:** two-client end-to-end (join, play, disconnect, reconnect, resign, timeout), duplicate-move
and stale-ply tests.

## Phase 10 — Ratings, social, tournaments (B)
Glicko-2 ratings, leaderboards, friends/presence, achievements, tournaments, anti-cheat advisories.
**Gate:** rating math tests; authorisation tests; live-help blocked in rated games.

## Phase 11 — Production (B)
Docker images, GitHub Actions CI/CD, environment config, monitoring/logging, backups, rate limits,
security audit checklist, performance budget, deployment docs.
**Gate:** green CI, audit sign-off, load test results.

---

## Sequencing rule

Track A is complete and shippable before Track B starts in earnest. Within Track B, auth → games →
WS → ratings/social. Any milestone may be reordered only by explicit product-owner decision, and
`FEATURE-STATUS.md` is updated when it happens.
