// DOM rendering only. All identifier data enters the page through textContent.
const STATUS = Object.freeze({
  valid: { label: 'Format valid', symbol: '✓' },
  review: { label: 'Needs review', symbol: '!' },
  invalid: { label: 'Invalid format', symbol: '×' }
});

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function statusBadge(status) {
  const badge = element('span', 'status-badge status-' + status);
  const symbol = element('span', 'status-symbol', STATUS[status].symbol);
  symbol.setAttribute('aria-hidden', 'true');
  badge.append(symbol, document.createTextNode(STATUS[status].label));
  return badge;
}

function field(label, value, { tentative = false } = {}) {
  const row = element('div');
  row.append(element('dt', null, label));
  const display = String(value ?? 'Not encoded');
  const unavailable = ['Not encoded', 'Not applicable', 'Unknown', 'Ambiguous classification'].includes(display);
  const dd = element('dd', unavailable ? 'unavailable' : null, display);
  if (tentative) dd.append(element('span', 'tentative', 'Provisional mapping'));
  row.append(dd);
  return row;
}

function decodedFields(result) {
  const data = result.decoded;
  const fields = element('dl', 'decoded-fields');
  const yearIsInvalid = result.errors.some(e => e.code === 'CIN_YEAR_RANGE');
  const year = yearIsInvalid ? data.incorporationYear + ' (invalid)' : data.incorporationYear;
  fields.append(
    field('Listing status', data.listingStatus),
    field('State / RoC', data.state, { tentative: result.mappingConfidence.state === 'provisional' }),
    field('Incorporation year', year),
    field('Company type', data.companyType)
  );
  return fields;
}

function diagnosticList(result) {
  const list = element('ul', 'diagnostics');
  for (const [issues, style] of [[result.errors, 'error'], [result.warnings, 'warning']]) {
    for (const issue of issues) {
      const li = element('li', style);
      if (issue.position !== null) {
        const range = issue.endPosition !== issue.position ? issue.position + '–' + issue.endPosition : issue.position;
        li.append(element('span', 'diagnostic-position', 'Position ' + range + ': '));
      }
      li.append(document.createTextNode(issue.message));
      list.append(li);
    }
  }
  return list;
}

// A malformed line can be hundreds of thousands of characters. Keep the full
// original in the textarea and result object, and bound the DOM preview explicitly.
function previewIdentifier(value, limit = 512) {
  return value.length > limit ? value.slice(0, limit) + ' …' : value;
}
function detailsBlock(result) {
  const details = element('details', 'result-details');
  details.append(element('summary', null, result.segments.length ? 'Identifier breakdown' : 'View original input'));
  if (result.segments.length) {
    const grid = element('dl', 'segment-grid' + (result.identifierType === 'LLPIN' ? ' llpin' : ''));
    for (const segment of result.segments) {
      const cell = element('div', 'segment');
      cell.append(element('dt', null, segment.label), element('dd', null, segment.value));
      const pos = segment.start === segment.end ? 'Position ' + segment.start : 'Positions ' + segment.start + '–' + segment.end;
      cell.append(element('dd', 'segment-position', pos));
      grid.append(cell);
    }
    details.append(grid);
    if (result.identifierType === 'CIN') {
      details.append(element('p', 'detail-note', 'Industry and registration codes are checked for format, not matched to registry records.'));
    }
  }
  const original = element('dl', 'raw-input');
  const raw = element('dd', null, previewIdentifier(result.originalInput));
  if (result.originalInput.length > 100) raw.setAttribute('tabindex', '0');
  original.append(element('dt', null, 'Original input'), raw);
  if (result.originalInput.length > 512) details.append(element('p', 'detail-note', 'Preview only: the full original input remains in the input box.'));
  details.append(original);
  return details;
}

