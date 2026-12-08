#!/usr/bin/env node
/**
 * Validates the screenshot-recognition fixture dataset.
 *
 * The dataset is the instrument used to judge the vision pipeline, so it is checked in CI before it
 * is trusted: every FEN must parse, every position must be plausible (one king per side, correct
 * piece counts), declared metadata must agree with the FEN, and an "unverified" sample must not
 * carry a FEN (which would silently become fake ground truth).
 *
 * Usage: node tools/validate-dataset.mjs [--dataset test-dataset/screenshot-recognition]
 */
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Chess } from 'chess.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const argIdx = process.argv.indexOf('--dataset');
const DATASET = argIdx !== -1 ? process.argv[argIdx + 1] : 'test-dataset/screenshot-recognition';
const DIR = isAbsolute(DATASET) ? DATASET : join(ROOT, DATASET);

const REQUIRED_FIELDS = [
  'sampleId', 'status', 'platform', 'device', 'theme', 'orientation',
  'image', 'fen', 'sideToMove', 'expectedPieceCount', 'pieceCounts', 'fenFields', 'verification',
];
const ORIENTATIONS = new Set(['white-bottom', 'black-bottom']);
const STATUSES = new Set(['verified', 'unverified']);

const errors = [];
const warnings = [];
const rows = [];

const fail = (sample, msg) => errors.push(`[${sample}] ${msg}`);
const warn = (sample, msg) => warnings.push(`[${sample}] ${msg}`);

/** Reads intrinsic dimensions from a PNG or JPEG header without external dependencies. */
function imageSize(buf) {
  if (buf.length > 24 && buf[0] === 0x89 && buf.toString('ascii', 1, 4) === 'PNG') {
    return { format: 'png', width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i < buf.length - 9) {
      if (buf[i] !== 0xff) { i++; continue; }
      const marker = buf[i + 1];
      const len = buf.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { format: 'jpeg', height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
      }
      i += 2 + len;
    }
  }
  return null;
}

function countPieces(fen) {
  const placement = fen.split(' ')[0];
  const counts = { white: 0, black: 0, total: 0, kings: { white: 0, black: 0 } };
  for (const ch of placement) {
    if (ch === '/' || /\d/.test(ch)) continue;
    counts.total += 1;
    const white = ch === ch.toUpperCase();
    counts[white ? 'white' : 'black'] += 1;
    if (ch.toLowerCase() === 'k') counts.kings[white ? 'white' : 'black'] += 1;
  }
  return counts;
}

// ---------------------------------------------------------------- manifest
const manifestPath = join(DIR, 'manifest.json');
let manifest = null;
if (!existsSync(manifestPath)) {
  errors.push('[dataset] manifest.json is missing');
} else {
  try {
    manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  } catch (e) {
    errors.push(`[dataset] manifest.json is not valid JSON: ${e.message}`);
  }
}

const plannedRows = new Map();
for (const entry of manifest?.samples ?? []) {
  if (typeof entry.plannedRow !== 'number') fail('dataset', 'manifest entry without plannedRow');
  else if (plannedRows.has(entry.plannedRow)) fail('dataset', `duplicate plannedRow ${entry.plannedRow}`);
  else plannedRows.set(entry.plannedRow, entry);
  if (entry.fixture === 'provided' && !entry.path) fail('dataset', `row ${entry.plannedRow} provided but has no path`);
  if (entry.fixture === 'provided' && entry.path && !existsSync(join(DIR, entry.path))) {
    fail('dataset', `manifest row ${entry.plannedRow} points at missing folder '${entry.path}'`);
  }
}

// ---------------------------------------------------------------- samples
const sampleDirs = existsSync(DIR)
  ? readdirSync(DIR).filter((d) => /^sample-\d+$/.test(d) && statSync(join(DIR, d)).isDirectory()).sort()
  : [];

if (sampleDirs.length === 0) errors.push('[dataset] no sample-* directories found');

