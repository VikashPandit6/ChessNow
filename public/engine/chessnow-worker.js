/*
 * CHESS NOW engine worker.
 *
 * Stockfish.js (GPL-3.0) installs its own `onmessage` handler when loaded inside a worker: it
 * accepts UCI command strings via postMessage and replies with line strings. So this file only has
 * to load it — no protocol glue, and no bundler involvement (it is a classic worker in /public so
 * the .wasm sits next to the script and can be fetched with the right MIME type).
 */
importScripts('./stockfish-19-lite-single.js');
