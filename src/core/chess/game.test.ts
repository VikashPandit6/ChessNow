import { describe, expect, it } from 'vitest';
import { ChessGame, START_FEN } from './game';

const game = () => new ChessGame();

describe('ChessGame — legal move generation', () => {
  it('has 20 legal opening moves', () => {
    expect(game().legalMoves()).toHaveLength(20);
  });

  it('generates 8^2 * ... after 1.e4 e5 2.Nf3 (known count of 29)', () => {
    const g = game();
    g.move({ from: 'e2', to: 'e4' });
    g.move({ from: 'e7', to: 'e5' });
    g.move({ from: 'g1', to: 'f3' });
    expect(g.legalMoves()).toHaveLength(29);
  });

  it('lists the promotion variants for a pawn on the seventh rank', () => {
    const g = new ChessGame('8/P6k/8/8/8/8/8/K7 w - - 0 1');
    const from = g.movesFrom('a7');
    expect(from.map((m) => m.promotion).sort()).toEqual(['b', 'n', 'q', 'r']);
  });

  it('rejects an illegal move without throwing', () => {
    const g = game();
    expect(g.move({ from: 'e2', to: 'e5' })).toBeNull();
    expect(g.fen()).toBe(START_FEN);
  });

  it('rejects moving the opponent side', () => {
    const g = game();
    expect(g.move({ from: 'e7', to: 'e5' })).toBeNull();
  });

  it('isLegal is promotion-aware', () => {
    const g = new ChessGame('8/P6k/8/8/8/8/8/K7 w - - 0 1');
    expect(g.isLegal({ from: 'a7', to: 'a8', promotion: 'q' })).toBe(true);
    expect(g.isLegal({ from: 'a7', to: 'a8' })).toBe(false);
  });
});

describe('ChessGame — special rules', () => {
  it('supports castling king-side and records it in SAN', () => {
    const g = new ChessGame('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    const entry = g.move({ from: 'e1', to: 'g1' });
    expect(entry?.san).toBe('O-O');
    // rook must have moved with the king
    expect(g.boardMatrix()[7][5]).toMatchObject({ type: 'r', color: 'w' });
  });

  it('supports queen-side castling', () => {
    const g = new ChessGame('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    expect(g.move({ from: 'e1', to: 'c1' })?.san).toBe('O-O-O');
  });

  it('forbids castling through an attacked square', () => {
    const g = new ChessGame('4kr2/8/8/8/8/8/8/R3K2R w KQ - 0 1');
    expect(g.isLegal({ from: 'e1', to: 'g1' })).toBe(false);
  });

  it('supports en passant and removes the captured pawn', () => {
    const g = game();
    g.move({ from: 'e2', to: 'e4' });
    g.move({ from: 'a7', to: 'a6' });
    g.move({ from: 'e4', to: 'e5' });
    g.move({ from: 'd7', to: 'd5' });
    const entry = g.move({ from: 'e5', to: 'd6' });
    expect(entry?.san).toBe('exd6');
    expect(entry?.captured).toBe('p');
    // d5 (source of the en-passant pawn) must now be empty
    expect(g.boardMatrix()[3][3]).toBeNull();
  });

  it('promotes to the requested piece', () => {
    const g = new ChessGame('8/P6k/8/8/8/8/8/K7 w - - 0 1');
    const entry = g.move({ from: 'a7', to: 'a8', promotion: 'n' });
    expect(entry?.promotion).toBe('n');
    expect(g.boardMatrix()[0][0]).toMatchObject({ type: 'n', color: 'w' });
  });
});

describe('ChessGame — status', () => {
  it("detects fool's mate as checkmate for black", () => {
    const g = game();
    g.move({ from: 'f2', to: 'f3' });
    g.move({ from: 'e7', to: 'e5' });
    g.move({ from: 'g2', to: 'g4' });
    g.move({ from: 'd8', to: 'h4' });
    expect(g.status()).toEqual({ over: true, result: 'black', termination: 'checkmate', inCheck: true });
  });

  it('detects stalemate', () => {
    const g = new ChessGame('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
    expect(g.status()).toMatchObject({ over: true, result: 'draw', termination: 'stalemate' });
  });

  it('detects insufficient material', () => {
    const g = new ChessGame('8/8/4k3/8/8/4K3/8/8 w - - 0 1');
    expect(g.status()).toMatchObject({ over: true, result: 'draw', termination: 'insufficient-material' });
  });

  it('detects threefold repetition', () => {
    const g = game();
    for (let i = 0; i < 2; i += 1) {
      g.move({ from: 'g1', to: 'f3' });
      g.move({ from: 'g8', to: 'f6' });
      g.move({ from: 'f3', to: 'g1' });
      g.move({ from: 'f6', to: 'g8' });
    }
    expect(g.status()).toMatchObject({ over: true, termination: 'threefold' });
  });

  it('detects the fifty-move rule', () => {
    const g = new ChessGame('8/8/4k3/8/8/4K3/8/R7 w - - 99 80');
    g.move({ from: 'a1', to: 'a2' });
    expect(g.status()).toMatchObject({ over: true, termination: 'fifty-move' });
  });

  it('reports check without ending the game', () => {
    // Black king on e8 is checked by the rook on e2 but has escape squares, so it is not mate.
    const g = new ChessGame('4k3/8/8/8/8/8/4R3/4K3 b - - 0 1');
    expect(g.status()).toMatchObject({ over: false, result: null, inCheck: true });
  });

  it('distinguishes check from checkmate in the same FEN', () => {
    // same idea, but the king has nowhere to go
    const g = new ChessGame('R6k/8/6K1/8/8/8/8/8 b - - 0 1');
    const status = g.status();
    expect(status.over).toBe(true);
    expect(status.termination).toBe('checkmate');
    expect(g.inCheck()).toBe(true);
  });
});

describe('ChessGame — FEN and PGN', () => {
  it('round-trips the start position', () => {
    const g = game();
    expect(g.fen()).toBe(START_FEN);
  });

  it('loads and rejects FENs', () => {
    const g = game();
    expect(g.loadFen('not a fen')).toBe(false);
    expect(g.fen()).toBe(START_FEN);

    const ok = g.loadFen('4k3/8/8/8/8/8/8/4K2R w K - 0 1');
    expect(ok).toBe(true);
    expect(g.turn()).toBe('w');
  });

  it('exports PGN and replays it', () => {
    const g = game();
    g.move({ from: 'e2', to: 'e4' });
    g.move({ from: 'c7', to: 'c5' });
    g.move({ from: 'g1', to: 'f3' });
    const pgn = g.pgn();
    expect(pgn).toContain('1. e4 c5 2. Nf3');

    const replay = game();
    expect(replay.loadPgn(pgn)).toBe(true);
    expect(replay.history().map((h) => h.san)).toEqual(['e4', 'c5', 'Nf3']);
    expect(replay.fen()).toBe(g.fen());
  });

  it('rejects a PGN it cannot replay and keeps the position', () => {
    const g = game();
    expect(g.loadPgn('1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7 illegal-here')).toBe(false);
    expect(g.fen()).toBe(START_FEN);
  });

  it('undo restores the previous position', () => {
    const g = game();
    const before = g.fen();
    g.move({ from: 'e2', to: 'e4' });
    expect(g.undo()?.san).toBe('e4');
    expect(g.fen()).toBe(before);
    expect(g.undo()).toBeNull();
  });

  it('clone is independent', () => {
    const g = game();
    const copy = g.clone();
    copy.move({ from: 'd2', to: 'd4' });
    expect(g.fen()).toBe(START_FEN);
    expect(copy.fen()).not.toBe(START_FEN);
  });
});
