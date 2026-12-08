# Screenshot-recognition test dataset

Ground truth for evaluating **Analyze Any Position** (Module E). The rule that governs this folder:

> **A FEN is stored only when it can be verified.** If the image does not establish a field, that
> field is marked `unverified` and scored as *not applicable* — never filled with a plausible
> default. A guessed field inflates accuracy and hides real failures.

## Layout

```
test-dataset/screenshot-recognition/
├── manifest.json          # every planned sample, including ones not yet supplied
├── sample-01/
│   ├── screenshot.png     # original, unmodified
│   └── metadata.json      # verified ground truth + provenance
├── sample-02/…
├── sample-03/…
└── results/               # output of a test run (created by the harness, not hand-edited)
    └── <run-id>.json
```

## `metadata.json` schema

| Field | Type | Meaning |
|---|---|---|
| `sampleId` | string | Must equal the folder name |
| `status` | `verified` \| `unverified` | Whether placement ground truth exists |
| `platform` / `device` | string | `lichess`, `chess.com`, … / `desktop`, `mobile` |
| `theme` / `pieceSet` | string | Board theme and piece set as displayed |
| `orientation` | `white-bottom` \| `black-bottom` | Which colour is at the bottom |
| `image` | object | File, real pixel size, format, `screen-capture` or `photograph-of-screen` |
| `fen` | string \| null | **Verified** FEN, or `null` when unverifiable |
| `sideToMove` | `white` \| `black` \| null | Verified side to move |
| `expectedPieceCount` | number \| null | Total pieces on the board |
| `pieceCounts` | `{white, black}` \| null | Per-colour counts, cross-checked by the validator |
| `fenFields` | object | Per-field verification: `placement`, `sideToMove`, `castling`, `enPassant`, `moveCounters` |
| `verification` | object | `source`, `method`, `verifiedBy`, `date` — how the truth was established |
| `boardRegion` | object | Approximate board rectangle + tolerance, for detection metrics |
| `capabilities` | string[] | Metrics this sample is valid for |
| `capabilitiesExcluded` | string[] | Metrics it must not be scored on |
| `difficulty` / `tags` / `notes` | — | Human context for failure triage |

`recognitionConfidence`, `detectedFen` and `pass`/`fail` are **not** fixture fields: they are outputs
of a run and live in `results/<run-id>.json`.

## Metrics (how accuracy is measured)

| Metric | Definition | Ground truth needed |
|---|---|---|
| **Board detection** | IoU of the predicted board quadrilateral with the annotated region; pass at IoU ≥ 0.90, or corner error ≤ 2 % of board size | `boardRegion` |
| **Square detection** | Mean distance between predicted and ideal square centres after warping, normalised by square size; pass at ≤ 3 % | derived from board region |
| **Piece recognition** | Per-square accuracy over all 64 squares, plus separate *occupied-square* accuracy and *empty-square* precision (false piece on an empty square is counted separately because it corrupts analysis silently) | verified `fen` |
| **Exact position accuracy** | Share of samples where all 64 squares match (all-or-nothing, no partial credit) | verified `fen` |
| **FEN accuracy** | Per-field match: placement, side to move, castling, en passant, counters. Fields marked `unverified` are reported as `N/A`, excluded from the denominator, and counted in an `unobservable` column so the score cannot be inflated by asking for information the image never had | verified `fenFields` |
| **Confidence calibration** | Expected calibration error over 10 bins plus **false-confidence rate** (share of squares predicted with confidence ≥ 0.90 that are wrong — must trend to 0) and coverage (share of squares above threshold) | verified `fen` |
| **Safety assertions** | 1) unverified samples must never yield an analysis recommendation without user confirmation; 2) low-confidence squares must surface in the correction UI; 3) the manual board editor must always be reachable | none |

A run report must state the number of samples per metric and per difficulty bucket. A headline
percentage is not reported while the fixture set has fewer than 20 verified samples — small sets are
shown as raw counts (`17/19 squares …`) instead of a single deceptive number.

## Current fixtures

| # | Sample | Platform / device | Theme | Difficulty | Ground truth |
|---|---|---|---|---|---|
| 1 | `sample-01` | lichess / desktop | wood | easy | ✅ verified — FEN rendered by lichess in the screenshot |
| 4 | `sample-02` | chess.com / desktop | green | easy | ✅ verified — transcribed and cross-checked against the visible move list (1.e4 e5 2.f3 Nc6) |
| 6 | `sample-03` | chess.com / mobile | green | hard | ⚠️ **unverified** — photo of a phone screen, ~12° rotation, finger occlusion; no FEN asserted |

`sample-03` exists to prove the *honest* failure path: a hard image must route the user to the
correction editor rather than produce a confident wrong position. To promote it, confirm all 64
squares in the correction UI and store the confirmed FEN.

Seven samples from the planned list are still missing (see `manifest.json`: dark theme, lichess
mobile, alternative piece set, black-at-bottom ×2, complex middlegame, endgame). Supplying those is
what moves the vision metric from "promising" to "measured".

## Adding a sample

1. Create `sample-NN/`, drop the **original** file in unmodified as `screenshot.png` (or `.jpg`).
2. Transcribe the position square by square. Cross-check with a second source when one exists
   (rendered FEN, move list, PGN export).
3. Fill `metadata.json`; set `status: "unverified"` and `fen: null` if any placement is uncertain —
   do not guess.
4. Add the row to `manifest.json`.
5. Run `node tools/validate-dataset.mjs` — it re-parses every FEN, checks king counts, compares
   piece counts against the declared FEN and flags unverified samples that still carry a FEN.

## Why the validator exists

The dataset is the measuring instrument. If a fixture is internally inconsistent (FEN says 32
pieces, `expectedPieceCount` says 31; or two white kings), every accuracy number downstream is
wrong. The validator is run in CI so the instrument is checked before it is used to judge the code.
