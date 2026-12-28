import { decodeCIN, decodeLLPIN, CIN_SEGMENTS } from './decoder.js';
import { STATE_CODES, COMPANY_TYPES, getMapping } from './mappings.js';

export const currentIndiaYear = (now = new Date()) =>
  Number(new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', year: 'numeric' }).format(now));

// Classification is a candidate for diagnostics, not evidence that the entity exists.
export function classifyIdentifier(value) {
  const length = [...value].length;
  if (length === 21 || length === 20 || length === 22) return 'CIN';
  if (length === 8 || /^[A-Z]{3}[0-9]{4}$/.test(value) ||
      (length >= 5 && length <= 12 && /[-‐‑‒–—−]/u.test(value))) return 'LLPIN';
  if (length > 12 && /^[A-Z][0-9]{3}/.test(value)) return 'CIN';
  return 'UNKNOWN';
}

const issue = (code, field, message, position = null, endPosition = position, suggestion = null) =>
  ({ code, field, position, endPosition, message, suggestion });

const cinRules = [
  ['CIN_LISTING_CODE', /^[LU]$/, 'Listing status must be L (listed) or U (unlisted).'],
  ['CIN_INDUSTRY_CODE', /^[0-9]{5}$/, 'Industry code must contain five ASCII digits.'],
  ['CIN_STATE_CODE', /^[A-Z]{2}$/, 'State / RoC code must contain two ASCII letters.'],
  ['CIN_YEAR_DIGITS', /^[0-9]{4}$/, 'Incorporation year must contain four ASCII digits.'],
  ['CIN_COMPANY_TYPE', /^[A-Z]{3}$/, 'Company type must contain three ASCII letters.'],
  ['CIN_REGISTRATION_NUMBER', /^[0-9]{6}$/, 'Registration number must contain six ASCII digits.']
];

function addCharacterErrors(value, errors) {
  // Report specific internal whitespace and non-ASCII/invisible characters, even on wrong lengths.
  const chars = [...value];
  let omitted = 0;
  let shown = 0;
  for (let i = 0; i < chars.length; i++) {
    const char = chars[i];
    const isUnexpected = /\s/u.test(char) || /[^\x20-\x7E]/u.test(char);
    if (isUnexpected && shown >= 25) { omitted++; continue; }
    if (isUnexpected) shown++;
    if (/^[ \t\v\f]$/.test(char)) {
      errors.push(issue('INTERNAL_WHITESPACE', 'identifier', 'Unexpected whitespace inside the identifier.', i + 1));
    } else if (/[^\x20-\x7E]/u.test(char)) {
      const unicode = char.codePointAt(0).toString(16).toUpperCase().padStart(4, '0');
      const nonAscii = char.codePointAt(0) > 127;
      errors.push(issue(nonAscii ? 'NON_ASCII_CHARACTER' : 'CONTROL_CHARACTER', 'identifier',
        `Unexpected ${nonAscii ? 'non-ASCII' : 'control'} character U+${unicode}.`, i + 1));
    }
  }
  if (omitted) errors.push(issue('ADDITIONAL_CHARACTERS', 'identifier', `${omitted} additional unexpected characters were found.`));
}

function checkCIN(value, errors) {
  const chars = [...value];
  if (chars.length !== 21) {
    errors.push(issue('CIN_LENGTH', 'identifier', `Expected 21 characters for a CIN; found ${chars.length}.`));
    return;
  }
  CIN_SEGMENTS.forEach((segment, i) => {
    const [code, pattern, message] = cinRules[i];
    const actual = chars.slice(segment.start, segment.end).join('');
    if (!pattern.test(actual)) {
      const digitField = ['industryCode', 'incorporationYear', 'registrationNumber'].includes(segment.field);
      const hint = digitField && /[OI]/.test(actual) ? ' Check whether O or I was typed instead of a digit.' : '';
      errors.push(issue(code, segment.field, message + hint, segment.start + 1, segment.end));
    }
  });
}

function checkLLPIN(value, errors) {
  const chars = [...value];
  if (/^[A-Z]{3}[0-9]{4}$/.test(value)) {
    const suggestion = value.slice(0, 3) + '-' + value.slice(3);
    errors.push(issue('LLPIN_MISSING_HYPHEN', 'separator',
      'Missing hyphen after the three-letter prefix; expected 8 characters, found 7.', 4, 4, suggestion));
    return;
  }
  if (chars.length !== 8) {
    errors.push(issue('LLPIN_LENGTH', 'identifier', `Expected 8 characters for an LLPIN; found ${chars.length}.`));
    return;
  }
  if (!/^[A-Z]{3}$/.test(chars.slice(0, 3).join(''))) {
    errors.push(issue('LLPIN_PREFIX', 'llpinPrefix', 'Prefix must contain three ASCII letters.', 1, 3));
  }
  if (chars[3] !== '-') {
    const corrected = chars.slice(0, 3).join('') + '-' + chars.slice(4).join('');
    // Only suggest replacing a dash-like separator when the rest is already correct.
    const suggestion = /^[A-Z]{3}-[0-9]{4}$/.test(corrected) && /[‐‑‒–—−]/u.test(chars[3]) ? corrected : null;
    errors.push(issue('LLPIN_SEPARATOR', 'separator', 'Position 4 must be the standard ASCII hyphen (-).', 4, 4, suggestion));
  }
  if (!/^[0-9]{4}$/.test(chars.slice(4).join(''))) {
    errors.push(issue('LLPIN_SUFFIX', 'llpinSerial', 'Suffix must contain four ASCII digits. Check for O or I instead of digits.', 5, 8));
  }
}

function mappingWarning(table, code, field, label, start, end, warnings) {
  const mapping = getMapping(table, code);
  const issuePrefix = field === 'stateCode' ? 'STATE' : 'COMPANY_TYPE';
  if (mapping.confidence === 'unknown') {
    warnings.push(issue(`${issuePrefix}_UNKNOWN`, field, `Unrecognised ${label} code ${code}; classification cannot be confirmed.`, start, end));
  } else if (mapping.confidence === 'provisional') {
    warnings.push(issue(`${issuePrefix}_PROVISIONAL`, field, `${label} code ${code} is provisional. ${mapping.note}`, start, end));
  } else if (mapping.confidence === 'conflicting') {
    warnings.push(issue(`${issuePrefix}_CONFLICTING`, field, `Conflicting sources for ${label} code ${code}. ${mapping.note}`, start, end));
  }
}

// Inject year for deterministic tests. A batch computes it once.
export function validateEntry(entry, { year = currentIndiaYear() } = {}) {
  const value = entry.normalizedInput;
  const identifierType = classifyIdentifier(value);
  const errors = [];
  const warnings = [];
  if (identifierType === 'CIN') checkCIN(value, errors);
  else if (identifierType === 'LLPIN') checkLLPIN(value, errors);
  else errors.push(issue('UNKNOWN_IDENTIFIER_FORMAT', 'identifier',
    `Expected a 21-character CIN or an 8-character LLPIN (AAA-1234); found ${[...value].length} characters.`));
  addCharacterErrors(value, errors);
  const structuralValid = errors.length === 0;
  let semanticStatus = 'not-checked';
  let details = {
    decoded: null,
    mappingConfidence: { state: 'not-checked', companyType: 'not-checked' },
    segments: []
  };

  if (structuralValid) {
    semanticStatus = 'pass';
    details = identifierType === 'CIN' ? decodeCIN(value) : decodeLLPIN(value);
    if (identifierType === 'CIN') {
      const data = details.decoded;
      if (data.incorporationYear === 0 || data.incorporationYear > year) {
        errors.push(issue('CIN_YEAR_RANGE', 'incorporationYear',
          `Incorporation year must be nonzero and no later than ${year}.`, 9, 12));
      }
      mappingWarning(STATE_CODES, data.stateCode, 'stateCode', 'state / RoC', 7, 8, warnings);
      mappingWarning(COMPANY_TYPES, data.companyTypeCode, 'companyTypeCode', 'company type', 13, 15, warnings);
      if (data.listingCode === 'L' && ['PTC', 'OPC'].includes(data.companyTypeCode)) {
        warnings.push(issue('UNUSUAL_LISTING_TYPE', 'companyTypeCode',
          'Listed status is unusual for this company type; check the original record.', 13, 15));
      }
      if (data.companyTypeCode === 'OPC' && data.incorporationYear > 0 && data.incorporationYear < 2014) {
        warnings.push(issue('UNUSUAL_OPC_YEAR', 'incorporationYear',
          'OPC with a pre-2014 incorporation year is unusual; check the original record.', 9, 12));
      }
      semanticStatus = errors.length ? 'fail' : warnings.length ? 'review' : 'pass';
    }
  }

  return {
    ...entry,
    identifierType,
    structuralValid,
    semanticStatus,
    status: errors.length ? 'invalid' : warnings.length ? 'review' : 'valid',
    registrationVerified: false,
    ...details,
    errors,
    warnings,
    suggestedCorrections: [...new Set(errors.map(e => e.suggestion).filter(Boolean))]
  };
}
