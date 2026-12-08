import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import App from './App';
import manifest from '../test-dataset/screenshot-recognition/manifest.json';

/**
 * Smoke tests for the foundation shell. They assert facts the page actually derives from the
 * dataset manifest, so a mismatch between the UI copy and the fixtures fails the build.
 */
describe('App shell', () => {
  const html = renderToStaticMarkup(<App />);

  it('renders the brand and tagline', () => {
    expect(html).toContain('ChessNow');
    expect(html).toContain('Play. Learn.');
    expect(html).toContain('Master.');
  });

  it('renders no dead interactive controls', () => {
    // Buttons/links may only exist when they do something. Today the only link is the brand.
    const anchors = html.match(/<a\b/g) ?? [];
    const buttons = html.match(/<button\b/g) ?? [];
    expect(buttons.length).toBe(0);
    expect(anchors.length).toBe(1);
  });

  it('reports dataset counts that match the manifest', () => {
    const provided = manifest.samples.filter((s) => s.fixture === 'provided').length;
    const verified = manifest.samples.filter((s) => s.status === 'verified').length;
    const pending = manifest.samples.filter((s) => s.fixture === 'pending').length;

    expect(html).toContain(`<td class="num">${provided}</td>`);
    expect(html).toContain(`<td class="num">${verified}</td>`);
    expect(html).toContain(`<td class="num">${pending}</td>`);
  });

  it('does not present any module as finished', () => {
    expect(html).not.toMatch(/badge--ready">complete/i);
    expect(html).toContain('Phase 1');
  });
});
