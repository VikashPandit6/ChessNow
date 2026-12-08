import { describe, expect, it, vi } from 'vitest';
import { EngineClient, type WorkerLike } from './EngineClient';

/** A fake UCI engine: answers the handshake and replays a scripted search. */
class FakeWorker implements WorkerLike {
  readonly sent: string[] = [];
  private listeners: Array<(event: MessageEvent) => void> = [];
  private readonly replies: Record<string, string[]>;

  constructor(replies: Record<string, string[]> = {}) {
    this.replies = replies;
  }

  postMessage(message: string): void {
    this.sent.push(message);
    if (message === 'uci') this.emit('id name Fakefish', 'uciok');
    if (message === 'isready') this.emit('readyok');
    if (message.startsWith('go ')) {
      this.emit(
        'info depth 5 seldepth 8 multipv 1 score cp 34 nodes 1200 nps 400000 pv e2e4 e7e5 g1f3',
        'info depth 6 seldepth 9 multipv 1 score cp 41 nodes 2400 nps 480000 pv e2e4 e7e5 g1f3 b8c6',
        'bestmove e2e4 ponder e7e5',
      );
    }
    for (const line of this.replies[message] ?? []) this.emit(line);
  }

  addEventListener(_type: 'message', listener: (event: MessageEvent) => void): void {
    this.listeners.push(listener);
  }

  removeEventListener(_type: 'message', listener: (event: MessageEvent) => void): void {
    this.listeners = this.listeners.filter((l) => l !== listener);
  }

  terminate(): void {
    this.listeners = [];
  }

  /**
   * Replies are delivered asynchronously, like a real worker: a synchronous reply would race the
   * client's own waiters and mask a genuine ordering bug.
   */
  private emit(...lines: string[]): void {
    for (const line of lines) {
      setTimeout(() => {
        for (const listener of this.listeners) listener({ data: line } as MessageEvent);
      }, 0);
    }
  }
}

describe('EngineClient', () => {
  it('completes the UCI handshake', async () => {
    const worker = new FakeWorker();
    const client = new EngineClient({ workerFactory: () => worker });
    await client.init();
    expect(client.isReady).toBe(true);
    expect(worker.sent).toEqual(['uci', 'isready']);
  });

  it('sends position, strength limits and go, then returns the deepest line', async () => {
    const worker = new FakeWorker();
    const client = new EngineClient({ workerFactory: () => worker });
    await client.init();

    const result = await client.search({
      fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      depth: 6,
      movetimeMs: 500,
      multipv: 3,
      uciElo: 1500,
    });

    expect(worker.sent).toContain('setoption name MultiPV value 3');
    expect(worker.sent).toContain('setoption name UCI_LimitStrength value true');
    expect(worker.sent).toContain('setoption name UCI_Elo value 1500');
    expect(worker.sent).toContain('position fen rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
    expect(worker.sent).toContain('go depth 6 movetime 500');

    expect(result.bestmove).toBe('e2e4');
    expect(result.ponder).toBe('e7e5');
    expect(result.aborted).toBe(false);
    // deepest line wins: depth 6 with the longer PV
    expect(result.lines[0]).toMatchObject({ depth: 6, scoreCp: 41, multipv: 1 });
    expect(result.lines[0].pv).toEqual(['e2e4', 'e7e5', 'g1f3', 'b8c6']);
  });

  it('streams partial results through onUpdate', async () => {
    const worker = new FakeWorker();
    const client = new EngineClient({ workerFactory: () => worker });
    await client.init();

    const seen: number[] = [];
    await client.search({ fen: '8/8/8/8/8/8/8/K6k w - - 0 1', depth: 3, movetimeMs: 100 }, (lines) => {
      seen.push(lines[0]?.depth ?? 0);
    });
    expect(seen).toEqual([5, 6]);
  });

  it('disables strength limiting at full strength', async () => {
    const worker = new FakeWorker();
    const client = new EngineClient({ workerFactory: () => worker });
    await client.init();
    await client.search({ fen: '8/8/8/8/8/8/8/K6k w - - 0 1', uciElo: null, depth: 1, movetimeMs: 50 });
    expect(worker.sent).toContain('setoption name UCI_LimitStrength value false');
  });

  it('rejects when the engine never answers the handshake', async () => {
    const silent: WorkerLike = {
      postMessage: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      terminate: vi.fn(),
    };
    const client = new EngineClient({ workerFactory: () => silent, handshakeTimeoutMs: 30 });
    await expect(client.init()).rejects.toThrow(/uciok/);
  });

  it('quit terminates the worker and clears readiness', async () => {
    const worker = new FakeWorker();
    const client = new EngineClient({ workerFactory: () => worker });
    await client.init();
    client.quit();
    expect(client.isReady).toBe(false);
    expect(worker.sent).toContain('quit');
  });
});
