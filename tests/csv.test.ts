import { describe, expect, it } from 'vitest';
import { csvCell } from '../src/lib/csv';

describe('CSV export safety', () => {
  it('quotes cells and doubles embedded quotes', () => {
    expect(csvCell('She said "yes"')).toBe('"She said ""yes"""');
  });
  it.each(['=1+1', '+1+1', '-1+1', '@SUM(A1:A2)', '  =HYPERLINK("https://bad.example")'])('neutralizes spreadsheet formula %s', (input) => {
    expect(csvCell(input)).toMatch(/^"'/);
  });
  it('keeps commas and line breaks in a single quoted cell', () => {
    expect(csvCell('one, two\nthree')).toBe('"one, two\nthree"');
  });
  it('serializes nullish values as empty cells', () => {
    expect(csvCell(null)).toBe('""');
    expect(csvCell(undefined)).toBe('""');
  });
});
