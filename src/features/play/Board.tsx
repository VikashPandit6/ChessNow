import { type BoardPiece, type Color, type Square } from '../../core/chess/game';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

const GLYPHS: Record<string, string> = {
  k: '\u265A', // ♚
  q: '\u265B', // ♛
  r: '\u265C', // ♜
  b: '\u265D', // ♝
  n: '\u265E', // ♞
  p: '\u265F', // ♟
};

const PIECE_NAMES: Record<string, string> = {
  k: 'king',
  q: 'queen',
  r: 'rook',
  b: 'bishop',
  n: 'knight',
  p: 'pawn',
};

export interface BoardProps {
  /** Rank 8 first, file a first — always FEN order regardless of orientation. */
  matrix: (BoardPiece | null)[][];
  orientation: Color;
  selected: Square | null;
  /** Legal destinations and whether the move captures. */
  targets: Map<Square, boolean>;
  lastMove: { from: Square; to: Square } | null;
  checkSquare: Square | null;
  hint: { from: Square; to: Square } | null;
  disabled?: boolean;
  onSquareClick: (square: Square) => void;
}

export function Board({
  matrix,
  orientation,
  selected,
  targets,
  lastMove,
  checkSquare,
  hint,
  disabled = false,
  onSquareClick,
}: BoardProps) {
  const rows = orientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  const cols = orientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];

  return (
    <div className="board" role="grid" aria-label={`Chess board, ${orientation === 'w' ? 'white' : 'black'} at the bottom`}>
      {rows.map((rankIndex, displayRow) =>
        cols.map((fileIndex, displayCol) => {
          const square = `${FILES[fileIndex]}${8 - rankIndex}` as Square;
          const piece = matrix[rankIndex][fileIndex];
          const isLight = (rankIndex + fileIndex) % 2 === 0;
          const isTarget = targets.has(square);
          const isCaptureTarget = targets.get(square) === true;
          const classes = ['sq'];
          classes.push(isLight ? 'sq--light' : 'sq--dark');
          if (selected === square) classes.push('sq--selected');
          if (lastMove && (lastMove.from === square || lastMove.to === square)) classes.push('sq--last');
          if (checkSquare === square) classes.push('sq--check');
          if (hint && (hint.from === square || hint.to === square)) classes.push('sq--hint');
          if (isTarget) classes.push(isCaptureTarget ? 'sq--capture' : 'sq--target');

          const label = piece
            ? `${square}, ${piece.color === 'w' ? 'white' : 'black'} ${PIECE_NAMES[piece.type]}`
            : `${square}, empty`;

          return (
            <button
              key={square}
              type="button"
              role="gridcell"
              className={classes.join(' ')}
              aria-label={label}
              aria-pressed={selected === square}
              disabled={disabled}
              onClick={() => onSquareClick(square)}
              data-square={square}
            >
              {piece && (
                <span
                  className={`piece piece--${piece.color}`}
                  aria-hidden="true"
                  data-piece={`${piece.color}${piece.type}`}
                >
                  {GLYPHS[piece.type]}
                </span>
              )}
              {displayCol === 0 && <span className="coord coord--rank" aria-hidden="true">{8 - rankIndex}</span>}
              {displayRow === 7 && <span className="coord coord--file" aria-hidden="true">{FILES[fileIndex]}</span>}
            </button>
          );
        }),
      )}
    </div>
  );
}
