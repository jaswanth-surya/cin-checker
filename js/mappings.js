// Reference data only. Supported means documented convention, not registry verification.
export const SOURCES = Object.freeze({
  mcaMetadata: 'https://www.mcacdm.nic.in/docs/metadata.pdf',
  fiu: 'https://fiuindia.gov.in/pdfs/quicklinks/User_Manual_Reports_FINGate_Portal.pdf#page=70',
  mospi: 'https://www.mospi.gov.in/sites/default/files/publication_reports/instruction_for_filling_part-I-II_ASI_Schd16-17.pdf#page=4',
  stateGuide: 'https://ofinlegal.com/tools-calculators/cin-llpin-lookup/',
  telangana: 'https://www.mca.gov.in/Ministry/pdf/Monthly_Newsletter_June_2014.pdf#page=2',
  puneExample: 'https://www.sebi.gov.in/sebi_data/commondocs/may-2021/ApplLetPurnartha_p.pdf#page=6',
  opcExample: 'https://nclt.gov.in/gen_pdf.php?filepath=%2FEfile_Document%2Fncltdoc%2Fcasedoc%2F0710102046852022%2F04%2FOrder-Challenge%2F04_order-Challange_004_172260106283218492666acce66c529b.pdf#page=2',
  llpExample: 'https://www.mca.gov.in/Ministry/pdf/PublicNoticeLLPAct_06122018.pdf#page=2',
  stateStatistics: 'https://www.mca.gov.in/bin/dms/getdocument?mds=ufb472J7Xw4%252BNuStNOdCTQ%253D%253D&type=open#page=21'
});

const entry = (label, confidence, sources = [], note = null) =>
  Object.freeze({ label, confidence, sources: Object.freeze(sources), note });

const baseline = {
  AN: 'Andaman and Nicobar Islands', AP: 'Andhra Pradesh',
  AR: 'Arunachal Pradesh', AS: 'Assam', BR: 'Bihar', CH: 'Chandigarh',
  CT: 'Chhattisgarh', DD: 'Daman and Diu', DL: 'Delhi',
  DN: 'Dadra and Nagar Haveli', GA: 'Goa', GJ: 'Gujarat',
  HP: 'Himachal Pradesh', HR: 'Haryana', JH: 'Jharkhand',
  JK: 'Jammu and Kashmir', KA: 'Karnataka', KL: 'Kerala',
  LD: 'Lakshadweep', MH: 'Maharashtra', ML: 'Meghalaya',
  MN: 'Manipur', MP: 'Madhya Pradesh', MZ: 'Mizoram',
  NL: 'Nagaland', OR: 'Odisha', PB: 'Punjab', PY: 'Puducherry',
  RJ: 'Rajasthan', SK: 'Sikkim', TG: 'Telangana', TN: 'Tamil Nadu',
  TR: 'Tripura', UP: 'Uttar Pradesh', UR: 'Uttarakhand', WB: 'West Bengal'
};

const provisional = (label, sources = [], note = 'Reported variant; CIN usage not independently confirmed.') =>
  entry(label, 'provisional', sources, note);

export const STATE_CODES = Object.freeze({
  ...Object.fromEntries(Object.entries(baseline).map(([code, label]) =>
    [code, entry(label, 'supported', [SOURCES.stateGuide])])),
  TG: entry('Telangana', 'high', [SOURCES.telangana, SOURCES.stateGuide]),
  PN: entry('Maharashtra', 'supported', [SOURCES.puneExample], 'Pune RoC code observed in a SEBI-hosted company filing.'),
  // A statistical abbreviation alone does not establish use in actual CINs.
  OD: provisional('Odisha', [SOURCES.stateStatistics]),
  TS: provisional('Telangana', [SOURCES.stateStatistics]),
  CG: provisional('Chhattisgarh', [SOURCES.stateStatistics]),
  UK: provisional('Uttarakhand', [SOURCES.stateStatistics]),
  DH: provisional('Dadra and Nagar Haveli', [SOURCES.stateStatistics]),
  UT: provisional('Uttarakhand'),
  LH: provisional('Ladakh'),
  // No state guessed from unverified new RoC codes.
  DC: provisional(null), MR: provisional(null), ME: provisional(null),
  UW: provisional(null), WR: provisional(null)
});

const ownership = (label, note = null) =>
  entry(label, 'high', [SOURCES.fiu, SOURCES.mospi], note);

export const COMPANY_TYPES = Object.freeze({
  PTC: ownership('Private Limited Company'),
  PLC: ownership('Public Limited Company'),
  OPC: entry('One Person Company', 'high', [SOURCES.opcExample, SOURCES.stateGuide]),
  GOI: ownership('Central Government Company'),
  SGC: ownership('State Government Company'),
  NPL: ownership('Not-for-Profit Company'),
  FTC: ownership('Foreign Subsidiary – Private Limited'),
  FLC: entry(null, 'conflicting', [SOURCES.fiu, SOURCES.mospi],
    'FIU-IND describes financial leasing; the MoSPI manual describes a foreign public limited company incorporated in India.'),
  GAP: ownership('Association Company – Public', 'Government references differ on the expansion of GAP; public classification is supported.'),
  GAT: ownership('Association Company – Private', 'Government references differ on the expansion of GAT; private classification is supported.'),
  ULL: ownership('Unlimited Liability – Public'),
  ULT: entry('Unlimited Liability – Private', 'high', [SOURCES.mospi])
});

export function getMapping(table, code) {
  return Object.prototype.hasOwnProperty.call(table, code)
    ? table[code]
    : entry(null, 'unknown');
}
