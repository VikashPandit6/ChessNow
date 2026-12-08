# Running ChessNow locally in VS Code

Verified end to end: a clean clone of this branch installs, builds, passes 59 tests, validates the
fixture dataset and boots the real Stockfish binary.

## 1. What you need

| Tool | Version | Check |
|---|---|---|
| Node.js | **22.12 or newer** (or 24.x) | `node -v` |
| npm | comes with Node | `npm -v` |
| Git | any recent version | `git --version` |
| VS Code | any recent version | — |

Why 22.12+: Vite 8 requires `^20.19 || >=22.12`, and Vitest requires `^22.12 || ^24 || >=26`.
Node 20.19 will run the dev server but **not** the tests.

Install Node with one of these if `node -v` is too old:

```bash
# nvm (macOS/Linux)
nvm install 22 && nvm use 22

# Windows: winget
winget install OpenJS.NodeJS.LTS
```

The repo ships `.nvmrc`, so inside the project folder `nvm use` picks the right version.

## 2. Get the code

```bash
git clone https://github.com/VikashPandit6/ChessNow.git
cd ChessNow
git checkout arena/7b3c9031-chessnow
```

## 3. Open it in VS Code

```bash
code .
```

VS Code will offer the recommended extensions (`.vscode/extensions.json`) — accept them. Nothing is
mandatory; the project runs with zero extensions.

## 4. Install dependencies (once)

```bash
npm ci
```

`npm ci` installs exactly what `package-lock.json` pins. Use `npm install` only if you are changing
dependencies. Nothing else to download: **Stockfish is already in `public/engine/`** (1.85 MB), so
the engine works offline on first run.

## 5. Run the app

**From the terminal**

```bash
npm run dev
```

**Or from VS Code:** `Terminal → Run Task… → dev` (or `Ctrl/Cmd + Shift + B` if you set it as the
default build task — `build` is the default here, so prefer the task menu).

Then open **http://localhost:5173**.

What you should see: the standard position, "White to move", and a brief "Starting Stockfish…"
notice that disappears once the worker handshake finishes (usually under a second). Click a pawn,
then a highlighted square — the engine answers.

## 6. Debug with breakpoints

1. Start the `dev` task first (the launch configs attach to the running dev server).
2. Press `F5` and choose **Chrome: ChessNow**.
3. Set a breakpoint in `src/features/play/PlayPage.tsx` (for example inside `handleSquareClick`).

Source maps are on, so TypeScript breakpoints hit the original files. To debug a single test file:
open it and choose **Node: current test file**.

## 7. Run the tests

```bash
npm test          # one shot (59 tests)
npm run test:watch  # watch mode
```

Or click the flask icons in the Testing sidebar (Vitest extension).

Extra checks:

```bash
npm run dataset:validate   # validates the screenshot fixtures (FENs, counts, no fake ground truth)
npm run engine:smoke       # boots the shipped Stockfish and speaks UCI to it
npm run verify             # all of the above + typecheck + production build
```

`npm run verify` is exactly what CI runs; if it passes locally, the branch is green.

## 8. Production build

```bash
npm run build     # typecheck + bundle into dist/
npm run preview   # serve dist/ at http://localhost:4173
```

`dist/` is a static folder — it can be dropped on Netlify, Vercel, GitHub Pages or any file host.
Keep the `engine/` subfolder next to the app, since the worker loads the wasm from there.

## 9. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `Vite requires Node.js version 20.19+ or 22.12+` | old Node | install Node 22 LTS, reopen the terminal |
| `Unsupported engine` / tests fail with a Node error | Node 20.19 runs Vite but not Vitest | use Node 22.12+ |
| Board says **Engine unavailable** | `public/engine/` was deleted, or the page was opened from `file://` | serve over http (`npm run dev`), check `http://localhost:5173/engine/chessnow-worker.js` returns the script |
| Engine takes a moment, then plays | wasm compile on first load | expected; it is cached afterwards |
| Port 5173 already in use | another dev server | Vite picks the next free port — read the URL in the terminal, or run `npm run dev -- --port 5174` |
| "Copy PGN" reports it could not copy | clipboard blocked on non-HTTPS/embedded pages | copy from `npm run dev` in a normal browser tab, or read the FEN from the move panel |
| Pieces render as boxes/tofu | the piece glyphs come from a system font | install a font with chess symbols (DejaVu Sans or Noto Sans Symbols 2). A bundled SVG set is a known TODO |
| `npm ci` fails on a stale lockfile | lockfile out of sync | `npm install`, commit the updated lockfile |

Windows notes: everything above works in PowerShell or the VS Code terminal; no bash required. If
`npm` scripts are blocked by execution policy, run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

## 10. Where things live

```
src/core/chess/       rules facade over chess.js (single source of legality truth)
src/core/engine/      UCI client, protocol parsing, difficulty presets
src/features/play/    board, play page, promotion picker
src/styles/           design tokens (global.css) and board styles
public/engine/        Stockfish 19 wasm + worker shell + GPL-3.0 licence
test-dataset/         screenshot fixtures with verified FENs
tools/                dataset validator, real-engine smoke test
docs/                 architecture, roadmap, API contracts, ADRs
```

Conventions worth knowing before editing: rules logic lives only in `src/core/chess` (no component
validates a move), and the engine is the only thing allowed to recommend a move.

## 11. Licence note

`public/engine/` contains Stockfish (GPL-3.0). A build that ships it is a GPL-3.0 distribution — see
`THIRD-PARTY-NOTICES.md` and `docs/adr/0002-engine-stockfish-wasm.md`. Running it locally is
unaffected.
