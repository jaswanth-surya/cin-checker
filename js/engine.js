import { parseInput } from './parser.js';
import { validateEntry, currentIndiaYear } from './validator.js';

// UI-facing API: pass a multiline string and receive a complete batch result.
export function checkIdentifiers(input, { year = currentIndiaYear() } = {}) {
  const parsed = parseInput(input);
  const results = parsed.entries.map(entry => validateEntry(entry, { year }));
  const summary = { total: parsed.total, processed: results.length, valid: 0, review: 0, invalid: 0, duplicates: 0 };
  for (const result of results) {
    summary[result.status]++;
    if (result.duplicateOf !== null) summary.duplicates++;
  }
  return { results, summary, batchError: parsed.batchError };
}
