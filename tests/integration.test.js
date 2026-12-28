import test from 'node:test';
import assert from 'node:assert/strict';
import { checkIdentifiers } from '../js/engine.js';

test('mixed batch preserves order, counts statuses and duplicates separately', () => {
  const input = 'L17110MH1973PLC019786\n\nAAA-1234\nAAA1234\nU17110ZZ1973PLC019786\n aaa-1234 ';
  const out = checkIdentifiers(input, { year: 2026 });
  assert.deepEqual(out.summary, { total: 5, processed: 5, valid: 3, review: 1, invalid: 1, duplicates: 1 });
  assert.equal(out.batchError, null);
  assert.deepEqual(out.results.map(r => r.lineNumber), [1, 3, 4, 5, 6]);
  assert.equal(out.results[4].duplicateOf, 3);
  assert.equal(out.results[4].status, 'valid');
});
test('script-like input remains raw inert data, not HTML; DOM safety still requires UI testing', () => {
  const input = '<script>alert(1)</script>';
  const r = checkIdentifiers(input).results[0];
  assert.equal(r.originalInput, input);
  assert.equal(r.status, 'invalid');
  assert.equal(r.decoded, null);
});
test('empty batch produces zero summary and no error', () => {
  assert.deepEqual(checkIdentifiers(''), {
    results: [], summary: { total: 0, processed: 0, valid: 0, review: 0, invalid: 0, duplicates: 0 }, batchError: null
  });
});
test('5,000 unique valid IDs are processed; last leading-zero registration retained', () => {
  const input = Array.from({ length: 5000 }, (_, i) =>
    'U62013MH2023PTC' + String(i + 1).padStart(6, '0')).join('\n');
  const r = checkIdentifiers(input, { year: 2026 });
  assert.equal(r.summary.valid, 5000);
  assert.equal(r.summary.duplicates, 0);
  assert.equal(r.results[4999].decoded.registrationNumber, '005000');
});
test('oversized batch has no partial results and clear error', () => {
  const r = checkIdentifiers(Array(5001).fill('AAA-1234').join('\n'));
  assert.equal(r.summary.total, 5001);
  assert.equal(r.summary.processed, 0);
  assert.equal(r.batchError.code, 'INPUT_LIMIT_EXCEEDED');
});
