import test from 'node:test';
import assert from 'node:assert/strict';
import { axisLabels } from './axisLabels.js';

test('compact date labels preserve distinct months and keep cross-year context', () => {
  const items = [{ name: '2026-01-01' }, { name: '2026-02-01' }];
  assert.deepEqual(axisLabels(items, 56), ['01-01', '02-01']);
  assert.deepEqual(axisLabels(items, 90), ['01-01', '02-01']);
  assert.deepEqual(axisLabels(items, 105), items.map(item => item.name));
  assert.deepEqual(axisLabels([{ name: '2026-01' }], 56), ['2026-01']);
  assert.deepEqual(axisLabels([{ name: '2025-12-01' }, ...items], 90), ['2025-12-01', '2026-01-01', '2026-02-01']);
  assert.deepEqual(axisLabels([{ name: '总销售金额（甲）' }, { name: '总销售金额（乙）' }], 83), ['总销售…甲）', '总销售…乙）']);
});
