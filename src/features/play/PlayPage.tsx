import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChessGame, type Color, type PieceType, type Square } from '../../core/chess/game';
import { EngineClient } from '../../core/engine/EngineClient';
import { formatScore, uciToMove } from '../../core/engine/protocol';
import { LEVELS, levelById } from '../../core/engine/levels';
import { Board } from './Board';

type EngineState = 'booting' | 'idle' | 'thinking' | 'unavailable';

interface ManualResult {
  result: 'white' | 'black' | 'draw';
  reason: string;
}

interface PromotionRequest {
  from: Square;
  to: Square;
}

type PromotionPiece = 'q' | 'r' | 'b' | 'n';

const PROMOTION_PIECES: PromotionPiece[] = ['q', 'r', 'b', 'n'];

const PROMOTION_GLYPHS: Record<PromotionPiece, string> = {
  q: '\u265B',
  r: '\u265C',
  b: '\u265D',
  n: '\u265E',
};

const TERMINATION_TEXT: Record<string, string> = {
  checkmate: 'checkmate',
  stalemate: 'stalemate',
  'insufficient-material': 'insufficient material',
  threefold: 'threefold repetition',
  'fifty-move': 'the fifty-move rule',
  draw: 'a draw',
};

function otherColor(color: Color): Color {
  return color === 'w' ? 'b' : 'w';
}

