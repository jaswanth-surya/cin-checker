import test from 'node:test';
import assert from 'node:assert/strict';
import { validateEntry, currentIndiaYear } from '../js/validator.js';
import { parseInput } from '../js/parser.js';

const YEAR = 2026;
function check(input, year = YEAR) {
  const entry = parseInput(input).entries[0];
  return validateEntry(entry, { year });
}
const codes = result => [...result.errors, ...result.warnings].map(e => e.code);

const matrix = [
  ['listed CIN', 'L17110MH1973PLC019786', 'valid', null],
  ['unlisted CIN', 'U62013MH2023PTC411571', 'valid', null],
  ['OPC', 'U12345TN2020OPC000001', 'valid', null],
  ['LLPIN', 'AAA-1234', 'valid', null],
  ['lowercase LLPIN', 'aaa-1234', 'valid', null],
  ['surrounding spaces', '  AAA-1234  ', 'valid', null],
  ['listing character', 'X17110MH1973PLC019786', 'invalid', 'CIN_LISTING_CODE'],
  ['industry characters', 'L17A10MH1973PLC019786', 'invalid', 'CIN_INDUSTRY_CODE'],
  ['state characters', 'L17110M11973PLC019786', 'invalid', 'CIN_STATE_CODE'],
  ['year digits', 'L17110MH19A3PLC019786', 'invalid', 'CIN_YEAR_DIGITS'],
  ['company type characters', 'L17110MH1973P1C019786', 'invalid', 'CIN_COMPANY_TYPE'],
  ['registration characters', 'L17110MH1973PLC01978A', 'invalid', 'CIN_REGISTRATION_NUMBER'],
  ['unknown state', 'L17110ZZ1973PLC019786', 'review', 'STATE_UNKNOWN'],
  ['unknown company type', 'L17110MH1973XYZ019786', 'review', 'COMPANY_TYPE_UNKNOWN'],
  ['conflicting FLC', 'U17110MH1973FLC019786', 'review', 'COMPANY_TYPE_CONFLICTING'],
  ['provisional new RoC', 'U62013DC2023PTC411571', 'review', 'STATE_PROVISIONAL'],
  ['provisional variant', 'U62013TS2023PTC411571', 'review', 'STATE_PROVISIONAL'],
  ['Pune code observed in public filing', 'U72200PN2011PTC138994', 'valid', null],
  ['future year', 'L17110MH9999PLC019786', 'invalid', 'CIN_YEAR_RANGE'],
  ['year zero', 'L17110MH0000PLC019786', 'invalid', 'CIN_YEAR_RANGE'],
  ['current year', 'L17110MH2026PLC019786', 'valid', null],
  ['next year', 'L17110MH2027PLC019786', 'invalid', 'CIN_YEAR_RANGE'],
  ['no arbitrary historical floor', 'L17110MH1849PLC019786', 'valid', null],
  ['listed private', 'L17110MH1973PTC019786', 'review', 'UNUSUAL_LISTING_TYPE'],
  ['pre-2014 OPC', 'U17110MH2010OPC019786', 'review', 'UNUSUAL_OPC_YEAR'],
  ['20-character CIN', 'L17110MH1973PLC01978', 'invalid', 'CIN_LENGTH'],
  ['22-character CIN', 'L17110MH1973PLC0197860', 'invalid', 'CIN_LENGTH'],
  ['missing hyphen', 'AAA1234', 'invalid', 'LLPIN_MISSING_HYPHEN'],
  ['non-letter prefix', 'AA1-1234', 'invalid', 'LLPIN_PREFIX'],
  ['non-digit suffix', 'AAA-12O4', 'invalid', 'LLPIN_SUFFIX'],
  ['Unicode hyphen', 'AAA–1234', 'invalid', 'LLPIN_SEPARATOR'],
  ['wrong separator', 'AAA_1234', 'invalid', 'LLPIN_SEPARATOR'],
  ['internal whitespace', 'AAA-12 34', 'invalid', 'INTERNAL_WHITESPACE'],
  ['fullwidth letters', 'ＡＡＡ-1234', 'invalid', 'NON_ASCII_CHARACTER'],
  ['fullwidth digit', 'AAA-１２３４', 'invalid', 'LLPIN_SUFFIX'],
  ['zero-width space', 'AAA-12\u200B34', 'invalid', 'NON_ASCII_CHARACTER'],
  ['leading BOM', '\uFEFFAAA-1234', 'invalid', 'NON_ASCII_CHARACTER'],
  ['emoji', 'AAA-12😀4', 'invalid', 'NON_ASCII_CHARACTER'],
  ['unknown shape', 'hello', 'invalid', 'UNKNOWN_IDENTIFIER_FORMAT']
];

for (const [label, input, status, code] of matrix) {
  test(label, () => {
    const r = check(input);
    assert.equal(r.status, status);
    assert.equal(r.registrationVerified, false);
    if (code) assert.ok(codes(r).includes(code), JSON.stringify(codes(r)));
    else assert.deepEqual([r.errors, r.warnings], [[], []]);
  });
}

test('all malformed positional segments are reported at expected offsets', () => {
  const r = check('X17A10M119A3P1C01978O');
  assert.equal(r.structuralValid, false);
  assert.deepEqual(r.errors.map(e => e.position), [1, 2, 7, 9, 13, 16]);
  assert.equal(r.decoded, null);
});
test('wrong length error appears before unexpected character details', () => {
  const r = check('AAA-12 34');
  assert.equal(r.errors[0].code, 'LLPIN_LENGTH');
});
test('suggest missing hyphen without modifying the invalid input', () => {
  const r = check('aaa1234');
  assert.equal(r.normalizedInput, 'AAA1234');
  assert.equal(r.originalInput, 'aaa1234');
  assert.deepEqual(r.suggestedCorrections, ['AAA-1234']);
});
test('suggest standard hyphen only, not digit guessing', () => {
  assert.deepEqual(check('AAA–1234').suggestedCorrections, ['AAA-1234']);
  assert.deepEqual(check('AAA-12O4').suggestedCorrections, []);
});
test('format validity is distinct from semantic status', () => {
  assert.equal(check('L17110MH9999PLC019786').structuralValid, true);
  assert.equal(check('L17110MH9999PLC019786').semanticStatus, 'fail');
  assert.equal(check('L17110ZZ1973PLC019786').structuralValid, true);
  assert.equal(check('L17110ZZ1973PLC019786').semanticStatus, 'review');
  assert.equal(check('AAA-12O4').semanticStatus, 'not-checked');
});
test('India year changes at midnight IST, not midnight UTC', () => {
  assert.equal(currentIndiaYear(new Date('2026-12-31T18:29:59Z')), 2026);
  assert.equal(currentIndiaYear(new Date('2026-12-31T18:30:00Z')), 2027);
});
test('wildly long malformed text caps diagnostic count', () => {
  const r = check('A' + '\u200B'.repeat(100));
  assert.equal(r.errors.length, 27);
  assert.equal(r.errors.at(-1).code, 'ADDITIONAL_CHARACTERS');
});
