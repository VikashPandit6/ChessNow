import { describe, expect, it } from 'vitest';
import { formatScore, parseBestMove, parseInfoLine, toUci, uciToMove, whiteRelativeCp } from './protocol';

describe('parseInfoLine', () => {
  it('parses a normal info line', () => {
    const line = parseInfoLine(
      'info depth 12 seldepth 18 multipv 2 score cp -35 nodes 900000 nps 640000 pv d2d4 g8f6 c2c4',
    );
    expect(line).toEqual({
      depth: 12,
      seldepth: 18,
      multipv: 2,
      scoreCp: -35,
      nodes: 900000,
      nps: 640000,
      pv: ['d2d4', 'g8f6', 'c2c4'],
    });
  });

  it('parses mate scores', () => {
    const line = parseInfoLine('info depth 20 score mate 3 multipv 1 pv h5f7 e8f7 f1c4');
    expect(line?.scoreMate).toBe(3);
    expect(line?.scoreCp).toBeUndefined();
  });

  it('records bound flags', () => {
    const line = parseInfoLine('info depth 8 score cp 120 lowerbound multipv 1 pv e2e4');
    expect(line?.bound).toBe(true);
  });

  it('defaults multipv to 1', () => {
    expect(parseInfoLine('info depth 3 score cp 10 pv e2e4')?.multipv).toBe(1);
  });

  it('ignores lines without a pv', () => {
    expect(parseInfoLine('info depth 4 currmove e2e4 currmovenumber 1')).toBeNull();
    expect(parseInfoLine('info depth 4 pv')).toBeNull();
    expect(parseInfoLine('info string NNUE evaluation using net.nnue')).toBeNull();
  });

  it('ignores non-info lines', () => {
    expect(parseInfoLine('bestmove e2e4')).toBeNull();
    expect(parseInfoLine('readyok')).toBeNull();
  });
});

describe('parseBestMove', () => {
  it('parses a bestmove with ponder', () => {
    expect(parseBestMove('bestmove e2e4 ponder e7e5')).toEqual({ bestmove: 'e2e4', ponder: 'e7e5' });
  });

  it('parses a bestmove without ponder', () => {
    expect(parseBestMove('bestmove g1f3')).toEqual({ bestmove: 'g1f3' });
  });

  it('handles a no-move result', () => {
    expect(parseBestMove('bestmove (none)')).toEqual({ bestmove: null });
  });

  it('ignores other lines', () => {
    expect(parseBestMove('info depth 1')).toBeNull();
  });
});

describe('uci move conversion', () => {
  it('converts UCI to from/to', () => {
    expect(uciToMove('e2e4')).toEqual({ from: 'e2', to: 'e4' });
  });

  it('converts promotions', () => {
    expect(uciToMove('e7e8q')).toEqual({ from: 'e7', to: 'e8', promotion: 'q' });
  });

  it('rejects malformed moves', () => {
    expect(uciToMove('e9e4')).toBeNull();
    expect(uciToMove('e2e4x')).toBeNull();
    expect(uciToMove('')).toBeNull();
  });

  it('round-trips', () => {
    const move = { from: 'a7', to: 'a8', promotion: 'n' };
    expect(uciToMove(toUci(move))).toEqual(move);
  });
});

describe('score handling', () => {
  it('converts to white-relative centipawns', () => {
    expect(whiteRelativeCp({ scoreCp: 50, multipv: 1, depth: 1, pv: [] }, 'w')).toBe(50);
    expect(whiteRelativeCp({ scoreCp: 50, multipv: 1, depth: 1, pv: [] }, 'b')).toBe(-50);
  });

  it('formats centipawn scores with sign', () => {
    expect(formatScore({ scoreCp: 124 }, 'w')).toBe('+1.24');
    expect(formatScore({ scoreCp: -35 }, 'w')).toBe('-0.35');
    expect(formatScore({ scoreCp: -35 }, 'b')).toBe('+0.35');
  });

  it('formats mate scores in moves, not plies', () => {
    expect(formatScore({ scoreMate: 3 }, 'w')).toBe('M2');
    expect(formatScore({ scoreMate: 1 }, 'w')).toBe('M1');
    expect(formatScore({ scoreMate: -2 }, 'b')).toBe('M1');
  });
});
