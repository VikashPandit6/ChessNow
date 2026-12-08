# Engine assets

`stockfish-19-lite-single.{js,wasm}` is Stockfish 19 compiled to WebAssembly by the
[stockfish.js](https://github.com/nmrugg/stockfish.js) project (© Chess.com, LLC), licensed
**GPL-3.0** — full text in `Copying.txt`.

- Build: `lite-single` = single-threaded, no `SharedArrayBuffer`, so it runs on any static host
  without COOP/COEP headers. Size: 1.85 MB wasm + 28 kB loader.
- Verified in this repository's environment: depth 12 in 359 ms (~465k nps) on 2 vCPU.
- `chessnow-worker.js` is the classic worker shell: Stockfish installs its own `onmessage`
  handler, so the file simply loads it and the app speaks UCI to it.

Because this binary is distributed with the app, the distributed build is subject to GPL-3.0.
The repository-wide licence choice is tracked in `docs/adr/0002-engine-stockfish-wasm.md` and is
still pending the product owner's confirmation.
