import { STATE_CODES, COMPANY_TYPES, getMapping } from './mappings.js';

// Zero-based slice indices; end indices are exclusive.
export const CIN_SEGMENTS = Object.freeze([
  Object.freeze({ field: 'listingCode', label: 'Listing status', start: 0, end: 1 }),
  Object.freeze({ field: 'industryCode', label: 'Industry code', start: 1, end: 6 }),
  Object.freeze({ field: 'stateCode', label: 'State / RoC', start: 6, end: 8 }),
  Object.freeze({ field: 'incorporationYear', label: 'Incorporation year', start: 8, end: 12 }),
  Object.freeze({ field: 'companyTypeCode', label: 'Company type', start: 12, end: 15 }),
  Object.freeze({ field: 'registrationNumber', label: 'Registration number', start: 15, end: 21 })
]);

// These functions are called only after structural validation succeeds.
export function decodeCIN(value) {
  const raw = Object.fromEntries(CIN_SEGMENTS.map(s => [s.field, value.slice(s.start, s.end)]));
  const state = getMapping(STATE_CODES, raw.stateCode);
  const companyType = getMapping(COMPANY_TYPES, raw.companyTypeCode);
  return {
    decoded: {
      entityType: 'Company',
      listingCode: raw.listingCode,
      listingStatus: raw.listingCode === 'L' ? 'Listed' : 'Unlisted',
      industryCode: raw.industryCode,
      stateCode: raw.stateCode,
      state: state.label ?? 'Unknown',
      incorporationYear: Number(raw.incorporationYear),
      companyTypeCode: raw.companyTypeCode,
      companyType: companyType.label ?? (companyType.confidence === 'conflicting' ? 'Ambiguous classification' : 'Unknown'),
      registrationNumber: raw.registrationNumber
    },
    mappingConfidence: { state: state.confidence, companyType: companyType.confidence },
    segments: CIN_SEGMENTS.map(s => ({
      field: s.field, label: s.label, start: s.start + 1, end: s.end, value: raw[s.field]
    }))
  };
}

export function decodeLLPIN(value) {
  return {
    decoded: {
      entityType: 'Limited Liability Partnership',
      listingCode: null, listingStatus: 'Not applicable',
      industryCode: null, stateCode: null, state: 'Not encoded',
      incorporationYear: null, companyTypeCode: null, companyType: 'Not applicable',
      registrationNumber: null,
      llpinPrefix: value.slice(0, 3), llpinSerial: value.slice(4)
    },
    mappingConfidence: { state: 'not-applicable', companyType: 'not-applicable' },
    segments: [
      { field: 'llpinPrefix', label: 'Letter prefix', start: 1, end: 3, value: value.slice(0, 3) },
      { field: 'separator', label: 'Separator', start: 4, end: 4, value: '-' },
      { field: 'llpinSerial', label: 'Numeric suffix', start: 5, end: 8, value: value.slice(4) }
    ]
  };
}