for (const dir of sampleDirs) {
  const metaPath = join(DIR, dir, 'metadata.json');
  if (!existsSync(metaPath)) { fail(dir, 'metadata.json missing'); continue; }

  let meta;
  try {
    meta = JSON.parse(readFileSync(metaPath, 'utf8'));
  } catch (e) {
    fail(dir, `metadata.json is not valid JSON: ${e.message}`);
    continue;
  }

  for (const field of REQUIRED_FIELDS) {
    if (!(field in meta)) fail(dir, `missing required field '${field}'`);
  }
  if (meta.sampleId !== dir) fail(dir, `sampleId '${meta.sampleId}' does not match folder name`);
  if (!STATUSES.has(meta.status)) fail(dir, `invalid status '${meta.status}'`);
  if (!ORIENTATIONS.has(meta.orientation)) fail(dir, `invalid orientation '${meta.orientation}'`);

  if (!manifest?.samples?.some((s) => s.sampleId === dir)) {
    warn(dir, 'present on disk but not listed in manifest.json');
  }

  // image
  const imgPath = meta.image?.file ? join(DIR, dir, meta.image.file) : null;
  if (!imgPath || !existsSync(imgPath)) {
    fail(dir, `image '${meta.image?.file}' missing`);
  } else {
    const buf = readFileSync(imgPath);
    const size = imageSize(buf);
    if (!size) {
      fail(dir, 'could not read image header (expected PNG or JPEG)');
    } else {
      if (size.width !== meta.image.width || size.height !== meta.image.height) {
        fail(dir, `image is ${size.width}x${size.height} but metadata says ` +
          `${meta.image.width}x${meta.image.height}`);
      }
      if (size.format !== meta.image.format) {
        fail(dir, `image format ${size.format} != declared ${meta.image.format}`);
      }
      if (buf.length > 4 * 1024 * 1024) {
        warn(dir, `image is ${(buf.length / 1048576).toFixed(1)} MB — consider JPEG (quality 90) for fixtures`);
      }
    }
  }

  const scoreable = new Set(meta.capabilities ?? []);
  for (const c of meta.capabilitiesExcluded ?? []) {
    if (scoreable.has(c)) fail(dir, `capability '${c}' is both included and excluded`);
  }

  // ground truth
  if (meta.status === 'unverified') {
    if (meta.fen !== null) fail(dir, 'unverified sample must not declare a fen (it would become fake ground truth)');
    if (meta.sideToMove !== null) fail(dir, 'unverified sample must not declare sideToMove');
    if (!meta.verification?.method) fail(dir, 'unverified sample must explain why in verification.method');
    if (scoreable.has('piece-recognition')) {
      fail(dir, "unverified sample must not claim 'piece-recognition' capability");
    }
    rows.push({ id: dir, status: 'UNVERIFIED', fen: '—', pieces: '—', ok: true });
    continue;
  }

  if (typeof meta.fen !== 'string' || !meta.fen.trim()) {
    fail(dir, 'verified sample requires a fen string');
    rows.push({ id: dir, status: 'FAIL', fen: '—', pieces: '—', ok: false });
    continue;
  }

  let chess;
  try {
    chess = new Chess(meta.fen);
  } catch (e) {
    fail(dir, `FEN rejected by chess.js: ${e.message}`);
    rows.push({ id: dir, status: 'FAIL', fen: meta.fen, pieces: '—', ok: false });
    continue;
  }

  const counts = countPieces(meta.fen);
  if (counts.kings.white !== 1) fail(dir, `expected exactly one white king, found ${counts.kings.white}`);
  if (counts.kings.black !== 1) fail(dir, `expected exactly one black king, found ${counts.kings.black}`);
  if (counts.total > 32) fail(dir, `${counts.total} pieces on the board — impossible`);
  if (typeof meta.expectedPieceCount === 'number' && counts.total !== meta.expectedPieceCount) {
    fail(dir, `fen has ${counts.total} pieces but expectedPieceCount is ${meta.expectedPieceCount}`);
  }
  if (meta.pieceCounts) {
    if (meta.pieceCounts.white !== counts.white) {
      fail(dir, `white count ${meta.pieceCounts.white} != ${counts.white} from fen`);
    }
    if (meta.pieceCounts.black !== counts.black) {
      fail(dir, `black count ${meta.pieceCounts.black} != ${counts.black} from fen`);
    }
  }

  const turn = chess.turn() === 'w' ? 'white' : 'black';
  if (meta.sideToMove && meta.sideToMove !== turn) {
    fail(dir, `sideToMove '${meta.sideToMove}' != fen turn '${turn}'`);
  }
  if (meta.fenFields?.sideToMove === 'verified' && !meta.sideToMove) {
    fail(dir, 'sideToMove marked verified but no value recorded');
  }
  if (meta.fenFields?.placement === 'verified' && typeof meta.fen !== 'string') {
    fail(dir, 'placement marked verified but no fen recorded');
  }
  if (!meta.boardRegion) warn(dir, 'no boardRegion — board-detection metric will be skipped');

  rows.push({ id: dir, status: 'VERIFIED', fen: meta.fen, pieces: String(counts.total), ok: true, turn });
}

// ---------------------------------------------------------------- report
const pad = (s, n) => String(s).padEnd(n);
console.log(`\nCHESS NOW — screenshot dataset validation\n${'='.repeat(72)}`);
console.log(`${pad('SAMPLE', 12)}${pad('STATUS', 12)}${pad('PIECES', 8)}FEN`);
console.log('-'.repeat(72));
for (const r of rows) {
  console.log(`${pad(r.id, 12)}${pad(r.status, 12)}${pad(r.pieces, 8)}${r.fen === '—' ? '—' : r.fen}`);
}
const verified = rows.filter((r) => r.status === 'VERIFIED').length;
const unverified = rows.filter((r) => r.status === 'UNVERIFIED').length;
const pending = [...plannedRows.values()].filter((e) => e.fixture === 'pending').length;
console.log('-'.repeat(72));
console.log(`samples on disk: ${rows.length} (verified ${verified}, unverified ${unverified})`);
console.log(`planned rows: ${plannedRows.size}, fixtures still missing: ${pending}`);
if (verified < 20) {
  console.log(`\nNOTE: ${verified} verified sample(s). Reports must show raw counts, not a single` +
    `\n      headline percentage, until at least 20 verified samples exist.`);
}

if (warnings.length) {
  console.log(`\nWarnings (${warnings.length}):`);
  for (const w of warnings) console.log(`  ~ ${w}`);
}
if (errors.length) {
  console.log(`\nErrors (${errors.length}):`);
  for (const e of errors) console.log(`  ✗ ${e}`);
  console.log('\nDataset INVALID\n');
  process.exit(1);
}
console.log('\nDataset valid ✓\n');
