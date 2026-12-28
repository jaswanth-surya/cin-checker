import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { normalizeIdentifier, parseInput, MAX_INPUT_LENGTH } from '../js/parser.js';
import { checkIdentifiers } from '../js/engine.js';

test('long internal whitespace is retained and normalization completes within a generous 2-second budget', () => {
  const input = 'a' + ' '.repeat(100_000) + 'b';
  const start = performance.now();
  const result = normalizeIdentifier(input);
  assert.equal(result.normalizedInput, 'A' + ' '.repeat(100_000) + 'B');
  assert.ok(performance.now() - start < 2000);
});
test('text longer than 500,000 code units is rejected atomically', () => {
  const out = checkIdentifiers('X'.repeat(MAX_INPUT_LENGTH + 1));
  assert.equal(out.batchError.code, 'INPUT_TOO_LONG');
  assert.equal(out.summary.total, null);
  assert.equal(out.summary.processed, 0);
  assert.equal(out.results.length, 0);
});
test('text limit inclusive and blank input below cap handled safely', () => {
  const r = parseInput(' '.repeat(MAX_INPUT_LENGTH));
  assert.equal(r.total, 0);
  assert.equal(r.batchError, null);
});
test('5,000 canonical CINs with CRLF are within text budget', () => {
  const input = Array.from({length: 5000},(_,i) => 'U62013MH2023PTC'+String(i+1).padStart(6,'0')).join('\r\n');
  assert.ok(input.length < MAX_INPUT_LENGTH);
  const r = checkIdentifiers(input, { year: 2026 });
  assert.equal(r.summary.valid, 5000);
  assert.equal(r.summary.duplicates, 0);
});
test('Unicode edge and hidden characters are not silently normalized', () => {
  const ids=['\u200Baaa-1234','\u00A0aaa-1234','aaa-1234\uFEFF','AAA-١٢٣٤'];
  const r=checkIdentifiers(ids.join('\n'));
  assert.equal(r.summary.invalid,4);
  assert.ok(r.results.every(x => x.originalInput.length > 0));
});
test('mixed batch accounting and invariant holds across deterministic fuzz input', () => {
  let seed=1729;
  const next=()=> { seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed; };
  const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789- \t\u200B<>&';
  const lines=Array.from({length: 2000},()=>Array.from({length: 1+next()%36},()=>alphabet[next()%alphabet.length]).join(''));
  const r=checkIdentifiers(lines.join('\n'),{year:2026});
  const s=r.summary;
  assert.equal(s.processed,s.total);
  assert.equal(s.valid+s.review+s.invalid,s.processed);
  for(const result of r.results){
    assert.ok(['valid','review','invalid'].includes(result.status));
    assert.equal(result.registrationVerified,false);
    assert.equal(result.originalInput,lines[result.lineNumber-1]);
    if(result.status==='valid') assert.equal(result.structuralValid,true);
  }
});
test('mobile visual source order is input, results, guide and essential semantic labels exist',async()=>{
  const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
  assert.ok(html.indexOf('class="panel input-panel"')<html.indexOf('class="results-column"'));
  assert.ok(html.indexOf('class="results-column"')<html.indexOf('class="panel format-guide"'));
  assert.match(html,/label for="identifiers"/);
  assert.match(html,/id="identifiers"[^>]*aria-describedby="/);
  assert.match(html,/id="announcement"[^>]*role="status"/);
  assert.match(html,/id="input-error"[^>]*role="alert"/);
  assert.match(html,/name="viewport"/);
  assert.match(html,/id="main"[^>]*tabindex="-1"/);
});
test('static page blocks inline scripts, external API calls and forms through CSP', async()=>{
  const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
  assert.match(html,/http-equiv="Content-Security-Policy"/);
  assert.match(html,/script-src 'self'/);
  assert.match(html,/connect-src 'none'/);
  assert.match(html,/form-action 'none'/);
  assert.doesNotMatch(html,/unsafe-inline|unsafe-eval/);
  for(const link of html.matchAll(/<a[^>]*target="_blank"[^>]*>/g)) assert.match(link[0],/rel="noopener noreferrer"/);
});
test('key text and focus contrast colors meet calculated contrast thresholds',async()=>{
  const css=await readFile(new URL('../css/styles.css',import.meta.url),'utf8');
  function variable(key){
    const match=css.match(new RegExp('--'+key+':(#(?:[0-9a-f]{6}|[0-9a-f]{3}))(?![0-9a-f])','i'));
    assert.ok(match,key);return match[1].length===4 ? "#"+[...match[1].slice(1)].map(x=>x+x).join("") : match[1];
  }
  function luminance(hex){
    const [r,g,b]=hex.slice(1).match(/.{2}/g).map(x=>parseInt(x,16)/255).map(x=>x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4);
    return .2126*r+.7152*g+.0722*b;
  }
  function contrast(a,b){const p=luminance(a),q=luminance(b);return (Math.max(p,q)+.05)/(Math.min(p,q)+.05);}
  for(const [fg,bg] of [['ink','surface'],['muted','surface'],['muted','canvas'],['green','green-bg'],['amber','amber-bg'],['red','red-bg']]){
    assert.ok(contrast(variable(fg),variable(bg))>=4.5,fg+' on '+bg);
  }
  const placeholder=css.match(/textarea::placeholder\{color:(#[0-9a-f]{6})/i)[1];
  assert.ok(contrast(placeholder,'#fafbfe')>=4.5);
  assert.ok(contrast('#ffffff',variable('accent'))>=4.5);
  assert.ok(contrast('#3466c4','#ffffff')>=3);
});
