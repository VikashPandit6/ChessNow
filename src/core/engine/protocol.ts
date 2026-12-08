/**
 * UCI protocol parsing. Pure functions, no worker, no DOM — unit tested directly.
 */

export interface EngineLine {
  multipv: number;
  depth: number;
  seldepth?: number;
  /** Score in centipawns from the side to move; null when the engine reports a mate score. */
  scoreCp?: number;
  /** Mate in N plies (positive = side to move mates). */
  scoreMate?: number;
  pv: string[];
  nodes?: number;
  nps?: number;
  /** true when the score is a bound ("lowerbound"/"upperbound") rather than exact. */
  bound?: boolean;
}

export interface BestMove {
  bestmove: string | null;
  ponder?: string;
}

export interface UciMove {
  from: string;
  to: string;
  promotion?: string;
}

function tokenValue(tokens: string[], key: string): string | undefined {
  const i = tokens.indexOf(key);
  return i !== -1 && i + 1 < tokens.length ? tokens[i + 1] : undefined;
}

function num(raw: string | undefined): number | undefined {
  if (raw === undefined) return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

/** Parses one `info ...` line. Returns null for lines that carry no principal variation. */
export function parseInfoLine(line: string): EngineLine | null {
  if (!line.startsWith('info ')) return null;
  const tokens = line.split(/\s+/);
  const pvIndex = tokens.indexOf('pv');
  if (pvIndex === -1 || pvIndex === tokens.length - 1) return null;

  const depth = num(tokenValue(tokens, 'depth'));
  if (depth === undefined) return null;

  const scoreIndex = tokens.indexOf('score');
  let scoreCp: number | undefined;
  let scoreMate: number | undefined;
  let bound = false;

  if (scoreIndex !== -1) {
    const kind = tokens[scoreIndex + 1];
    const value = num(tokens[scoreIndex + 2]);
    const flag = tokens[scoreIndex + 3];
    if (flag === 'lowerbound' || flag === 'upperbound') bound = true;
    if (kind === 'cp') scoreCp = value;
    if (kind === 'mate') scoreMate = value;
  }

  return {
    multipv: num(tokenValue(tokens, 'multipv')) ?? 1,
    depth,
    ...(num(tokenValue(tokens, 'seldepth')) !== undefined
      ? { seldepth: num(tokenValue(tokens, 'seldepth'))! }
      : {}),
    ...(scoreCp !== undefined ? { scoreCp } : {}),
    ...(scoreMate !== undefined ? { scoreMate } : {}),
    ...(bound ? { bound } : {}),
    pv: tokens.slice(pvIndex + 1),
    ...(num(tokenValue(tokens, 'nodes')) !== undefined ? { nodes: num(tokenValue(tokens, 'nodes')) } : {}),
    ...(num(tokenValue(tokens, 'nps')) !== undefined ? { nps: num(tokenValue(tokens, 'nps')) } : {}),
  };
}

/** Parses `bestmove e2e4 ponder e7e5` and `bestmove (none)`. */
export function parseBestMove(line: string): BestMove | null {
  if (!line.startsWith('bestmove')) return null;
  const tokens = line.split(/\s+/);
  const raw = tokens[1];
  if (!raw || raw === '(none)' || raw === 'none') return { bestmove: null };
  const ponder = tokenValue(tokens, 'ponder');
  return { bestmove: raw, ...(ponder ? { ponder } : {}) };
}

/** `e7e8q` → { from: 'e7', to: 'e8', promotion: 'q' } */
export function uciToMove(uci: string): UciMove | null {
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) return null;
  const move: UciMove = { from: uci.slice(0, 2), to: uci.slice(2, 4) };
  if (uci.length === 5) move.promotion = uci[4];
  return move;
}

/** { from, to, promotion? } → `e7e8q` */
export function toUci(move: { from: string; to: string; promotion?: string }): string {
  return `${move.from}${move.to}${move.promotion ?? ''}`;
}

/**
 * Converts an engine score to "white-relative" centipawns, which is what the UI displays.
 * Mate scores are preserved separately so the UI can render `M5` instead of a fake 9999.
 */
export function whiteRelativeCp(line: EngineLine, turn: 'w' | 'b'): number | undefined {
  if (line.scoreCp === undefined) return undefined;
  return turn === 'w' ? line.scoreCp : -line.scoreCp;
}

/** Formats a score for display: `+1.24`, `-0.35`, `M5`, `-M3`. */
export function formatScore(line: Pick<EngineLine, 'scoreCp' | 'scoreMate'>, turn: 'w' | 'b'): string {
  if (line.scoreMate !== undefined) {
    const plies = turn === 'w' ? line.scoreMate : -line.scoreMate;
    const moves = Math.ceil(Math.abs(plies) / 2) * Math.sign(plies);
    return `M${Math.abs(moves)}${moves < 0 ? ' for opponent' : ''}`;
  }
  if (line.scoreCp === undefined) return '—';
  const cp = turn === 'w' ? line.scoreCp : -line.scoreCp;
  return `${cp > 0 ? '+' : ''}${(cp / 100).toFixed(2)}`;
}
