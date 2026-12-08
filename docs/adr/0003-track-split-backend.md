# ADR-0003 — Track A/Track B split: no fake backend

**Status:** accepted (Phase 0)

## Context
The product requires Spring Boot, PostgreSQL, Redis, Docker, WebSockets and JWT. The build
environment has **no JDK, no Docker, no Postgres, no Redis** (verified). Project rules forbid
claiming untested functionality and forbid fake implementations.

## Decision
1. Deliver a complete, testable **client product** first (Track A): rules, engine, vision, puzzles,
   reports, local persistence.
2. Specify the backend **fully now** (schema, REST/WS contracts, state machines, test plan) so it can
   be implemented without reshaping client features.
3. Build the backend (Track B) in a milestone where a Java/Postgres runtime exists — locally or in
   CI with Testcontainers.
4. Client integration is written against typed interfaces with a documented local implementation;
   server-dependent UI is labelled "requires account/sign-in", never a button that silently no-ops.

## Consequences
- (+) Everything shipped is real and verified; no mock API pretends to work.
- (+) Track A is useful and demoable on its own.
- (−) Accounts, online play, ratings, tournaments and leaderboards are not usable until Track B.
- (−) Some client code (transport, API client, stores) is written before its server exists; contracts
  must be kept in sync via type tests.
