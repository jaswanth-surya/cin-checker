# CIN Checker — Stage 4 quality assurance report

**Date:** 28 December 2026  
**Environment:** Node.js v24.24.0, shared Linux development workspace  
**Scope:** Test and harden the Stage 3 implementation without deploying it.

## Executive result

The original 77 Stage 3 automated tests passed at baseline. After the fixes and 15 additional regression tests, **92/92 automated tests passed**, zero failed, zero skipped. The real local HTTP server was tested with synthetic requests. The dependency-free engine performance was measured on the execution host.

**Browser verification remains pending.** The workspace's Chromium launcher has no browser executable. The connected Brave browser did not have a running local CIN Checker tab, and its security policy blocked the temporary standalone preview protocol. No production site or publicly accessible preview was created. An optional Playwright script is supplied but was syntax-checked only; its assertions and screenshots have not been executed. Do not present this report as a completed real-browser audit.

## Actual executed test categories

| Category | Result | Evidence |
| --- | --- | --- |
| Stage 2 engine | 68/68 pass | Original tests for parsing, decoding, validation, Unicode, duplicate tracking and limits |
| Stage 3 UI controller / renderer | 9/9 pass | Real UI JavaScript against a DOM double, not a browser |
| Stage 4 regression, static accessibility and bounded inputs | 9/9 pass | tests/stage4-regression.test.js |
| Stage 4 additional UI logic | 4/4 pass | tests/ui.test.js: text limit, bounded preview, shortcut, mobile controller focus |
| Stage 4 local HTTP security | 2/2 pass | tests/server.test.js: real local requests and isolated synthetic symlink fixture |
| **Total** | **92/92 pass** | test-results.txt |

The deterministic fuzz test generated 2,000 lines with mixed letters, digits, invalid punctuation, whitespace and invisible characters. It checked result accounting, original line provenance and status invariants. It does not prove correctness against all real-world identifiers or all Unicode possibilities.

## Issues reproduced and fixes

| Finding | Evidence before fix | Change | Recheck |
| --- | --- | --- | --- |
| Slow normalization of long internal spaces | For 1k/5k/10k/20k spaces between two letters, the old edge-trim regex took 1.12/21.28/87.82/361.91 ms in single measurements. | Use linear scans from both ends; preserve internal whitespace. | 100,000 internal spaces normalize in under 1 ms in the final recorded run; full validation remains bounded. |
| Local preview served non-web files | Stage 3 returned HTTP 200 for README.md, .gitignore, and POST /. A synthetic symlink outside the app root returned its harmless canary text. | Allow-list public frontend paths; resolve real paths; reject non-GET/HEAD methods; require expected local Host; set security headers. | Nonpublic requests 404, POST 405, escaped symlink and foreign Host 403; allowed assets return 200. |
| Mobile visual/source order mismatch | Stage 3 DOM placed the format guide before results while CSS reordered them visually. Keyboard/reader order could therefore disagree with screen order. | Use source order input → results → guide, CSS grid areas on desktop, natural stacking on mobile. | Static source-order test passed; actual browser keyboard and layout verification pending. |
| Two low-contrast color pairs | Stage 3 placeholder 3.92:1 and one empty-example text pair 2.99:1, calculated from CSS. | Darken placeholder and example text. | Calculated 4.92:1 and 5.43:1. |
| Unbounded text size and lengthy DOM content | Stage 3 limited lines but had no total text-length bound; long malformed lines could create large diagnostic/rendering work. | Explicit 500,000 UTF-16-code-unit batch cap; retain full original in input/result object within cap; bounded heading (160) and detail (512) previews. | Oversized text rejected atomically; 5,000 canonical inputs still accepted. No silent truncation of validation input. |

The contrast and source-order findings are static code-analysis results. Real visual accessibility and assistive-technology behavior are not yet confirmed.

## Performance — actual Node.js measurements

Run `node qa/performance.mjs` to reproduce. Values in `qa/performance-results.txt` are the final captured run. Each workload was run five times; these are measured wall-clock durations for the engine, not rendering or network latency.

| Workload | Average (ms) | Actual result |
| --- | ---: | --- |
| 5,000 unique synthetic CINs | 86.16 | 5,000 valid, 0 duplicates |
| 5,000 mixed inputs | 36.84 | 2,500 valid; 1,250 review; 1,250 invalid |
| Single malformed identifier with 100,000 internal spaces | 24.74 | Invalid, full input retained |
| 500,001 characters | 0.03 | Explicit INPUT_TOO_LONG error, no partial results |

