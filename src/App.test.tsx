import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import App from './App';

/**
 * Render-level checks for the play screen. Server rendering exercises the same component tree
 * without running effects, so the engine worker is never started here.
 */
describe('App — play screen', () => {
  const html = renderToStaticMarkup(<App />);

  it('renders the brand', () => {
    expect(html).toContain('ChessNow');
  });

  it('renders a full 8x8 board', () => {
    const squares = html.match(/data-square="[a-h][1-8]"/g) ?? [];
    expect(squares).toHaveLength(64);
    expect(new Set(squares).size).toBe(64);
  });

  it('starts from the standard position', () => {
    expect(html).toContain('a1, white rook');
    expect(html).toContain('e1, white king');
    expect(html).toContain('d8, black queen');
    expect(html).toContain('h7, black pawn');
    expect(html).toContain('e4, empty');
  });

  it('shows the turn and the move-list empty state', () => {
    expect(html).toContain('White to move');
    expect(html).toContain('No moves yet');
  });

  it('exposes the engine controls with honest labelling', () => {
    expect(html).toContain('Choose your colour');
    expect(html).toContain('Engine level');
    expect(html).toContain('not measured ratings');
  });

  it('does not claim any module is complete', () => {
    expect(html).not.toMatch(/production ready|badge--ready">complete/i);
    expect(html).toContain('Phase 3');
  });
});
