#!/usr/bin/env node
/**
 * Engine smoke test — runs the SAME Stockfish asset that ships to the browser and speaks UCI
 * exactly like EngineClient does, so a broken asset or a wrong command sequence fails here instead
 * of silently degrading the app to "engine unavailable" in the browser.
 *
 * Usage: node tools/engine-smoke.mjs
 */
import { copyFileSync, existsSync, mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ENGINE_JS = new URL('../public/engine/stockfish-19-lite-single.js', import.meta.url);
const ENGINE_WASM = new URL('../public/engine/stockfish-19-lite-single.wasm', import.meta.url);

function die(message) {
  console.error(`✗ ${message}`);
  process.exit(1);
}

if (!existsSync(ENGINE_JS) || !existsSync(ENGINE_WASM)) {
  die('engine assets missing from public/engine/ — run `npm run engine:install`');
}
console.log(`engine loader: ${(statSync(ENGINE_JS).size / 1024).toFixed(1)} kB`);
console.log(`engine wasm:   ${(statSync(ENGINE_WASM).size / 1048576).toFixed(2)} MB`);

// package.json sets "type": "module", so a bare import of the loader would be parsed as ESM while
// it is a CommonJS/worker script. Load a .cjs copy instead — same bytes, correct module semantics.
const scratch = mkdtempSync(join(tmpdir(), 'chessnow-engine-'));
const loaderCopy = join(scratch, 'stockfish.cjs');
copyFileSync(fileURLToPath(ENGINE_JS), loaderCopy);
// The loader's Node branch resolves the wasm next to itself as `stockfish.wasm`.
copyFileSync(fileURLToPath(ENGINE_WASM), join(scratch, 'stockfish.wasm'));

const module = await import(pathToFileURL(loaderCopy).href);
const factory = typeof module.default === 'function' ? module.default : module.Stockfish;
if (!factory) die('engine module exposes no factory');

const engine = await factory({
  locateFile: (file) => fileURLToPath(new URL(`../public/engine/${file}`, import.meta.url)),
});

const lines = [];
engine.listener = (line) => lines.push(String(line));
const send = (command) => engine.processCommand(command);

const waitFor = (predicate, timeoutMs, what) =>
  new Promise((resolve, reject) => {
    const started = Date.now();
    const tick = () => {
      const hit = lines.find(predicate);
      if (hit) return resolve(hit);
      if (Date.now() - started > timeoutMs) return reject(new Error(`timeout waiting for ${what}`));
      setTimeout(tick, 20);
    };
    tick();
  });

const tests = [];
const record = (name, ok, detail) => {
  tests.push({ name, ok, detail });
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`);
};

// 1. handshake
const t0 = Date.now();
send('uci');
const uciok = await waitFor((l) => l === 'uciok', 20_000, 'uciok');
const idLine = lines.find((l) => l.startsWith('id name'));
record('UCI handshake', Boolean(uciok), `${idLine ?? 'no id'} (${Date.now() - t0} ms, this is what EngineClient.init waits for)`);

send('isready');
await waitFor((l) => l === 'readyok', 20_000, 'readyok');
record('readyok', true);

// 2. mate in one (back-rank rook) must be found
lines.length = 0;
send('setoption name MultiPV value 3');
send('ucinewgame');
send('position fen 6k1/5ppp/8/8/8/8/8/R6K w - - 0 1');
send('go depth 12 movetime 1500');
const best1 = await waitFor((l) => l.startsWith('bestmove'), 20_000, 'bestmove');
record('finds mate in 1 (Ra8#)', /bestmove a1a8/.test(best1), best1);

const pvLines = lines.filter((l) => l.includes(' multipv ') && l.includes(' pv '));
record('emits MultiPV info lines', pvLines.length > 0, `${pvLines.length} info lines`);
const mateScore = pvLines.some((l) => /score mate 1/.test(l));
record('reports a mate score', mateScore, pvLines.at(-1)?.slice(0, 80) ?? '');

// 3. strength limiting must be accepted and still produce a legal move
lines.length = 0;
send('setoption name UCI_LimitStrength value true');
send('setoption name UCI_Elo value 800');
send('position startpos moves e2e4 e7e5');
send('go depth 2 movetime 300');
const best2 = await waitFor((l) => l.startsWith('bestmove'), 20_000, 'bestmove at 800 Elo');
const legalShape = /^bestmove [a-h][1-8][a-h][1-8][qrbn]?/.test(best2);
record('limited-strength search returns a legal-shaped move', legalShape, best2);

// 4. no-strength-limit path (Master level)
send('setoption name UCI_LimitStrength value false');
send('position startpos');
send('go depth 8 movetime 400');
const best3 = await waitFor((l) => l.startsWith('bestmove') && l !== best2, 20_000, 'bestmove unlimited');
record('unlimited search returns a move', /^bestmove [a-h][1-8][a-h][1-8]/.test(best3), best3);

send('quit');

const failed = tests.filter((t) => !t.ok);
console.log(`\n${tests.length - failed.length}/${tests.length} engine checks passed`);
if (failed.length) {
  console.error('Engine smoke test FAILED');
  process.exit(1);
}
console.log('Engine ok ✓');
process.exit(0);
