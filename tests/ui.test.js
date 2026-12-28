// Stage 3: dependency-free UI contract tests with a deliberately tiny DOM double.
// These exercise the real renderer and event handlers, not CSS or browser layout.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { checkIdentifiers } from '../js/engine.js';
import { renderResult } from '../js/renderer.js';

class NodeDouble {
  constructor(tag) {
    this.tagName = tag;
    this.children = [];
    this.attributes = {};
    this.dataset = {};
    this.className = '';
    this.value = '';
    this.hidden = false;
    this.disabled = false;
    this.events = new Map();
    this.ownText = '';
    this.classList = {
      toggle: (name, active) => {
        const classes = new Set(this.className.split(' ').filter(Boolean));
        if (active) classes.add(name); else classes.delete(name);
        this.className = [...classes].join(' ');
      }
    };
  }
  set textContent(value) { this.ownText = String(value); this.children = []; }
  get textContent() { return this.ownText + this.children.map(n => n.textContent).join(''); }
  set innerHTML(_) { throw new Error('Unsafe HTML write not allowed'); }
  append(...nodes) {
    for (const node of nodes) {
      if (node.tagName === '#fragment') this.append(...node.children);
      else this.children.push(node);
    }
  }
  replaceChildren(...nodes) { this.ownText = ''; this.children = []; this.append(...nodes); }
  setAttribute(key, value) { this.attributes[key] = String(value); }
  addEventListener(name, fn) {
    const existing = this.events.get(name) || [];
    existing.push(fn);
    this.events.set(name, existing);
  }
  emit(name, extra = {}) {
    const event = { preventDefault() {}, ...extra };
    for (const callback of this.events.get(name) || []) callback(event);
  }
  focus() { this.focused = true; }
  scrollIntoView() { this.scrolled = true; }
}

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
const items = Object.fromEntries(ids.map(id => [id, new NodeDouble('div')]));
const filterButtons = ['all', 'valid', 'review', 'invalid'].map(filter => {
  const node = new NodeDouble('button');
  node.dataset.filter = filter;
  return node;
});
globalThis.document = {
  getElementById: id => items[id] ?? null,
  querySelectorAll: selector => {
    assert.equal(selector, '[data-filter]');
    return filterButtons;
  },
  createElement: tag => new NodeDouble(tag),
  createTextNode: text => {
    const node = new NodeDouble('#text'); node.textContent = text; return node;
  },
  createDocumentFragment: () => new NodeDouble('#fragment')
};
globalThis.window = { matchMedia: () => ({ matches: false }) };
await import('../js/main.js');

const item = id => items[id];
const click = id => item(id).emit('click');
const type = value => { item('identifiers').value = value; item('identifiers').emit('input'); };
const submit = () => item('checker-form').emit('submit');
const cards = () => item('results-list').children.filter(n => n.tagName === 'article');

