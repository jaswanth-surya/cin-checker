import { checkIdentifiers } from './engine.js';
import { normalizeIdentifier, MAX_IDENTIFIERS, MAX_INPUT_LENGTH, INPUT_LENGTH_MESSAGE } from './parser.js';
import { renderView } from './renderer.js';

const $ = id => document.getElementById(id);
const dom = {
  form: $('checker-form'), input: $('identifiers'), inputCount: $('input-count'),
  inputError: $('input-error'), examples: $('examples-button'), clear: $('clear-button'),
  subtitle: $('results-subtitle'), duplicateCount: $('duplicate-count'),
  counts: { total: $('total-count'), valid: $('valid-count'), review: $('review-count'), invalid: $('invalid-count') },
  toolbar: $('results-toolbar'), filters: [...document.querySelectorAll('[data-filter]')],
  range: $('result-range'), list: $('results-list'), pagination: $('pagination'),
  previous: $('previous-page'), next: $('next-page'), pageLabel: $('page-label'),
  stale: $('stale-notice'), announcement: $('announcement')
};

const EXAMPLES = [
  'L17110MH1973PLC019786',
  'U62013MH2023PTC411571',
  'AAA-1234',
  'U12345TN2020OPC000001',
  'L17110ZZ1973PLC019786',
  'AAA1234'
].join('\n');
const PAGE_SIZE = 10;

let batch = null;
let filter = 'all';
let page = 1;
let lastCheckedInput = null;

function countIdentifiers(text) {
  let count = 0;
  for (const line of text.split(/\r\n|\n|\r/)) {
    if (normalizeIdentifier(line).normalizedInput !== '') count++;
  }
  return count;
}

function setInputError(message = '') {
  dom.inputError.hidden = !message;
  dom.inputError.textContent = message;
  dom.input.setAttribute('aria-invalid', String(Boolean(message)));
}

function updateInput() {
  const textTooLong = dom.input.value.length > MAX_INPUT_LENGTH;
  const count = textTooLong ? null : countIdentifiers(dom.input.value);
  dom.inputCount.textContent = textTooLong ? 'Text limit exceeded' : count.toLocaleString('en-IN') + (count === 1 ? ' identifier' : ' identifiers');
  const overLimit = textTooLong || count > MAX_IDENTIFIERS;
  dom.inputCount.classList.toggle('over-limit', overLimit);
  setInputError(textTooLong ? INPUT_LENGTH_MESSAGE : overLimit ? 'Maximum 5,000 identifiers per check. Remove some lines before checking.' : '');
  dom.stale.hidden = lastCheckedInput === null || lastCheckedInput === dom.input.value;
  return count;
}

function updateView() {
  page = renderView(dom, batch, filter, page, PAGE_SIZE);
}

function announce(text) {
  dom.announcement.textContent = text;
}

function runCheck() {
  const count = updateInput();
  filter = 'all';
  page = 1;
  lastCheckedInput = dom.input.value;
  batch = checkIdentifiers(dom.input.value);
  dom.stale.hidden = true;
  updateView();
  if (batch.batchError) {
    setInputError(batch.batchError.message);
    dom.input.focus();
    announce(batch.batchError.message);
  } else if (!count) {
    setInputError('Enter at least one CIN or LLPIN to check.');
    dom.input.focus();
    announce('No identifiers entered.');
  } else {
    const s = batch.summary;
    announce(s.processed + ' checked. ' + s.valid + ' valid, ' + s.review + ' need review, ' + s.invalid + ' invalid.');
    // On mobile the results are below the input; keep the user's scroll position
    // on desktop while bringing the output into view on smaller screens.
    if (window.matchMedia('(max-width: 760px)').matches) {
      $('results-title').focus({ preventScroll: true });
      $('results').scrollIntoView({ block: 'start', behavior: 'auto' });
    }
  }
}

dom.form.addEventListener('submit', event => {
  event.preventDefault();
  runCheck();
});
dom.input.addEventListener('input', updateInput);
dom.input.addEventListener('keydown', event => {
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
    event.preventDefault();
    runCheck();
  }
});
dom.examples.addEventListener('click', () => {
  dom.input.value = EXAMPLES;
  updateInput();
  dom.input.focus();
  announce('Six example identifiers loaded. Select Check identifiers to check them.');
});
dom.clear.addEventListener('click', () => {
  dom.input.value = '';
  batch = null;
  filter = 'all';
  page = 1;
  lastCheckedInput = null;
  updateInput();
  updateView();
  dom.input.focus();
  announce('Input and results cleared.');
});
for (const button of dom.filters) {
  button.addEventListener('click', () => {
    filter = button.dataset.filter;
    page = 1;
    updateView();
  });
}
function changePage(direction) {
  page += direction;
  updateView();
  dom.toolbar.scrollIntoView({ block: 'start', behavior: 'auto' });
  // The initiating pagination control may become disabled on the last/first page.
  // Focus an enabled filter control so keyboard users have a stable next step.
  dom.filters.find(button => button.dataset.filter === filter)?.focus({ preventScroll: true });
}
dom.previous.addEventListener('click', () => changePage(-1));
dom.next.addEventListener('click', () => changePage(1));

updateInput();
updateView();