/** Build an individual result card from the engine's structured result. */
export function renderResult(result) {
  const article = element('article', 'result-item');
  article.dataset.status = result.status;
  article.dataset.line = String(result.lineNumber);
  const header = element('div', 'result-header');
  const identity = element('div', 'result-identity');
  const meta = element('div', 'result-line');
  const entity = result.decoded?.entityType ??
    (result.identifierType === 'UNKNOWN' ? 'Unrecognised identifier' : result.identifierType + ' candidate');
  meta.append(element('span', null, 'Line ' + result.lineNumber), element('span', null, '·'), element('span', null, entity));
  if (result.duplicateOf !== null) {
    meta.append(element('span', 'duplicate-tag', 'Duplicate of line ' + result.duplicateOf));
  }
  identity.append(meta, element('h3', 'result-id', previewIdentifier(result.normalizedInput, 160)));
  header.append(identity, statusBadge(result.status));
  article.append(header);
  if (result.normalizationApplied.length) {
    const labels = result.normalizationApplied.map(op => op === 'trimmed' ? 'surrounding spaces removed' : 'converted to uppercase');
    article.append(element('p', 'normalization', 'Normalised: ' + labels.join(', ') + '.'));
  }
  if (result.decoded) article.append(decodedFields(result));
  if (result.errors.length || result.warnings.length) article.append(diagnosticList(result));
  if (result.suggestedCorrections.length) {
    const suggestion = element('div', 'suggestions');
    suggestion.append(document.createTextNode('Suggested correction: '),
      element('code', null, result.suggestedCorrections.join(', ')));
    article.append(suggestion);
  }
  article.append(detailsBlock(result));
  return article;
}

function stateMessage(title, description, { illustration = false } = {}) {
  const message = element('div', 'state-message');
  if (illustration) {
    const diagram = element('div', 'empty-illustration');
    diagram.setAttribute('aria-hidden', 'true');
    for (const value of ['L', '17110', 'MH', '1973', 'PLC', '019786']) diagram.append(element('span', null, value));
    message.append(diagram);
  }
  message.append(element('h3', null, title), element('p', null, description));
  return message;
}

/** View updates never validate or reinterpret identifier rules. */
export function renderView(dom, batch, filter, page, pageSize) {
  const summary = batch?.summary;
  for (const key of ['valid', 'review', 'invalid']) dom.counts[key].textContent = (summary?.[key] ?? 0).toLocaleString('en-IN');
  dom.counts.total.textContent = (summary?.processed ?? 0).toLocaleString('en-IN');
  dom.duplicateCount.hidden = !(summary?.duplicates > 0);
  if (summary?.duplicates) dom.duplicateCount.textContent = summary.duplicates.toLocaleString('en-IN') + (summary.duplicates === 1 ? ' duplicate' : ' duplicates');

  for (const button of dom.filters) button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
  dom.toolbar.hidden = true;
  dom.pagination.hidden = true;

  if (!batch || (!batch.batchError && !batch.results.length)) {
    dom.subtitle.textContent = 'Check a list to see its decoded fields.';
    dom.list.replaceChildren(stateMessage('Ready to check', 'Paste identifiers into the input box or load the examples, then select Check identifiers.', { illustration: true }));
    return 1;
  }
  if (batch.batchError) {
    dom.subtitle.textContent = 'No identifiers were checked.';
    dom.list.replaceChildren(stateMessage(batch.batchError.code === 'INPUT_TOO_LONG' ? 'Text limit exceeded' : 'Batch limit exceeded', batch.batchError.message));
    return 1;
  }

  const total = batch.results.length;
  dom.subtitle.textContent = total.toLocaleString('en-IN') + (total === 1 ? ' identifier checked.' : ' identifiers checked.');
  dom.toolbar.hidden = false;
  const filtered = filter === 'all' ? batch.results : batch.results.filter(result => result.status === filter);
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(Math.max(1, page), pages);
  const start = (current - 1) * pageSize;
  const end = Math.min(start + pageSize, filtered.length);
  dom.range.textContent = filtered.length ? 'Showing ' + (start + 1) + '–' + end + ' of ' + filtered.length.toLocaleString('en-IN') : '0 matching results';
  if (!filtered.length) {
    dom.list.replaceChildren(stateMessage('No matching results', 'Select another filter to view the identifiers.'));
    return 1;
  }

  // Render one page instead of creating thousands of cards at once.
  const fragment = document.createDocumentFragment();
  for (const result of filtered.slice(start, end)) fragment.append(renderResult(result));
  dom.list.replaceChildren(fragment);
  if (pages > 1) {
    dom.pagination.hidden = false;
    dom.previous.disabled = current === 1;
    dom.next.disabled = current === pages;
    dom.pageLabel.textContent = 'Page ' + current + ' of ' + pages;
  }
  return current;
}