The 20,000-internal-space normalization operation itself measured 0.065 ms after correction versus 361.91 ms before. These single-run observations are indicative, not a cross-device performance guarantee. The UI mounts only ten result cards per page; actual rendering latency remains pending.

## Static accessibility results

Calculated key normal-text contrasts:

| Pair | Approx. ratio |
| --- | ---: |
| Body text on white | 15.21:1 |
| Muted text on white | 6.12:1 |
| Muted text on canvas | 5.70:1 |
| Primary button text | 8.01:1 |
| Valid status | 6.45:1 |
| Review status | 6.14:1 |
| Invalid status | 5.92:1 |
| Corrected placeholder | 4.92:1 |
| Corrected example text | 5.43:1 |
| Focus outline on white | 5.46:1 |

Checked presence of textarea label, descriptive association, status live region, inline error role, viewport declaration, focusable skip target and DOM source order. Native buttons, details and pagination controls retain keyboard-operable markup. This is not a comprehensive WCAG conformance certification.

## Security and privacy

- User-controlled identifiers enter the generated DOM via textContent or text nodes. Contract tests exercise the renderer with synthetic markup, including a DOM double that rejects innerHTML writes.
- Added a restrictive meta Content Security Policy to the static page. The local server adds CSP and anti-framing, no-sniff and referrer headers.
- Local server binds to 127.0.0.1 only and exposes frontend allowlisted assets. Reads of README, tests, AI chat paths, VCS metadata and other nonpublic project files are rejected. An allowlisted symlink pointing outside the root was tested in an isolated temporary fixture.
- No API, database, authentication, remote fonts, analytics or external runtime calls are introduced.
- Browser XSS test, actual request monitoring, and hosting-specific headers remain to be verified. A public static host may not support the local server's HTTP headers. Meta CSP is retained in index.html, but HTTP-only protections such as frame-ancestors must be configured separately if the host supports them.
- The checker validates format and known mappings only; it does not assert a registered or active entity.

## Complete the real-browser checks locally (not yet executed)

Open the extracted Stage 4 project folder in VS Code. Run the application:

```sh
node serve.js
```

Visit http://127.0.0.1:8000 in Chrome or Brave. Manual checklist:

1. Load examples → Check identifiers: expect 6 total, 4 format valid, 1 needs review, 1 invalid.
2. Change filters, expand segments, check duplicate labels, original input, and correction messages.
3. Test empty input, 5,001 lines, and an overlong paste; verify explicit errors and no partial results.
4. In browser developer tools, try 320, 360, 390, 768, 1024 and 1440 px widths. Confirm no horizontal page overflow, readable fields and working controls.
5. Test Tab/Shift+Tab, Enter, Ctrl+Enter, visible focus, and screen-reader announcements. Confirm mobile results focus and navigable details.
6. Verify no unsolicited network requests, script errors, injected HTML or unexpected security policy errors.
7. Check the exact public hosting configuration only after Stage 5 approval.

Optional automated Chromium run from a terminal in the project folder:

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node qa/browser-checks.mjs
```

This installs testing tools locally, not a production dependency. It starts its own local server, exercises six viewport widths, filters, expandable breakdown, keyboard shortcut, mobile focus, synthetic markup, pagination, limits and console/network logs, and saves screenshots and a JSON report to `qa/browser-results/` (gitignored). The script was syntax-checked; the real-browser assertions were not executed here.

## Remaining scope / release decision

- Real-browser visual, responsive, accessibility (including screen reader), XSS and rendering performance validation: **pending**.
- Exact mapping completeness and real-entity verification: documented scope limitations, not fixed through QA.
- GitHub publication, hosting and submission: **not performed**.

Proceed to Stage 5 only after the user reviews the local browser results and approves the deployment stage.

## Final Browser Testing - 28 December 2026

This update supersedes the earlier pending browser-test status.

- All automated Chromium browser checks passed.
- Responsive layouts tested at 320, 360, 390, 768, 1024 and 1440 px.
- Script injection protection passed.
- Mobile focus, filters and pagination passed.
- Manual testing in Brave successfully processed 5,000 sample CINs.
- Measured automated browser response time: 181 ms.
- The initial bulk-input test timed out during Playwright fill.
- The test was updated to supply bulk input directly and trigger the input event.
- A separate manual clipboard paste confirmed that real bulk input also works.

Automated browser evidence: qa/browser-results.json


## Final Deployment Update

The application has been published successfully on GitHub Pages.

Live website: https://jaswanth-surya.github.io/cin-checker/

The earlier pending browser checks were subsequently completed successfully. Full screen-reader testing and production hosting-specific HTTP header verification remain outside the completed checks.

