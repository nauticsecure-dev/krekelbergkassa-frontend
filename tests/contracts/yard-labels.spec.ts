import { test, expect } from '@playwright/test';
import { layoutYardLabels } from '../../src/components/admin/yard/yardLabels';

test('dense yacht labels never overlap and selected yachts take priority', () => {
  const boats = Array.from({ length: 100 }, (_, i) => ({ id: String(i), name: 'Yacht ' + i,
    x: 60 + i % 10 * 20, y: 50 + Math.floor(i / 10) * 12, priority: i === 55 }));
  const labels = layoutYardLabels(boats, 400, 300);
  expect(labels[0].id).toBe('55');
  expect(labels.length).toBeLessThan(boats.length);
  for (const [i, a] of labels.entries()) for (const b of labels.slice(i + 1)) {
    const gapX = Math.abs(a.x - b.x) - ((a.text.length + b.text.length) * 7.23 + 32) / 2;
    const gapY = Math.abs(a.y - b.y) - 24;
    expect(gapX >= 4 || gapY >= 4).toBe(true);
  }
  expect(layoutYardLabels(boats.slice().reverse(), 400, 300)).toEqual(labels);
});

test('zoom reveals more labels, clips offscreen boxes and bounds long identification', () => {
  const boats = Array.from({ length: 8 }, (_, i) => ({ id: String(i), name: 'Yacht ' + i, x: 80 + i * 20, y: 60 }));
  expect(layoutYardLabels(boats.map(b => ({ ...b, x: b.x * 3 })), 1000, 300).length)
    .toBeGreaterThan(layoutYardLabels(boats, 1000, 300).length);
  expect(layoutYardLabels([{ id: 'outside', name: 'Outside', x: -10, y: 50 }], 400, 300)).toEqual([]);
  expect(layoutYardLabels([{ id: 'long', name: 'a'.repeat(100), x: 200, y: 50 }], 400, 300)[0].text.length).toBe(28);
});
