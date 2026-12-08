/**
 * Difficulty presets.
 *
 * These are ENGINE SETTINGS, not measured ratings. `UCI_Elo` is Stockfish's own strength limiter;
 * until a gauntlet has been played and recorded in docs/ENGINE-CALIBRATION.md, the UI must present
 * these as levels, not as proven Elo figures (ADR-0002).
 */

export interface EngineLevel {
  id: number;
  name: string;
  /** Stockfish UCI_Elo target, or null for full strength. */
  uciElo: number | null;
  depth: number;
  movetimeMs: number;
  /** Chance the engine plays a uniformly random legal move instead of its choice (weak levels only). */
  randomMoveChance: number;
  description: string;
}

export const LEVELS: EngineLevel[] = [
  {
    id: 1,
    name: 'Beginner',
    uciElo: 800,
    depth: 1,
    movetimeMs: 200,
    randomMoveChance: 0.35,
    description: 'Very forgiving. Plays plenty of random moves, will hand you material.',
  },
  {
    id: 2,
    name: 'Easy',
    uciElo: 1100,
    depth: 3,
    movetimeMs: 300,
    randomMoveChance: 0.15,
    description: 'Sees immediate captures but misses multi-move tactics.',
  },
  {
    id: 3,
    name: 'Intermediate',
    uciElo: 1500,
    depth: 5,
    movetimeMs: 500,
    randomMoveChance: 0,
    description: 'Punishes loose pieces and simple one-move threats.',
  },
  {
    id: 4,
    name: 'Advanced',
    uciElo: 1900,
    depth: 8,
    movetimeMs: 900,
    randomMoveChance: 0,
    description: 'Solid tactically, starts to build positional pressure.',
  },
  {
    id: 5,
    name: 'Expert',
    uciElo: 2300,
    depth: 12,
    movetimeMs: 1400,
    randomMoveChance: 0,
    description: 'Rarely blunders; punishes structural weaknesses.',
  },
  {
    id: 6,
    name: 'Master',
    uciElo: null,
    depth: 16,
    movetimeMs: 2200,
    randomMoveChance: 0,
    description: 'Full-strength Stockfish, no strength limiting.',
  },
];

export function levelById(id: number): EngineLevel {
  return LEVELS.find((l) => l.id === id) ?? LEVELS[2];
}
