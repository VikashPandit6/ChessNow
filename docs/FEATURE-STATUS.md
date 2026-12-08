# CHESS NOW — Feature status tracker

States: `Not started` → `In progress` → `Implemented` → `Tested` → `Production ready`.
"Tested" requires automated tests that run in CI. Track B rows cannot exceed `Not started` until a
Java/Postgres runtime exists.

_Last updated: Phase 3 — playable game vs Stockfish. Backend still not implemented._

## Track A — client, engine, vision

| # | Feature | Track | Status | Notes |
|---|---|---|---|---|
| 1 | Repo scaffold (Vite/React/TS) + design tokens | A | Implemented | builds, 4 smoke tests, dev server verified |
| 20a | Screenshot fixture dataset (3 samples) | A | Tested | 2 verified FENs, 1 robustness case; validated in CI |
| 20b | Dataset validator (identity/count/truth guard) | A | Tested | negative-tested: rejects fake FEN on unverified sample |
| 2 | Design tokens + primitives + shell | A | Not started | Phase 1 |
| 3 | Chess rules facade (chess.js) | A | Tested | 25 tests: special moves, all draw rules, FEN/PGN |
| 4 | Move history, undo/redo, clocks model | A | Implemented | history + undo done; clocks not built yet |
| 5 | FEN import/export | A | Tested | load/export, invalid FEN rejected |
| 6 | PGN import/export | A | Tested | replay round-trip, unreplayable PGN rejected |
| 7 | Player self-test (checks with identity) | A | Not started | Phase 2 |
| 8 | Stockfish WASM worker | A | Tested | real binary smoke-tested over UCI in CI |
| 9 | 6 calibrated difficulty levels | A | Implemented | 6 presets live; calibration NOT measured yet |
| 10 | Board interaction (drag, tap, promote) | A | Implemented | tap-to-move + promotion; drag & drop pending |
| 11 | Clocks (bullet→rapid, increment) | A | Not started | Phase 3 |
| 12 | Resign / draw / hint / undo | A | Implemented | resign, hint (full strength), undo; draw agreement pending |
| 13 | Eval bar + top-3 lines + line stepper | A | Not started | Phase 4 |
| 14 | Tactical detectors (fork/pin/skewer/hanging…) | A | Not started | Phase 4 |
| 15 | Templated explanations from engine facts | A | Not started | Phase 4 |
| 16 | Screenshot ingest (file/paste/drag/camera) | A | Not started | Phase 5 |
| 17 | Board detection + perspective warp | A | Not started | Phase 5 |
| 18 | Piece classification with confidence | A | Not started | Phase 5 |
| 19 | Correction editor + FEN confirmation | A | Not started | Phase 5 |
| 20 | Measured vision accuracy report | A | Not started | Phase 5, needs labeled fixtures |
| 21 | Manual board editor (fallback) | A | Not started | Phase 5 |
| 22 | Puzzle engine + curated puzzle set | A | Not started | Phase 6, provenance required |
| 23 | Daily puzzle, streaks, puzzle rating | A | Not started | Phase 6 |
| 24 | Academy: 5 levels, interactive lessons | A | Not started | Phase 6 |
| 25 | Game report + accuracy math | A | Not started | Phase 7 |
| 26 | IndexedDB history + local stats | A | Not started | Phase 7 |
| 27 | Responsive + keyboard + reduced motion | A | Not started | Phase 1 onward |
| 28 | Sound effects (Web Audio, synthesized) | A | Not started | Phase 3 |

## Track B — backend platform

| # | Feature | Status | Blocker |
|---|---|---|---|
| 30 | Spring Boot skeleton + Flyway schema | Not started | no JDK |
| 31 | Auth (JWT cookies, Argon2id, CSRF) | Not started | no JDK/Postgres |
| 32 | Users/profiles/preferences API | Not started | no JDK/Postgres |
| 33 | Game persistence + authoritative moves | Not started | no JDK/Postgres |
| 34 | WebSocket play + reconnect replay | Not started | no JDK |
| 35 | Private rooms / invite codes | Not started | no JDK |
| 36 | Matchmaking (Redis) | Not started | no Redis |
| 37 | Glicko-2 ratings + leaderboards | Not started | no Postgres |
| 38 | Friends/presence/notifications | Not started | no JDK/Redis |
| 39 | Tournaments | Not started | no Postgres |
| 40 | Server-side analysis jobs | Not started | no JDK/engine host |
| 41 | Server-side vision service (optional) | Not started | no Python/OpenCV deploy target |
| 42 | Docker, CI/CD, monitoring | Not started | no Docker daemon |
| 43 | Security audit + load testing | Not started | needs deployed stack |

## Explicitly out of scope until approved

LLM-generated commentary (no key, and prose must stay attributable), payments, mobile apps,
server-side screenshot OCR, spectator mode, opening explorer data (needs licensed source).
