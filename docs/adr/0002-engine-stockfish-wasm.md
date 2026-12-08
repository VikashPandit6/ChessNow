# ADR-0002 — Stockfish WASM as the engine; GPL-3.0 licence implications

**Status:** accepted pending product-owner confirmation of licence

## Context
Recommendations must come from a real engine. Options: (a) Stockfish WASM, (b) Stockfish on the
server only, (c) an own TypeScript engine.

## Evidence (measured in the build sandbox, 2 vCPU)
`stockfish-19-lite-single.wasm` is **1.85 MB**, single-threaded (no SharedArrayBuffer ⇒ no
COOP/COEP headers needed), and reached **depth 12 in 359 ms (~465k nps)** with MultiPV and
`UCI_LimitStrength`/`UCI_Elo` working.

## Decision
Vendor the lite single-threaded build in `public/engine/` and drive it over UCI from a Web Worker,
behind an `EngineClient` interface so a server-side Stockfish pool can replace it without UI change.
Difficulty uses `UCI_LimitStrength` + `UCI_Elo` with depth caps, calibrated by gauntlet games.

## Consequences
- (+) Genuine Stockfish strength, offline-capable, zero server cost, works on static hosting.
- (+) Strong endgame/mate play that an own engine would not match soon.
- (−) **GPL-3.0**: distributing the app with this binary makes the distribution GPL-3.0. We ship
  `Copying.txt` and a source link, and license the repo GPL-3.0.
- (−) If a closed-source product is required, this ADR must be superseded by an own-engine adapter
  (MIT) — explicitly weaker play, and a separate milestone.
- (−) 1.85 MB lazy-loaded asset on first analysis; mitigations: lazy import, worker pre-warm, cache.
