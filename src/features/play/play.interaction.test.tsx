// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../../App';

/**
 * Interaction tests against a real DOM.
 *
 * The engine worker cannot exist in jsdom, so these tests exercise the documented degradation path
 * at the same time: the app must stay playable, and moves must be produced by the rules engine.
 */

afterEach(cleanup);

// jsdom has no Worker; simulate a browser where worker construction is blocked, so the engine
// fallback path is exercised immediately instead of waiting for a handshake timeout.
class BlockedWorker {
  constructor() {
    throw new Error('worker construction blocked in this environment');
  }
}
vi.stubGlobal('Worker', BlockedWorker);

const square = (label: string) => screen.getByLabelText(label, { selector: '[data-square]' });

describe('Play screen — interaction', () => {
  it('plays a legal move by clicking the from- and to-square', async () => {
    render(<App />);

    expect(square('e2, white pawn')).toBeTruthy();
    fireEvent.click(square('e2, white pawn'));
    // the pawn is selected, so the UI exposes it as pressed
    expect(square('e2, white pawn').getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(square('e4, empty'));
    expect(square('e4, white pawn')).toBeTruthy();
    expect(square('e2, empty')).toBeTruthy();

    // the move reached the move list in SAN form
    expect(screen.getByText('e4')).toBeTruthy();
    // and it is black's turn now
    expect(screen.getByRole('status').textContent).toContain('Black to move');
  });

  it('refuses an illegal move and keeps the position', () => {
    render(<App />);
    fireEvent.click(square('e2, white pawn'));
    fireEvent.click(square('e5, empty'));
    expect(square('e2, white pawn')).toBeTruthy();
    expect(square('e5, empty')).toBeTruthy();
  });

  it('will not move a piece that belongs to the side not to move', () => {
    render(<App />);
    fireEvent.click(square('e7, black pawn'));
    expect(square('e7, black pawn').getAttribute('aria-pressed')).toBe('false');
  });

  it('un-does the move and restores the start position', () => {
    render(<App />);
    fireEvent.click(square('g1, white knight'));
    fireEvent.click(square('f3, empty'));
    expect(screen.getByText('Nf3')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByText('No moves yet', { exact: false })).toBeTruthy();
    expect(square('g1, white knight')).toBeTruthy();
  });

  it('flips the board so black is at the bottom', () => {
    render(<App />);
    const firstSquare = () =>
      document.querySelector('[data-square]')?.getAttribute('data-square');
    expect(firstSquare()).toBe('a8');

    fireEvent.click(screen.getByRole('button', { name: 'Flip board' }));
    expect(firstSquare()).toBe('h1');
  });

  it('reports the engine as unavailable instead of pretending to think', async () => {
    render(<App />);
    await waitFor(() => {
      expect(screen.getByText('Engine unavailable.', { exact: false })).toBeTruthy();
    });
    // no engine claim is shown, and the board still works
    expect(screen.queryByText('Stockfish is thinking…')).toBeNull();
    fireEvent.click(square('d2, white pawn'));
    fireEvent.click(square('d4, empty'));
    expect(square('d4, white pawn')).toBeTruthy();
  });
});
