# CIN & LLPIN Checker

**Live website:** [Open CIN Checker](https://jaswanth-surya.github.io/cin-checker/)

A browser-compatible, dependency-free JavaScript engine for checking the format of Indian Corporate Identity Numbers (CINs) and Limited Liability Partnership Identification Numbers (LLPINs). Created for the FileSure AI Builder Internship assessment. Not an official FileSure or MCA product.

**Project status:** Developed, tested and deployed on GitHub Pages. All 92 Node.js tests and automated Chromium checks passed. See [QA-REPORT.md](QA-REPORT.md) for testing evidence.

## Getting started

Requirements: Node.js 18 or later. No packages need to be installed.

Open a terminal inside this folder:

```sh
node --version
npm run dev
# Open http://127.0.0.1:8000 in your browser.
# Open a second terminal to run tests:
npm test
npm run demo
npm run benchmark
```

If PowerShell blocks npm scripts on Windows, use `node serve.js`, `node --test`, `node demo.js`, and `node benchmark.js` directly. Stop the local server with Ctrl+C. The UI uses ES modules, so open it through the local server, not by double-clicking index.html.

## Architecture

```text
Multiline text
    |
    v
engine.js: checkIdentifiers(input)
    |
    +--> parser.js: split lines, normalize, detect duplicates, enforce cap
    |
    +--> validator.js: classify, check positions, check semantic constraints
           |
           +--> decoder.js: extract segments and decode labels
           |        |
           |        +--> mappings.js: reference data, confidence, sources
           |
           +--> assemble structured errors, warnings, status
    |
    v
Batch result: results, summary, batchError
    |
    main.js + renderer.js + HTML/CSS
```

The engine modules in `js/` are pure browser-compatible ES modules. Logic is independent of the DOM. The main and renderer modules own UI events and DOM updates. Node-specific imports appear only in tests, the benchmark and the local development server. The batch API avoids having the UI call low-level functions in the wrong order.

| File | Responsibility |
| --- | --- |
| js/parser.js | Safe ASCII normalization, physical line numbers, duplicate references, 5,000-entry limit |
| js/mappings.js | Labels, confidence and evidence links |
| js/decoder.js | Segment extraction after structural checks, string-preserved codes |
| js/validator.js | Candidate classification, positional errors, year checks, uncertain mappings and warnings |
| js/engine.js | Public batch API; aggregates results and summary |
| js/main.js | UI controller, input count, submission, filter and page state |
| js/renderer.js | Safe DOM creation, decoded results, errors, breakdown and pagination |
| index.html and css/styles.css | Responsive page and styling |
| assets/ | Locally hosted open-source fonts and OFL licenses |
| serve.js | Local-only Node development server (not needed in production) |
| tests/ | Parser, validator, decoder, integration and UI contract tests |
| demo.js | Terminal example |
| benchmark.js | Five timed runs of 5,000 synthetic unique CINs |
| test-results.txt | Actual final test runner output |

## Using the engine

```js
import { checkIdentifiers } from './js/engine.js';

const batch = checkIdentifiers('L17110MH1973PLC019786\nAAA-1234\nAAA1234');

console.log(batch.summary);
console.log(batch.results[0].decoded);
```

The engine returns data, not HTML. The renderer displays user-controlled input with `textContent` or text nodes. Never insert raw identifiers into `innerHTML`. The UI contract tests check that raw data is not passed to innerHTML; the subsequent Chromium injection test also passed.

Each result includes:

- `lineNumber`, `originalInput`, `normalizedInput`, `normalizationApplied`, `duplicateOf`.
- `identifierType` (CIN, LLPIN, UNKNOWN): a candidate format, not a claim that the identifier belongs to a real entity.
- `structuralValid` (boolean), `semanticStatus` (pass/review/fail/not-checked), `status` (valid/review/invalid).
- `registrationVerified`: always false because no registry lookup occurs.
- `decoded` (object or null), `mappingConfidence`, and `segments` (raw values and one-based inclusive positions).
- `errors`, `warnings` (machine-readable codes, fields, human-readable messages and positions), `suggestedCorrections`.

The summary tracks total nonempty identifiers, processed count, each status count, and duplicate count. Duplicates are included in status counts. If a batch exceeds 5,000 identifiers or 500,000 UTF-16 code units, none are processed. For the text-size cap the total is not counted (null). `batchError` contains the reason. Never present the zero status counts in this case as a successful check.

## Validation rules and examples

| Identifier | Result | Why |
| --- | --- | --- |
| L17110MH1973PLC019786 | Format Valid | Listed, Maharashtra, 1973, public limited |
| U62013MH2023PTC411571 | Format Valid | Unlisted, Maharashtra, 2023, private limited |
| AAA-1234 | Format Valid | LLPIN shape |
| aaa-1234 | Format Valid | Safe uppercase normalization |
| AAA1234 | Invalid Format | Missing hyphen; suggestion only |
| X17110MH1973PLC019786 | Invalid Format | Listing code must be L/U |
| L17110MH9999PLC019786 | Invalid Format | Four-digit year but in the future |
| U17110ZZ1973PLC019786 | Needs Review | Unrecognised state code |
| U17110MH1973FLC019786 | Needs Review | Conflicting type definitions |

CIN has six segments: listing L/U, five industry digits, two state/RoC letters, four incorporation-year digits, three ownership letters, six registration digits.

Only safe case normalization and ASCII spaces/tabs at line edges are supported. LF, CRLF and lone CR separate lines. Non-ASCII or invisible characters are retained and diagnosed rather than silently repaired. Wrong length is reported before positional diagnostics; fixed-length malformed identifiers receive all structural segment errors. After structural checks pass, semantic checks run. The year must be nonzero and not after the current year in Asia/Kolkata. No invented historical year floor. Tests can inject a fixed year with `checkIdentifiers(input, { year: 2026 })`.

A structurally correct CIN with unknown codes is **Needs Review**, not Format Valid or automatically Invalid Format. Known conflicting mappings and unusual type/listing/year combinations are warnings. Code labels with provisional confidence are tentative. For LLPINs, the UI displays null incorporation year as **Not encoded**; state is Not encoded, and listing and company type are Not applicable.

No official company or LLP existence, name, status, checksum or current registration check is implemented. A syntactically correct but fabricated identifier can pass. NIC industry and registration digits are not compared with an exhaustive catalogue. The code describes the identifier only; details may have changed since issuance.

## Research and mapping evidence (28 December 2026)

- [MCA metadata](https://www.mcacdm.nic.in/docs/metadata.pdf): confirms the six CIN positions. It is a data dictionary, not a complete legal specification of all possible combinations.
- [FIU-IND FINGate manual, p. 70](https://fiuindia.gov.in/pdfs/quicklinks/User_Manual_Reports_FINGate_Portal.pdf#page=70): structural and ownership patterns.
- [MoSPI Annual Survey of Industries instructions, p. 4](https://www.mospi.gov.in/sites/default/files/publication_reports/instruction_for_filling_part-I-II_ASI_Schd16-17.pdf#page=4): additional ownership codes and alternate FLC / association wording. FLC is intentionally ambiguous. GAP and GAT use neutral labels that preserve the public/private distinction; detailed expansion is not asserted.
- [Ofin Legal guide](https://ofinlegal.com/tools-calculators/cin-llpin-lookup/): secondary reference for baseline state codes. These are supported conventions, not individually checked against MCA records.
- [MCA June 2014 newsletter, p. 2](https://www.mca.gov.in/Ministry/pdf/Monthly_Newsletter_June_2014.pdf#page=2): confirms TG and that some older identifiers may use AP for Telangana.
- [SEBI-hosted filing, p. 6](https://www.sebi.gov.in/sebi_data/commondocs/may-2021/ApplLetPurnartha_p.pdf#page=6): a company document connects PN with Pune, Maharashtra. Promoted from provisional to supported on that evidence (not an exhaustive official RoC table).
- [NCLT order](https://nclt.gov.in/gen_pdf.php?filepath=%2FEfile_Document%2Fncltdoc%2Fcasedoc%2F0710102046852022%2F04%2FOrder-Challenge%2F04_order-Challange_004_172260106283218492666acce66c529b.pdf#page=2): an official example explicitly identifies an OPC and its CIN.
- [MCA public LLP notice](https://www.mca.gov.in/Ministry/pdf/PublicNoticeLLPAct_06122018.pdf#page=2): examples of LLPIN allocation matching the task's AAA-1234 format. No complete LLPIN allocation specification verified.
- [MCA quarterly statistics, state abbreviations](https://www.mca.gov.in/bin/dms/getdocument?mds=ufb472J7Xw4%252BNuStNOdCTQ%253D%253D&type=open#page=21): supports some additional state abbreviations (OD, TS, CG, UK, DH), but not their use within CINs. Marked provisional, rather than falsely asserting they are valid CIN codes.
- UT and LH remain provisional reported variants. DC, MR, ME, UW and WR were reported in preliminary research; no confirmed state assigned to them. The view of any newly introduced code remains incomplete.

Confidence labels: high (specific governmental support), supported (published convention or observed example), provisional (unconfirmed applicability), conflicting (sources disagree), unknown (absent from table). These describe evidence for a mapping, not the authenticity of the identifier. The source links are evidence trails for future manual checks, not live API connections.

## Limits / Stage 4 follow-up

- Core logic and browser performance were measured separately. The 5,000-entry cap is a product decision; the UI paginates at ten entries per page; a 500,000-code-unit input cap prevents huge malformed pastes, and unreasonably long result text previews are bounded. Automated browser response time for 5,000 pre-populated identifiers was 181 ms on the tested laptop. Character-level diagnostics for a single maliciously long line are capped at 25 plus an omission notice.
- Candidate classification is heuristic for malformed input. If type cannot be inferred, both expected formats are stated.
- UI includes semantic labels, focus indicators, keyboard-operable native buttons and details, text status labels, and responsive CSS. Browser layout and mobile focus checks passed. Full screen-reader testing remains unperformed.
- Export original AI conversations using the chat-export process specified by FileSure. This README is not an AI-chat transcript. Do not upload unrelated personal resume information; clarify the handling of earlier unrelated material with FileSure.

## Stage 3: interface controls

- **Load examples:** replaces the current input with a six-line example set (four format-valid, one review, one invalid).
- **Check identifiers:** runs the existing engine and displays summary and decoded results. Ctrl+Enter also submits.
- **Clear:** resets input, results, filters and page.
- **All / Valid / Review / Invalid:** filter already checked results, keeping total counts stable.
- **Identifier breakdown:** native expandable details with segment values, positions and original input.
- **Previous / Next:** paginate results in batches of ten. Input count and batch-limit errors are not silently truncated.
- If input changes after a check, a notice labels the displayed results as stale until checked again.

## Stage 4 test evidence

`node --test` ran 92 tests, all passed. This includes the 77 Stage 3 tests and 15 new regression tests (edge cases, static accessibility, UI logic and live local HTTP security). `node qa/performance.mjs` measures core processing. See [QA-REPORT.md](QA-REPORT.md) for the actual findings, measurements, and the optional real-browser procedure. UI contract tests use a DOM double, not Chromium. Subsequent Chromium checks passed for responsive layout, keyboard submission, mobile focus, synthetic markup protection and bulk processing. The website is publicly deployed. Full screen-reader testing remains unperformed.

Fonts: IBM Plex Sans and DM Mono, included locally with their SIL Open Font License files. There are no remote font calls or runtime dependencies.

## Final Browser QA Update - 28 December 2026

The earlier pending browser checks have now been completed.

- 92 automated Node.js tests passed.
- All Chromium browser checks passed.
- Responsive layouts verified from 320px to 1440px.
- Manual Brave testing processed 5,000 sample CINs.
- Automated browser response time: 181 ms.
- See QA-REPORT.md and qa/browser-results.json for evidence.

Full screen-reader testing has not been performed.

