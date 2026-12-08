import manifest from '../test-dataset/screenshot-recognition/manifest.json';
import { PlayPage } from './features/play/PlayPage';

const provided = manifest.samples.filter((s) => s.fixture === 'provided');
const verified = provided.filter((s) => s.status === 'verified').length;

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
        <span className="badge badge--pending">Phase 3 · play vs Stockfish</span>
      </header>

      <main className="page">
        <section className="hero hero--compact">
          <h1 className="hero__title">
            Play. <em>Now.</em>
          </h1>
          <p className="hero__lede">
            Stockfish 19 runs in your browser. Every move you make is validated by a rules engine,
            and the engine answers through the UCI protocol — no server, no account, no fake opponent.
          </p>
        </section>

        <PlayPage />
      </main>

      <footer className="footer">
        <span>
          Vision fixtures: {provided.length} screenshots, {verified} verified FENs — accuracy is
          measured, not claimed.
        </span>
        <span>
          Backend (accounts, online play, ratings) is specified in <code>docs/</code> and not
          implemented yet.
        </span>
      </footer>
    </div>
  );
}
