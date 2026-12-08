import { type BestMove, type EngineLine, parseBestMove, parseInfoLine } from './protocol';

/**
 * UCI engine client.
 *
 * Runs Stockfish in a Web Worker and speaks UCI over postMessage. The worker is injected so the
 * protocol logic can be tested with a fake engine, and so a server-side engine (Track B) can be
 * substituted later without touching the UI (ADR-0002).
 */

export interface WorkerLike {
  postMessage(message: string): void;
  addEventListener(type: 'message', listener: (event: MessageEvent) => void): void;
  removeEventListener(type: 'message', listener: (event: MessageEvent) => void): void;
  terminate(): void;
}

export interface SearchRequest {
  fen: string;
  multipv?: number;
  depth?: number;
  movetimeMs?: number;
  /** Stockfish UCI_Elo, or null for unrestricted strength. */
  uciElo?: number | null;
}

export interface SearchResult {
  bestmove: string | null;
  ponder?: string;
  /** Best line per MultipV index, ordered by rank. */
  lines: EngineLine[];
  aborted: boolean;
}

export interface EngineClientOptions {
  workerFactory?: () => WorkerLike;
  /** Milliseconds to wait for `uciok` / `readyok`. */
  handshakeTimeoutMs?: number;
}

interface PendingSearch {
  resolve: (result: SearchResult) => void;
  lines: Map<number, EngineLine>;
  multipv: number;
  timer: ReturnType<typeof setTimeout> | undefined;
  onUpdate: ((lines: EngineLine[]) => void) | undefined;
}

export class EngineError extends Error {}

const defaultWorkerFactory = (): WorkerLike =>
  new Worker(`${import.meta.env.BASE_URL}engine/chessnow-worker.js`) as unknown as WorkerLike;

export class EngineClient {
  private readonly factory: () => WorkerLike;
  private readonly handshakeTimeoutMs: number;
  private worker: WorkerLike | null = null;
  private pending: PendingSearch | null = null;
  private waiters = new Set<(line: string) => void>();
  private ready = false;

  constructor(options: EngineClientOptions = {}) {
    this.factory = options.workerFactory ?? defaultWorkerFactory;
    this.handshakeTimeoutMs = options.handshakeTimeoutMs ?? 20_000;
  }

  get isReady(): boolean {
    return this.ready;
  }

  private handleEvent = (event: MessageEvent): void => {
    this.handleLine(String(event.data));
  };

  private handleLine = (line: string): void => {
    for (const waiter of [...this.waiters]) waiter(line);

    const search = this.pending;
    if (!search) return;

    const info = parseInfoLine(line);
    if (info) {
      if (info.multipv > search.multipv) return;
      const previous = search.lines.get(info.multipv);
      // keep the deepest line per MultiPV slot
      if (!previous || info.depth >= previous.depth) search.lines.set(info.multipv, info);
      search.onUpdate?.(this.sortedLines(search));
      return;
    }

    const best = parseBestMove(line);
    if (best) this.finishSearch(best, false);
  };

  private sortedLines(search: PendingSearch): EngineLine[] {
    return [...search.lines.values()].sort((a, b) => a.multipv - b.multipv);
  }

  private finishSearch(best: BestMove, aborted: boolean): void {
    const search = this.pending;
    if (!search) return;
    this.pending = null;
    if (search.timer) clearTimeout(search.timer);
    search.resolve({
      bestmove: aborted ? null : best.bestmove,
      ...(best.ponder ? { ponder: best.ponder } : {}),
      lines: this.sortedLines(search),
      aborted,
    });
  }

  private waitForLine(predicate: (line: string) => boolean, timeoutMs: number, what: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiters.delete(listener);
        reject(new EngineError(`engine did not answer ${what} within ${timeoutMs} ms`));
      }, timeoutMs);

      const listener = (line: string): void => {
        if (!predicate(line)) return;
        clearTimeout(timer);
        this.waiters.delete(listener);
        resolve(line);
      };
      this.waiters.add(listener);
    });
  }

  private send(command: string): void {
    if (!this.worker) throw new EngineError('engine worker is not running');
    this.worker.postMessage(command);
  }

  /** Boots the worker and completes the UCI handshake. Safe to call twice. */
  async init(): Promise<void> {
    if (this.ready) return;

    const worker = this.factory();
    worker.addEventListener('message', this.handleEvent);
    this.worker = worker;

    try {
      this.send('uci');
      await this.waitForLine((l) => l === 'uciok', this.handshakeTimeoutMs, 'uciok');
      this.send('isready');
      await this.waitForLine((l) => l === 'readyok', this.handshakeTimeoutMs, 'readyok');
      this.ready = true;
    } catch (error) {
      worker.terminate();
      this.worker = null;
      throw error;
    }
  }

  /** Applies strength limiting before a search. */
  private applyStrength(uciElo: number | null | undefined): void {
    if (uciElo === undefined) return;
    if (uciElo === null) {
      this.send('setoption name UCI_LimitStrength value false');
      return;
    }
    this.send('setoption name UCI_LimitStrength value true');
    this.send(`setoption name UCI_Elo value ${uciElo}`);
  }

  /**
   * Runs a search. Any in-flight search is stopped and resolved as aborted, so the UI never waits
   * on a stale result after the position changed.
   */
  async search(request: SearchRequest, onUpdate?: (lines: EngineLine[]) => void): Promise<SearchResult> {
    if (!this.ready) await this.init();

    if (this.pending) {
      this.send('stop');
      this.finishSearch({ bestmove: null }, true);
    }

    const multipv = Math.max(1, request.multipv ?? 1);
    const depth = request.depth ?? 12;
    const movetime = request.movetimeMs ?? 1000;

    this.send(`setoption name MultiPV value ${multipv}`);
    this.applyStrength(request.uciElo);
    this.send('ucinewgame');
    this.send(`position fen ${request.fen}`);
    this.send(`go depth ${depth} movetime ${movetime}`);

    return new Promise<SearchResult>((resolve) => {
      const search: PendingSearch = {
        resolve,
        lines: new Map(),
        multipv,
        onUpdate,
        timer: undefined,
      };
      // The engine should answer well before this; the guard only exists so the UI cannot hang.
      search.timer = setTimeout(() => {
        if (this.pending === search) {
          this.send('stop');
          this.finishSearch({ bestmove: null }, true);
        }
      }, movetime + 15_000);
      this.pending = search;
    });
  }

  stop(): void {
    if (this.pending) this.send('stop');
  }

  quit(): void {
    if (!this.worker) return;
    try {
      this.send('quit');
    } catch {
      // worker may already be gone
    }
    this.worker.removeEventListener('message', this.handleEvent);
    this.worker.terminate();
    this.worker = null;
    this.ready = false;
    this.pending = null;
  }
}
