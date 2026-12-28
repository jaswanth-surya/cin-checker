import test from 'node:test';
import assert from 'node:assert/strict';
import { parseInput, normalizeIdentifier, MAX_IDENTIFIERS } from '../js/parser.js';

test('ASCII lowercase is normalised and recorded', () => {
  assert.deepEqual(normalizeIdentifier('aaa-1234'), { normalizedInput: 'AAA-1234', normalizationApplied: ['uppercased'] });
});
test('ASCII edge spaces and tabs are trimmed and recorded', () => {
  assert.deepEqual(normalizeIdentifier(' \taaa-1234\t '), { normalizedInput: 'AAA-1234', normalizationApplied: ['trimmed', 'uppercased'] });
});
test('preserves fullwidth, invisible and internal whitespace rather than repairing', () => {
  for (const value of ['ＡＡＡ-1234', 'AAA-12 34', '\uFEFFAAA-1234', 'AAA-12\u200B34']) {
    assert.equal(normalizeIdentifier(value).normalizedInput, value);
  }
});
test('empty and spaces-only input has no entries', () => {
  for (const input of ['', ' \t\n\r\n\t']) {
    assert.deepEqual(parseInput(input), { entries: [], total: 0, batchError: null });
  }
});
test('mixed line endings, original text and physical line numbers', () => {
  const r = parseInput('\n abc-1234 \r\n\t\rAAA-0001\r');
  assert.deepEqual(r.entries.map(e => [e.lineNumber, e.originalInput]), [[2, ' abc-1234 '], [4, 'AAA-0001']]);
});
test('duplicates refer to the first physical line after normalisation', () => {
  const r = parseInput('\nAAA-1234\n\n aaa-1234 \nAAA-1234');
  assert.deepEqual(r.entries.map(e => [e.lineNumber, e.duplicateOf]), [[2, null], [4, 2], [5, 2]]);
});
test('malformed duplicates are tracked without hiding any entry', () => {
  const r = parseInput('AAA1234\naaa1234');
  assert.equal(r.entries[1].duplicateOf, 1);
  assert.equal(r.total, 2);
});
test('5,000 allowed and blank lines do not count toward the limit', () => {
  const input = Array(MAX_IDENTIFIERS).fill('AAA-1234').join('\n\n');
  const r = parseInput(input);
  assert.equal(r.entries.length, MAX_IDENTIFIERS);
  assert.equal(r.total, MAX_IDENTIFIERS);
  assert.equal(r.batchError, null);
});
test('5,001 entries rejected atomically, not truncated', () => {
  const r = parseInput(Array(MAX_IDENTIFIERS + 1).fill('AAA-1234').join('\n'));
  assert.equal(r.total, MAX_IDENTIFIERS + 1);
  assert.equal(r.entries.length, 0);
  assert.equal(r.batchError.code, 'INPUT_LIMIT_EXCEEDED');
});
test('non-string input rejected at API boundary', () => {
  assert.throws(() => parseInput(null), TypeError);
});
