# ADR-0001 — chess.js as the rules authority

**Status:** accepted (Phase 0)

## Context
Chess correctness is non-negotiable, and the spec forbids implementing a rules engine from scratch
when trustworthy libraries exist. We need legal moves, SAN, FEN and PGN in the browser, and a second
implementation on the server later.

## Decision
- Client: **chess.js 1.4.0** (BSD-2-Clause, zero dependencies, actively maintained) is the single
  rules authority. No component may validate moves itself.
- Server (Track B): **chesslib** (Apache-2.0) on the JVM.
- Both are validated against the same FEN/PGN corpora and perft vectors, so a client/server
  disagreement is a test failure rather than a production bug.

## Consequences
- (+) Fast to integrate, well-tested, permissive licence, no build-time assets.
- (+) PGN/SAN handling for free, which matters for import/export and reports.
- (−) chess.js is not fast enough to be the engine's move generator at depth, so search runs inside
  Stockfish (see ADR-0002) rather than over chess.js.
- (−) Two rule implementations (JS/JVM) must be kept aligned by shared fixtures.
