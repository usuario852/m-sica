import { describe, expect, it } from 'vitest';
import { wrapCanvasText } from '../src/lib/wrappedPng';
import { getWrappedCardLayout } from '../src/lib/wrappedLayout';

const ctx = { measureText: (text: string) => ({ width: [...text].length * 10 }) } as unknown as CanvasRenderingContext2D;

describe('wrapped PNG layout', () => {
  it('keeps square-card details above the footer with a long title', () => {
    const layout = getWrappedCardLayout('square', 2);
    const lastDetailBaseline = layout.detailTop + (layout.maxDetailLines - 1) * layout.detailLineHeight;
    expect(layout.height).toBe(1080);
    expect(layout.maxDetailLines).toBeGreaterThanOrEqual(1);
    expect(lastDetailBaseline).toBeLessThan(layout.height - 200);
  });

  it('keeps story-card details above the footer', () => {
    const layout = getWrappedCardLayout('story', 3);
    const lastDetailBaseline = layout.detailTop + (layout.maxDetailLines - 1) * layout.detailLineHeight;
    expect(layout.height).toBe(1920);
    expect(layout.maxDetailLines).toBeLessThanOrEqual(4);
    expect(lastDetailBaseline).toBeLessThan(layout.height - 200);
  });

  it('wraps long unbroken titles rather than overflowing the canvas', () => {
    const rows = wrapCanvasText(ctx, 'A'.repeat(120), 100, 3);
    expect(rows).toHaveLength(3);
    expect(rows.every(row => ctx.measureText(row).width <= 100)).toBe(true);
    expect(rows[2].endsWith('…')).toBe(true);
  });

  it('normalizes newlines and empty text', () => {
    expect(wrapCanvasText(ctx, 'uno\ndos\t tres', 200, 3)).toEqual(['uno dos tres']);
    expect(wrapCanvasText(ctx, '  ', 200, 3)).toEqual([]);
  });
});
