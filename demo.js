import { checkIdentifiers } from './js/engine.js';

const input = [
  'L17110MH1973PLC019786',
  '  u62013mh2023ptc411571  ',
  'AAA-1234',
  'AAA1234',
  'L17110ZZ1973PLC019786',
  'X17A10MH1973PLC01978O',
  'aaa-1234'
].join('\n');

const { results, summary } = checkIdentifiers(input);
console.table(results.map(r => ({
  line: r.lineNumber, identifier: r.normalizedInput, status: r.status,
  entity: r.decoded?.entityType ?? '—',
  state: r.decoded?.state ?? '—',
  year: r.decoded?.incorporationYear ?? '—',
  messages: [...r.errors, ...r.warnings].map(e => e.message).join(' | '),
  duplicateOf: r.duplicateOf ?? '—'
})));
console.log(summary);
