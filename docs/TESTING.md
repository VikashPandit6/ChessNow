# CHESS NOW — Testing strategy

Rule: a feature is only "Tested" when these run in CI against the real implementation.

## Chess correctness (highest priority)

- **Perft** with chess.js: start position and Kiwipete/position-4/position-5 fixtures to depth
  3–5; node counts must match published values exactly.
- **Rule suite**: castling (blocked by pieces, through check, after rook/king move, rights after
  capture on corner), en passant (including discovered check and pinned-ep edge cases), promotion
  (all four pieces, with capture, checkmate), threefold repetition, fifty-move, seventy-five-move,
  insufficient material (KvK, KvKN, KvKB, KBvKB same colour), stalemate, checkmate.
- **FEN round-trip**: parse → serialise → strict equality across a corpus of legal and edge FENs.
- **PGN**: import → replay → export identity; NAG/comment preservation where supported; illegal
  PGN rejected with a specific error.
- **Invariant**: no UI component performs legality checks; a repo-wide test asserts that rule
  functions are only imported from `src/core/chess`.

## Engine integration

- Worker handshake, `uciok` parsing, `readyok`, `bestmove`, `info` line parsing (cp/mate, MultiPV,
  bound flags), `stop` mid-search, restart after crash, `UCI_LimitStrength` accepted.
- Search determinism with fixed depth; mate-score handling (UI must show `M5`, not `cp 9999`).
- Calibration gauntlet: N games per level vs a fixed baseline, Elo estimate with error bars recorded
  in `docs/ENGINE-CALIBRATION.md`.

## Analysis & detectors

- Constructed positions per motif (fork, pin, skewer, hanging piece, discovered attack, back-rank)
  with expected detections, plus negative cases (no false positives on quiet positions).
- Accuracy/classification math unit-tested against hand-computed win-probability sequences.
- Every generated explanation string is validated to reference real PV/eval data.

## Vision (Module E)

- Labeled fixtures: per-square ground-truth JSON for each test image.
- Metrics in CI: per-square accuracy, whole-board exact match, orientation detection rate,
  false-confidence rate (confident + wrong — this one must trend to ~0).
- Robustness cases: light/dark themes, truncated boards, rotation, JPEG artifacts, mobile aspect.
- Flow tests: low confidence ⇒ correction UI appears; unconfirmed position ⇒ analysis is blocked.

## UI / UX

- Vitest + React Testing Library: board interaction (drag + tap), promotion dialog, clock display,
  undo, hint, empty/error states.
- Accessibility: axe checks on every route; keyboard-only play test; focus-trap in dialogs;
  contrast assertions on design tokens.
- Responsive smoke tests at 360 / 768 / 1440 px.

## Backend (Track B, when runtime exists)

- Unit (services, rating math), `@SpringBootTest` integration with Testcontainers Postgres/Redis,
  API contract tests against the typed client, auth/authorisation matrix (IDOR, CSRF, replay),
  WebSocket tests (two clients, duplicate move, stale ply, disconnect/reconnect, timeout).

## CI

GitHub Actions: `typecheck → lint → unit tests → build → (Track B) integration → e2e`. Failures
block merge. Coverage is reported but not gamed; chess rules and analysis math require near-full
coverage.
