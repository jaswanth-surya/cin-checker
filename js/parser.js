export const MAX_IDENTIFIERS = 5000;
// 5,000 canonical CINs need fewer than 110,000 code units (including line breaks).
// Bound malformed pastes without silently truncating or imposing a new per-line format rule.
export const MAX_INPUT_LENGTH = 500_000;
export const INPUT_LENGTH_MESSAGE = 'Input exceeds 500,000 characters. Split the text into smaller batches.';

// Only ordinary edge spaces/tabs are removed; invisible Unicode is not repaired.
export function normalizeIdentifier(originalInput) {
  const normalizationApplied = [];
  // Scan only from the ends. The old trailing-space regex backtracked quadratically
  // on long runs of internal spaces followed by a non-space character.
  const edgeSpace = c => c === ' ' || c === '\t';
  let start = 0;
  let end = originalInput.length;
  while (start < end && edgeSpace(originalInput[start])) start++;
  while (end > start && edgeSpace(originalInput[end - 1])) end--;
  const trimmed = originalInput.slice(start, end);
  if (trimmed !== originalInput) normalizationApplied.push('trimmed');
  const normalizedInput = trimmed.replace(/[a-z]/g, c => c.toUpperCase());
  if (normalizedInput !== trimmed) normalizationApplied.push('uppercased');
  return { normalizedInput, normalizationApplied };
}

// Original, one-based line numbers survive skipped blank lines.
export function parseInput(input) {
  if (typeof input !== 'string') throw new TypeError('Expected multiline text.');
  if (input.length > MAX_INPUT_LENGTH) {
    return { entries: [], total: null, batchError: { code: 'INPUT_TOO_LONG', message: INPUT_LENGTH_MESSAGE } };
  }
  const entries = [];
  const firstOccurrence = new Map();
  let total = 0;
  const lines = input.split(/\r\n|\n|\r/);
  for (let i = 0; i < lines.length; i++) {
    const originalInput = lines[i];
    const normalized = normalizeIdentifier(originalInput);
    if (normalized.normalizedInput === '') continue;
    total++;
    // Count every entry, but do not keep an unbounded array on oversized batches.
    if (total > MAX_IDENTIFIERS) continue;
    const lineNumber = i + 1;
    const duplicateOf = firstOccurrence.get(normalized.normalizedInput) ?? null;
    if (duplicateOf === null) firstOccurrence.set(normalized.normalizedInput, lineNumber);
    entries.push({ lineNumber, originalInput, ...normalized, duplicateOf });
  }
  if (total > MAX_IDENTIFIERS) {
    return {
      entries: [], total,
      batchError: {
        code: 'INPUT_LIMIT_EXCEEDED',
        message: `Found ${total} identifiers. Check at most ${MAX_IDENTIFIERS} at a time.`
      }
    };
  }
  return { entries, total, batchError: null };
}