function colorName(color: Color): string {
  return color === 'w' ? 'White' : 'Black';
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // clipboard API can be blocked in embedded frames — fall back to a hidden textarea
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(area);
      return ok;
    } catch {
      return false;
    }
  }
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function PlayPage() {
  const gameRef = useRef<ChessGame>(new ChessGame());
  const engineRef = useRef<EngineClient | null>(null);

  const [version, setVersion] = useState(0);
  const [playerColor, setPlayerColor] = useState<Color>('w');
  const [levelId, setLevelId] = useState(3);
  const [orientation, setOrientation] = useState<Color>('w');
  const [selected, setSelected] = useState<Square | null>(null);
  const [promotion, setPromotion] = useState<PromotionRequest | null>(null);
  const [manualResult, setManualResult] = useState<ManualResult | null>(null);
  const [engineState, setEngineState] = useState<EngineState>('booting');
  const [engineError, setEngineError] = useState<string | null>(null);
  const [info, setInfo] = useState<{ depth: number; score: string; turn: Color } | null>(null);
  const [hint, setHint] = useState<{ from: Square; to: Square } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // refs mirror state so async engine callbacks never read stale values
  const playerColorRef = useRef(playerColor);
  const levelIdRef = useRef(levelId);
  const manualResultRef = useRef(manualResult);
  const engineReadyRef = useRef(false);
  const engineBusyRef = useRef(false);

  playerColorRef.current = playerColor;
  levelIdRef.current = levelId;
  manualResultRef.current = manualResult;

  const bump = useCallback(() => setVersion((v) => v + 1), []);
  const game = gameRef.current;

  const matrix = useMemo(() => game.boardMatrix(), [game, version]);
  const historyList = useMemo(() => game.history(), [game, version]);
  const lastMove = historyList.length
    ? { from: historyList[historyList.length - 1].from, to: historyList[historyList.length - 1].to }
    : null;

  const targets = useMemo(() => {
    const map = new Map<Square, boolean>();
    if (!selected) return map;
    for (const move of game.movesFrom(selected)) {
      const rank = 8 - Number(move.to[1]);
      const file = move.to.charCodeAt(0) - 97;
      const occupant = matrix[rank]?.[file] ?? null;
      map.set(move.to, Boolean(occupant) || move.to === game.fen().split(' ')[3]);
    }
    return map;
  }, [selected, game, matrix, version]);

  const checkSquare = useMemo(() => {
    if (!game.inCheck()) return null;
    for (const row of matrix) {
      for (const cell of row) {
        if (cell && cell.type === 'k' && cell.color === game.turn()) return cell.square;
      }
    }
    return null;
  }, [game, matrix, version]);

  /** Runs one engine move when it is the engine's turn. Safe to call redundantly. */
  const runEngineTurn = useCallback(async () => {
    const current = gameRef.current;
    const client = engineRef.current;
    if (!client || !engineReadyRef.current) return;
    if (engineBusyRef.current || manualResultRef.current) return;
    if (current.status().over) return;
    if (current.turn() === playerColorRef.current) return;

    engineBusyRef.current = true;
    setEngineState('thinking');
    setHint(null);

    try {
      const level = levelById(levelIdRef.current);

      if (Math.random() < level.randomMoveChance) {
        await sleep(300);
        const moves = current.legalMoves();
        if (!moves.length) return;
        current.move(moves[Math.floor(Math.random() * moves.length)]);
      } else {
        const sideToMove = current.turn();
        const result = await client.search({
          fen: current.fen(),
          depth: level.depth,
          movetimeMs: level.movetimeMs,
          uciElo: level.uciElo,
          multipv: 1,
        });
        if (result.aborted || !result.bestmove) return;
        const move = uciToMove(result.bestmove);
        if (!move) return;
        current.move({
          from: move.from,
          to: move.to,
          ...(move.promotion ? { promotion: move.promotion as PieceType } : {}),
        });
        const line = result.lines[0];
        if (line) setInfo({ depth: line.depth, score: formatScore(line, sideToMove), turn: sideToMove });
      }
    } catch (error) {
      setEngineError(error instanceof Error ? error.message : String(error));
    } finally {
      engineBusyRef.current = false;
      setEngineState(engineReadyRef.current ? 'idle' : 'unavailable');
      setSelected(null);
      bump();
    }
  }, [bump]);

  // boot the engine once
  useEffect(() => {
    const client = new EngineClient();
    engineRef.current = client;
    let cancelled = false;

    client
      .init()
      .then(() => {
        if (cancelled) return;
        engineReadyRef.current = true;
        setEngineState('idle');
        void runEngineTurn();
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        engineReadyRef.current = false;
        setEngineState('unavailable');
        setEngineError(error instanceof Error ? error.message : String(error));
      });

    return () => {
      cancelled = true;
      engineReadyRef.current = false;
      client.quit();
    };
  }, [runEngineTurn]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2200);
    return () => clearTimeout(timer);
  }, [toast]);

  const commitMove = useCallback(
    (from: Square, to: Square, promotionPiece?: PromotionPiece) => {
      const entry = gameRef.current.move({
        from,
        to,
        ...(promotionPiece ? { promotion: promotionPiece } : {}),
      });
      if (!entry) {
        setToast('That move is not legal.');
        return;
      }
      setSelected(null);
      setPromotion(null);
      setHint(null);
      bump();
      void runEngineTurn();
    },
    [bump, runEngineTurn],
  );

  // 'booting' must NOT block the player: the engine takes a moment to load, and a slow or blocked
  // worker should never freeze the board. Only an in-flight engine search blocks input.
  const humanTurn =
    !manualResult &&
    !game.status().over &&
    game.turn() === playerColor &&
    engineState !== 'thinking';

  const handleSquareClick = (square: Square) => {
    if (!humanTurn) return;
    const current = gameRef.current;

    if (selected) {
      const destinations = current.movesFrom(selected).filter((m) => m.to === square);
      if (destinations.length) {
        if (destinations.some((m) => m.promotion)) {
          setPromotion({ from: selected, to: square });
        } else {
          commitMove(selected, square);
        }
        return;
      }
    }

    const rank = 8 - Number(square[1]);
    const file = square.charCodeAt(0) - 97;
    const cell = matrix[rank]?.[file] ?? null;
    const isOwnPiece = cell && cell.color === current.turn();
    setSelected(isOwnPiece && square !== selected ? square : null);
  };

  const startNewGame = (color: Color) => {
    engineRef.current?.stop();
    gameRef.current.reset();
    playerColorRef.current = color;
    setPlayerColor(color);
    setOrientation(color);
    setSelected(null);
    setPromotion(null);
    setHint(null);
    setInfo(null);
    setManualResult(null);
    manualResultRef.current = null;
    bump();
    // if the engine has the move, let it start
    if (color === 'b') void runEngineTurn();
  };

  const undo = () => {
    engineRef.current?.stop();
    const current = gameRef.current;
    if (!current.history().length) return;
    current.undo();
    while (current.turn() !== playerColorRef.current && current.history().length) {
      current.undo();
    }
    setManualResult(null);
    manualResultRef.current = null;
    setSelected(null);
    setHint(null);
    bump();
  };

  const resign = () => {
    if (gameRef.current.status().over || manualResult) return;
    engineRef.current?.stop();
    const result: ManualResult = {
      result: playerColor === 'w' ? 'black' : 'white',
      reason: 'resignation',
    };
    setManualResult(result);
    manualResultRef.current = result;
    setSelected(null);
    bump();
  };

  const requestHint = async () => {
    const client = engineRef.current;
    if (!client || !engineReadyRef.current || !humanTurn) return;
    setToast('Asking the engine…');
    try {
      const result = await client.search({
        fen: gameRef.current.fen(),
        depth: 14,
        movetimeMs: 1200,
        uciElo: null,
        multipv: 1,
      });
      if (result.aborted || !result.bestmove) {
        setToast('No hint available.');
        return;
      }
      const move = uciToMove(result.bestmove);
      if (!move) return;
      setHint({ from: move.from, to: move.to });
      setToast('Hint highlighted on the board.');
    } catch (error) {
      setToast(error instanceof Error ? error.message : 'Hint failed.');
    }
  };

  const copy = async (text: string, what: string) => {
    const ok = await copyText(text);
    setToast(ok ? `${what} copied to the clipboard.` : `${what} could not be copied by this browser.`);
  };

  const status = manualResult
    ? { over: true, text: `${manualResult.result === 'draw' ? 'Draw' : `${manualResult.result === 'white' ? 'White' : 'Black'} wins`}`, detail: `by ${manualResult.reason}` }
    : (() => {
        const s = gameRef.current.status();
        if (s.over) {
          const detail = TERMINATION_TEXT[s.termination ?? 'draw'] ?? 'game over';
          if (s.result === 'draw') return { over: true, text: 'Draw', detail: `by ${detail}` };
          return { over: true, text: `${s.result === 'white' ? 'White' : 'Black'} wins`, detail: `by ${detail}` };
        }
        const mover = colorName(gameRef.current.turn());
        if (s.inCheck) return { over: false, text: 'Check!', detail: `${mover} to move and must get out of check` };
        if (engineState === 'thinking') return { over: false, text: 'Stockfish is thinking…', detail: `${mover} to move` };
        return { over: false, text: `${mover} to move`, detail: mover === colorName(playerColor) ? 'Your move' : 'Engine to move' };
      })();

  const pawnPairs: Array<[string, string | null, number]> = [];
  historyList.forEach((entry, index) => {
    if (index % 2 === 0) pawnPairs.push([entry.san, null, index / 2 + 1]);
    else pawnPairs[pawnPairs.length - 1][1] = entry.san;
  });
  const lastPly = historyList.length - 1;

  const level = levelById(levelId);

  return (
    <div className="play">
      <section className="board-wrap" aria-label="Game board">
        <Board
          matrix={matrix}
          orientation={orientation}
          selected={selected}
          targets={targets}
          lastMove={lastMove}
          checkSquare={checkSquare}
          hint={hint}
          disabled={!humanTurn}
          onSquareClick={handleSquareClick}
        />
      </section>

      <aside className="panel">
        <div className="panel__card">
          <div
            className={`status${status.over ? ' status--over' : ''}${gameRef.current.inCheck() && !status.over ? ' status--check' : ''}`}
            role="status"
            aria-live="polite"
          >
            <span className="status__dot" aria-hidden="true" />
            <div>
              <div>{status.text}</div>
              <div className="status__detail">{status.detail}</div>
            </div>
          </div>
          {info && (
            <div className="engine-line" style={{ marginTop: 'var(--sp-3)' }}>
              <span>Stockfish d{info.depth}</span>
              <span>{info.score} (White)</span>
            </div>
          )}
        </div>

        {engineState === 'unavailable' && (
          <div className="notice notice--error">
            <strong>Engine unavailable.</strong> {engineError ?? 'The Stockfish worker failed to start.'}
            {' '}You can still move both sides manually: the board stays fully playable and every rule is
            enforced by the rules engine.
          </div>
        )}

        {engineState === 'booting' && <div className="notice">Starting Stockfish in a Web Worker…</div>}

        <div className="panel__card">
          <div className="row" style={{ marginBottom: 'var(--sp-3)' }}>
            <label className="field">
              <span className="field__label">Play as</span>
              <select
                value={playerColor}
                onChange={(event) => startNewGame(event.target.value as Color)}
                aria-label="Choose your colour"
              >
                <option value="w">White</option>
                <option value="b">Black</option>
              </select>
            </label>
            <label className="field">
              <span className="field__label">Level</span>
              <select
                value={levelId}
                onChange={(event) => setLevelId(Number(event.target.value))}
                aria-label="Engine level"
              >
                {LEVELS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.id}. {option.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="status__detail" style={{ marginBottom: 'var(--sp-3)' }}>
            {level.description}
            {level.uciElo !== null && ` · Stockfish limited to UCI_Elo ${level.uciElo}`}
            {level.uciElo === null && ' · no strength limit'}
          </p>

          <div className="row">
            <button type="button" className="btn btn--primary" onClick={() => startNewGame(playerColor)}>
              New game
            </button>
            <button type="button" className="btn" onClick={undo} disabled={!historyList.length}>
              Undo
            </button>
            <button type="button" className="btn" onClick={() => setOrientation(otherColor(orientation))}>
              Flip board
            </button>
            <button type="button" className="btn" onClick={requestHint} disabled={!humanTurn}>
              Hint
            </button>
            <button
              type="button"
              className="btn btn--danger"
              onClick={resign}
              disabled={Boolean(manualResult) || gameRef.current.status().over}
            >
              Resign
            </button>
          </div>
        </div>

        <div className="panel__card">
          <div className="card-head">
            <h2>Moves</h2>
            <div className="row">
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => copy(gameRef.current.pgn(), 'PGN')}
                disabled={!historyList.length}
              >
                Copy PGN
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => copy(gameRef.current.fen(), 'FEN')}
              >
                Copy FEN
              </button>
            </div>
          </div>

          {pawnPairs.length === 0 ? (
            <p className="moves--empty">No moves yet. White starts — click a piece to see its legal moves.</p>
          ) : (
            <div className="moves" aria-label="Move list">
              {pawnPairs.map(([white, black, number]) => (
                <div key={number} style={{ display: 'contents' }}>
                  <span className="moves__num">{number}.</span>
                  <span className={`moves__san${lastPly === (number - 1) * 2 ? ' moves__san--last' : ''}`}>{white}</span>
                  <span className={`moves__san${lastPly === (number - 1) * 2 + 1 ? ' moves__san--last' : ''}`}>
                    {black ?? ''}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <p className="status__detail">
          Levels are engine settings, not measured ratings. Calibration games are tracked in
          <code> docs/ENGINE-CALIBRATION.md</code> once they have been played.
        </p>
      </aside>

      {promotion && (
        <div className="scrim" role="dialog" aria-modal="true" aria-label="Choose promotion piece">
          <div className="dialog">
            <h2>Promote to</h2>
            <p>Your pawn reached the last rank.</p>
            <div className="promo-options">
              {PROMOTION_PIECES.map((piece) => (
                <button
                  key={piece}
                  type="button"
                  className="promo"
                  onClick={() => commitMove(promotion.from, promotion.to, piece)}
                  aria-label={`Promote to ${piece}`}
                >
                  {PROMOTION_GLYPHS[piece]}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              style={{ marginTop: 'var(--sp-3)' }}
              onClick={() => setPromotion(null)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}
