import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeCIN, decodeLLPIN } from '../js/decoder.js';
import { COMPANY_TYPES, STATE_CODES } from '../js/mappings.js';

test('decode all six CIN fields and segment positions', () => {
  const r = decodeCIN('L17110MH1973PLC019786');
  assert.deepEqual(r.decoded, {
    entityType: 'Company', listingCode: 'L', listingStatus: 'Listed',
    industryCode: '17110', stateCode: 'MH', state: 'Maharashtra',
    incorporationYear: 1973, companyTypeCode: 'PLC', companyType: 'Public Limited Company',
    registrationNumber: '019786'
  });
  assert.deepEqual(r.segments.map(s => [s.start, s.end, s.value]), [
    [1,1,'L'], [2,6,'17110'], [7,8,'MH'], [9,12,'1973'], [13,15,'PLC'], [16,21,'019786']
  ]);
});
test('industry and registration strings retain leading zeros', () => {
  const r = decodeCIN('U00001TN2020PTC000002');
  assert.equal(r.decoded.industryCode, '00001');
  assert.equal(r.decoded.registrationNumber, '000002');
  assert.equal(r.decoded.listingStatus, 'Unlisted');
});
test('LLPIN does not invent state, year or listing information', () => {
  const { decoded, segments } = decodeLLPIN('AAA-0001');
  assert.equal(decoded.entityType, 'Limited Liability Partnership');
  assert.equal(decoded.state, 'Not encoded');
  assert.equal(decoded.listingStatus, 'Not applicable');
  assert.equal(decoded.incorporationYear, null);
  assert.equal(decoded.companyType, 'Not applicable');
  assert.equal(decoded.industryCode, null);
  assert.equal(decoded.llpinSerial, '0001');
  assert.equal(decoded.registrationNumber, null);
  assert.deepEqual(segments.map(s => s.value), ['AAA', '-', '0001']);
});
test('uncertain states and types have explicit confidence', () => {
  const { decoded, mappingConfidence } = decodeCIN('U17110ZZ1973FLC019786');
  assert.equal(decoded.state, 'Unknown');
  assert.equal(decoded.companyType, 'Ambiguous classification');
  assert.deepEqual(mappingConfidence, { state: 'unknown', companyType: 'conflicting' });
});
test('all baseline state codes resolve and have a source', () => {
  for (const code of 'AN AP AR AS BR CH CT DD DL DN GA GJ HP HR JH JK KA KL LD MH ML MN MP MZ NL OR PB PY RJ SK TG TN TR UP UR WB PN'.split(' ')) {
    assert.ok(STATE_CODES[code].label, code);
    assert.ok(STATE_CODES[code].sources.length, code);
    assert.notEqual(STATE_CODES[code].confidence, 'provisional');
  }
});
test('all documented ownership codes are present', () => {
  for (const code of 'PTC PLC OPC GOI SGC NPL FTC FLC GAP GAT ULL ULT'.split(' ')) assert.ok(COMPANY_TYPES[code], code);
});
test('no guessed location for newly reported RoC codes', () => {
  for (const code of ['DC','MR','ME','UW','WR']) {
    assert.equal(STATE_CODES[code].confidence, 'provisional');
    assert.equal(STATE_CODES[code].label, null);
  }
});
