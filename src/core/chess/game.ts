import { Chess } from 'chess.js';

/**
 * Rules facade.
 *
 * chess.js is the single source of legality truth (ADR-0001). Nothing outside this module may
 * decide whether a move is legal, and no React component imports chess.js directly.
 */

export type Color = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type Square = string;

export interface BoardPiece {
  square: Square;
  color: Color;
  type: PieceType;
}

export interface MoveInput {
  from: Square;
  to: Square;
  promotion?: PieceType;
}

export interface HistoryEntry {
  san: string;
  from: Square;
  to: Square;
  color: Color;
  fen: string;
  captured?: PieceType;
  promotion?: PieceType;
}

export type Termination =
  | 'checkmate'
  | 'stalemate'
  | 'fifty-move'
  | 'threefold'
  | 'insufficient-material'
  | 'draw';

export interface GameStatus {
  over: boolean;
  result: 'white' | 'black' | 'draw' | null;
  termination: Termination | null;
  inCheck: boolean;
}

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export class ChessGame {
  private engine: Chess;

  constructor(fen: string = START_FEN) {
    this.engine = new Chess(fen);
  }

  /** Current FEN. */
  fen(): string {
    return this.engine.fen();
  }

  /** Side to move. */
  turn(): Color {
    return this.engine.turn();
  }

  inCheck(): boolean {
    return this.engine.isCheck();
  }

  /**
   * Board matrix, rank 8 first (index 0) and file a first (index 0), matching FEN order.
   * The UI applies orientation; this never changes shape.
   */
  boardMatrix(): (BoardPiece | null)[][] {
    return this.engine.board().map((rank) =>
      rank.map((cell) => (cell ? { square: cell.square, color: cell.color, type: cell.type } : null)),
    );
  }

  /** All legal moves in the current position. */
  legalMoves(): MoveInput[] {
    return this.engine.moves({ verbose: true }).map((m) => ({
      from: m.from,
      to: m.to,
      ...(m.promotion ? { promotion: m.promotion as PieceType } : {}),
    }));
  }

  /** Legal moves originating on a square, including promotion variants. */
  movesFrom(square: Square): MoveInput[] {
    try {
      return this.engine
        .moves({ square: square as never, verbose: true })
        .map((m) => ({
          from: m.from,
          to: m.to,
          ...(m.promotion ? { promotion: m.promotion as PieceType } : {}),
        }));
    } catch {
      return [];
    }
  }

  /**
   * Plays a move. Returns the resulting history entry, or null when the move is illegal.
   * Never throws for user input: an illegal attempt is a state, not an exception.
   */
  move(input: MoveInput): HistoryEntry | null {
    try {
      const result = this.engine.move({
        from: input.from,
        to: input.to,
        ...(input.promotion ? { promotion: input.promotion } : {}),
      });
      return {
        san: result.san,
        from: result.from,
        to: result.to,
        color: result.color,
        fen: this.engine.fen(),
        ...(result.captured ? { captured: result.captured as PieceType } : {}),
        ...(result.promotion ? { promotion: result.promotion as PieceType } : {}),
      };
    } catch {
      return null;
    }
  }

  /** True when the from/to pair is legal in the current position (promotion-agnostic). */
  isLegal(input: MoveInput): boolean {
    return this.legalMoves().some(
      (m) => m.from === input.from && m.to === input.to
        && (input.promotion ? m.promotion === input.promotion : !m.promotion),
    );
  }

  undo(): HistoryEntry | null {
    const undone = this.engine.undo();
    if (!undone) return null;
    return {
      san: undone.san,
      from: undone.from,
      to: undone.to,
      color: undone.color,
      fen: this.engine.fen(),
      ...(undone.captured ? { captured: undone.captured as PieceType } : {}),
      ...(undone.promotion ? { promotion: undone.promotion as PieceType } : {}),
    };
  }

  history(): HistoryEntry[] {
    return this.engine.history({ verbose: true }).map((h) => ({
      san: h.san,
      from: h.from,
      to: h.to,
      color: h.color,
      fen: h.after,
      ...(h.captured ? { captured: h.captured as PieceType } : {}),
      ...(h.promotion ? { promotion: h.promotion as PieceType } : {}),
    }));
  }

  /** Result and termination reason, checked in the order a player would care about. */
  status(): GameStatus {
    if (this.engine.isCheckmate()) {
      return {
        over: true,
        result: this.engine.turn() === 'w' ? 'black' : 'white',
        termination: 'checkmate',
        inCheck: true,
      };
    }
    if (this.engine.isStalemate()) {
      return { over: true, result: 'draw', termination: 'stalemate', inCheck: false };
    }
    if (this.engine.isInsufficientMaterial()) {
      return { over: true, result: 'draw', termination: 'insufficient-material', inCheck: false };
    }
    if (this.engine.isThreefoldRepetition()) {
      return { over: true, result: 'draw', termination: 'threefold', inCheck: false };
    }
    if (this.engine.isDrawByFiftyMoves()) {
      return { over: true, result: 'draw', termination: 'fifty-move', inCheck: false };
    }
    if (this.engine.isDraw()) {
      return { over: true, result: 'draw', termination: 'draw', inCheck: false };
    }
    return { over: false, result: null, termination: null, inCheck: this.engine.isCheck() };
  }

  pgn(): string {
    return this.engine.pgn();
  }

  /** Loads a PGN game. Returns false (leaving the position untouched) if it cannot be replayed. */
  loadPgn(pgn: string): boolean {
    const probe = new Chess();
    try {
      probe.loadPgn(pgn);
      this.engine = probe;
      return true;
    } catch {
      return false;
    }
  }

  /** Loads a FEN. Returns false (leaving the position untouched) if it is invalid. */
  loadFen(fen: string): boolean {
    try {
      const next = new Chess(fen);
      this.engine = next;
      return true;
    } catch {
      return false;
    }
  }

  reset(): void {
    this.engine = new Chess();
  }

  clone(): ChessGame {
    return new ChessGame(this.fen());
  }
}

export { START_FEN };
