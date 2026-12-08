import manifest from '../test-dataset/screenshot-recognition/manifest.json';

/**
 * Foundation screen.
 *
 * Deliberately has no fake features: every status shown here is either a real, verifiable fact
 * about the repository (dataset contents, module state) or an explicit "in build" marker. The
 * board, engine and solver arrive in Phases 2-5 and replace these cards.
 */

type ModuleState = 'in build' | 'blocked';

interface CardDef {
  title: string;
  state: ModuleState;
  body: string;
  badge: string;
}

const CARDS: CardDef[] = [
  {
    title: 'Play',
    state: 'in build',
    body: 'Stockfish 19 runs in a Web Worker behind a UCI client. Six strength levels will be '
      + 'published only after calibration games measure them.',
    badge: 'badge--build',
  },
  {
    title: 'Analyze Any Position',
    state: 'in build',
    body: 'Screenshot → detected board → per-square confidence → your confirmation → engine lines. '
      + 'Unclear squares are corrected, never guessed.',
    badge: 'badge--build',
  },
  {
    title: 'Learn & Puzzles',
    state: 'in build',
    body: 'Interactive lessons and provenance-tagged puzzles. No unsourced positions, no puzzles '
      + 'whose solution has not been verified by the engine.',
    badge: 'badge--build',
  },
];

const samples = manifest.samples;
const provided = samples.filter((s) => s.fixture === 'provided');
const verified = provided.filter((s) => s.status === 'verified').length;
const unverified = provided.filter((s) => s.status === 'unverified').length;
const pending = samples.filter((s) => s.fixture === 'pending').length;

const TOKENS: Array<[string, string]> = [
  ['--accent', '#8B7CFF'],
  ['--secondary', '#35CFA2'],
  ['--bg', '#101114'],
  ['--bg-elevated', '#191B21'],
  ['--text', '#F5F5F7'],
  ['--text-secondary', '#A5A7B0'],
  ['--board-light', '#E9DCC4'],
  ['--board-dark', '#A9744F'],
];

export default function App() {
  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" href="/" aria-label="ChessNow home">
          <img className="brand__mark" src="/favicon.svg" alt="" width={30} height={30} />
          <span className="brand__name">ChessNow</span>
        </a>
        <span className="brand__tag">Play · Learn · Analyze · Master</span>
        <span className="topbar__spacer" />
        <span className="badge badge--pending">Phase 1 — foundation</span>
      </header>

      <main className="page">
        <section className="hero">
          <span className="hero__eyebrow">
            <span className="hero__dot" aria-hidden="true" />
            Architecture approved · building in vertical slices
          </span>
          <h1 className="hero__title">
            Play. Learn. <em>Analyze.</em> Master.
          </h1>
          <p className="hero__lede">
            A chess platform where the engine decides the moves and every explanation can be traced
            back to an evaluation. Rules are validated by a rules engine, never by the UI. Numbers
            are measured, not claimed.
          </p>
        </section>

        <div className="grid">
          {CARDS.map((card) => (
            <article className="card" key={card.title}>
              <h2 className="card__title">
                {card.title}
                <span className={`badge ${card.badge}`}>{card.state}</span>
              </h2>
              <p className="card__body">{card.body}</p>
            </article>
          ))}
        </div>

        <section className="section" aria-labelledby="dataset-heading">
          <div className="section__head">
            <h2 className="section__title" id="dataset-heading">
              Vision test dataset
            </h2>
            <span className="section__hint">
              ground truth only — unverifiable positions are never filled in
            </span>
          </div>
          <table className="facts">
            <thead>
              <tr>
                <th scope="col">Metric</th>
                <th scope="col">Value</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Samples supplied</td>
                <td className="num">{provided.length}</td>
                <td><span className="badge badge--ready">on disk</span></td>
              </tr>
              <tr>
                <td>Verified FENs</td>
                <td className="num">{verified}</td>
                <td><span className="badge badge--ready">validator checked</span></td>
              </tr>
              <tr>
                <td>Robustness samples (no FEN asserted)</td>
                <td className="num">{unverified}</td>
                <td><span className="badge badge--pending">by design</span></td>
              </tr>
              <tr>
                <td>Planned fixtures still missing</td>
                <td className="num">{pending}</td>
                <td><span className="badge badge--blocked">needs input</span></td>
              </tr>
            </tbody>
          </table>
          <p className="section__hint" style={{ marginTop: 'var(--sp-3)' }}>
            Accuracy is reported as raw counts until at least 20 verified samples exist, so a single
            lucky image cannot be presented as a percentage.
          </p>
        </section>

        <section className="section" aria-labelledby="tokens-heading">
          <div className="section__head">
            <h2 className="section__title" id="tokens-heading">
              Design tokens
            </h2>
            <span className="section__hint">single source of colour, type, spacing and motion</span>
          </div>
          <div className="swatches">
            {TOKENS.map(([name, hex]) => (
              <div className="swatch" key={name} style={{ background: hex }}>
                {hex}
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="footer">
        <span>No feature is marked complete until it is implemented and tested.</span>
        <span>
          Backend (Spring Boot · PostgreSQL · Redis) is specified in <code>docs/</code> and is not
          implemented yet.
        </span>
      </footer>
    </div>
  );
}
