# ADR-0004 — In-browser CV for the screenshot solver, confidence-first UX

**Status:** accepted (Phase 0)

## Context
The signature feature must turn a screenshot into a FEN, without a trained model we cannot train or
host here. Guessing produces confident nonsense, which is worse than no feature.

## Decision
Client-side pipeline: ingest → board-quad detection (edge/threshold/contour scoring) → perspective
warp → 8×8 grid → orientation inference → per-square classification by template correlation against
the app's own piece renderings → **confidence per square** → user correction editor → explicit
confirmation of side-to-move / castling / en-passant → validate → analyse.

- No analysis output unless the user confirms the position.
- Low-confidence squares are highlighted for correction rather than filled in silently.
- Missing metadata (turn, rights) is always asked, never inferred.
- Accuracy is published from a labeled fixture set; no compatibility claims before measurement.
- Server-side OpenCV/Python pipeline remains a documented upgrade path (Track B) behind the same
  `Recognizer` interface.

## Consequences
- (+) Privacy (image stays on device), no hosting cost, works offline.
- (+) Failure mode is "please correct this", which is honest and still useful.
- (−) Lower accuracy than a trained CNN on exotic piece sets; measured, and improved iteratively
  with fixtures supplied by the product owner.