test('markup IDs are unique and the interface starts empty', () => {
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(item('total-count').textContent, '0');
  assert.match(item('results-list').textContent, /Ready to check/);
  assert.equal(item('results-toolbar').hidden, true);
});
test('load examples, check and render real results with complete counts', () => {
  click('examples-button');
  assert.equal(item('input-count').textContent, '6 identifiers');
  submit();
  assert.deepEqual(['total-count','valid-count','review-count','invalid-count'].map(id => item(id).textContent), ['6','4','1','1']);
  assert.equal(cards().length, 6);
  assert.match(cards()[0].textContent, /Maharashtra/);
  assert.match(cards()[2].textContent, /Not encoded/);
  assert.match(cards()[5].textContent, /Suggested correction: AAA-1234/);
});
test('all filter buttons work and retain summary counts', () => {
  for (const [filter, n] of [['valid',4], ['review',1], ['invalid',1], ['all',6]]) {
    const button = filterButtons.find(b => b.dataset.filter === filter);
    button.emit('click');
    assert.equal(button.attributes['aria-pressed'], 'true');
    assert.equal(cards().length, n);
    assert.equal(item('total-count').textContent, '6');
    if (filter !== 'all') assert.ok(cards().every(c => c.dataset.status === filter));
  }
});
test('editing data marks results stale, checking again refreshes, empty clear works', () => {
  type('AAA-1234');
  assert.equal(item('stale-notice').hidden, false);
  submit();
  assert.equal(item('stale-notice').hidden, true);
  assert.equal(item('total-count').textContent, '1');
  click('clear-button');
  assert.equal(item('identifiers').value, '');
  assert.equal(item('total-count').textContent, '0');
  assert.match(item('results-list').textContent, /Ready to check/);
  submit();
  assert.match(item('input-error').textContent, /at least one/);
  assert.equal(item('identifiers').attributes['aria-invalid'], 'true');
});
test('pagination renders at most ten results, with stable order and page controls', () => {
  type(Array.from({length: 23}, (_, i) => 'AAA-' + String(i).padStart(4,'0')).join('\n'));
  submit();
  assert.equal(cards().length, 10);
  assert.equal(item('previous-page').disabled, true);
  click('next-page');
  assert.equal(item('page-label').textContent, 'Page 2 of 3');
  assert.equal(cards()[0].dataset.line, '11');
  click('next-page');
  assert.equal(cards().length, 3);
  assert.equal(item('next-page').disabled, true);
  click('previous-page');
  assert.equal(cards().length, 10);
});
test('5,000 inputs are paginated; 5,001 show an explicit error and no results', () => {
  type(Array(5000).fill('AAA-1234').join('\n'));
  submit();
  assert.equal(item('valid-count').textContent, '5,000');
  assert.equal(item('page-label').textContent, 'Page 1 of 500');
  assert.equal(cards().length, 10);
  assert.match(item('duplicate-count').textContent, /4,999 duplicates/);
  type(Array(5001).fill('AAA-1234').join('\n'));
  assert.equal(item('input-error').hidden, false);
  submit();
  assert.equal(cards().length, 0);
  assert.match(item('results-list').textContent, /Batch limit exceeded/);
  assert.match(item('results-subtitle').textContent, /No identifiers were checked/);
});
test('malicious identifier is inserted as inert text and never through innerHTML', () => {
  const payload = '<img src=x onerror=alert(1)>';
  const result = checkIdentifiers(payload).results[0];
  const rendered = renderResult(result);
  assert.match(rendered.textContent, /<img src=x onerror=alert\(1\)>/);
  assert.equal(rendered.dataset.status, 'invalid');
});
test('LLPIN and invalid year show appropriate unavailable or invalid fields', () => {
  const results = checkIdentifiers('AAA-1234\nU12345MH9999PTC000001', { year: 2026 }).results;
  const llp = renderResult(results[0]).textContent;
  assert.match(llp, /Listing statusNot applicable/);
  assert.match(llp, /Incorporation yearNot encoded/);
  const year = renderResult(results[1]).textContent;
  assert.match(year, /9999 \(invalid\)/);
});
test('zero-match filter displays a helpful state and retains counts', () => {
  type('AAA-1234');
  submit();
  filterButtons.find(b => b.dataset.filter === 'review').emit('click');
  assert.match(item('results-list').textContent, /No matching results/);
  assert.equal(item('valid-count').textContent, '1');
});
test('overlong text is rejected on input and submit without reporting a false zero count', () => {
  type('A'.repeat(500001));
  assert.equal(item('input-count').textContent, 'Text limit exceeded');
  assert.match(item('input-error').textContent, /500,000 characters/);
  submit();
  assert.match(item('results-list').textContent, /Text limit exceeded/);
  assert.equal(item('total-count').textContent, '0');
  assert.equal(cards().length, 0);
});
test('long line render is bounded but original is retained by the engine', () => {
  const input='A' + ' '.repeat(10000) + 'B';
  const result=checkIdentifiers(input).results[0];
  assert.equal(result.originalInput,input);
  const rendered=renderResult(result).textContent;
  assert.ok(rendered.length<5000);
  assert.match(rendered,/Preview only/);
});
test('keyboard shortcut checks current input', () => {
  type('AAA-1234');
  item('identifiers').emit('keydown',{ ctrlKey:true,key:'Enter'});
  assert.equal(item('valid-count').textContent, '1');
  assert.match(item('announcement').textContent,/1 checked/);
});
test('mobile submit moves focus and scrolls toward results in controller', () => {
  globalThis.window.matchMedia=()=>({matches:true});
  type('AAA-1234');
  submit();
  assert.equal(item('results-title').focused,true);
  assert.equal(item('results').scrolled,true);
  globalThis.window.matchMedia=()=>({matches:false});
});
