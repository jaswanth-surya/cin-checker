// OPTIONAL real-browser QA. Run from the project folder after installing Playwright
// and its Chromium browser. This is not a production dependency.
// npm install --no-save --package-lock=false playwright
// npx playwright install chromium
// node qa/browser-checks.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

let chromium;
try { ({chromium}=await import('playwright')); } catch {
  console.error('Optional QA dependency missing. Install Playwright and Chromium as described in QA-REPORT.md.');
  process.exit(1);
}
const log=[];
const record=(name,details={})=>{log.push({name,status:'pass',...details});console.log('PASS',name,JSON.stringify(details));};
const outDir=new URL('./browser-results/',import.meta.url);
await mkdir(outDir,{recursive:true});
const server=spawn(process.execPath,[fileURLToPath(new URL('../serve.js',import.meta.url))],{env:{...process.env,PORT:'0'},stdio:['ignore','pipe','pipe']});
let browser;
try {
  const url=await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error('Local server timeout')),5000);
    server.stdout.once('data',chunk=>{clearTimeout(timer);const m=String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/);m?resolve(m[0]):reject(new Error(String(chunk)))});
    server.once('error',e=>{clearTimeout(timer);reject(e)});
    server.once('exit',code=>{clearTimeout(timer);reject(new Error('Server exited '+code))});
  });
  browser=await chromium.launch({headless:true});
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  const pageErrors=[], externalRequests=[], consoleErrors=[];
  page.on('pageerror',e=>pageErrors.push(e.message));
  page.on('console',msg=>{if(msg.type()==='error')consoleErrors.push(msg.text())});
  page.on('request',req=>{if(/^https?:/.test(req.url())&&!req.url().startsWith(url+'/'))externalRequests.push(req.url())});
  await page.goto(url);
  await page.getByText('Ready to check',{exact:true}).waitFor();
  await page.evaluate(()=>document.fonts.ready);
  await page.screenshot({path:fileURLToPath(new URL('desktop-empty.png',outDir))});
  record('Empty state and local fonts loaded');
  const input=page.getByLabel('CIN or LLPIN list');
  await page.getByRole('button',{name:'Check identifiers'}).click();
  assert.match(await page.locator('#input-error').innerText(),/at least one/);
  await page.getByRole('button',{name:'Load examples'}).click();
  assert.match(await page.locator('#input-count').innerText(),/6 identifiers/);
  await input.press('Control+Enter');
  await page.locator('.result-item').first().waitFor();
  const counts=await page.locator('.metric dd').allTextContents();
  assert.deepEqual(counts,['6','4','1','1']);
  assert.equal(await page.locator('.result-item').count(),6);
  await page.screenshot({path:fileURLToPath(new URL('desktop-results.png',outDir))});
  record('Examples, live count, keyboard submission and result summary');
  await page.locator('.result-item').first().getByText('Identifier breakdown',{exact:true}).click();
  assert.equal(await page.locator('.result-item').first().locator('details').getAttribute('open'),'');
  assert.equal(await page.locator('.result-item').first().locator('.segment').count(),6);
  for(const [filter,count] of [['Valid',4],['Review',1],['Invalid',1],['All',6]]){
    const button=page.getByRole('button',{name:filter,exact:true});
    await button.click();
    assert.equal(await button.getAttribute('aria-pressed'),'true');
    assert.equal(await page.locator('.result-item').count(),count);
  }
  record('Expandable CIN fields and result filters');
  await input.fill('AAA-1234\nAAA1234\naaa-1234');
  assert.equal(await page.locator('#stale-notice').isVisible(),true);
  await page.getByRole('button',{name:'Check identifiers'}).click();
  assert.match(await page.locator('#duplicate-count').innerText(),/1 duplicate/);
  assert.match(await page.locator('.result-item').nth(0).innerText(),/Not encoded/);
  assert.match(await page.locator('.result-item').nth(1).innerText(),/AAA-1234/);
  assert.equal(await page.locator('#stale-notice').isVisible(),false);
  record('Stale state, LLP fields, correction suggestion and duplicate detection');
  // Resize actual browser and check document reflow before/after expansion.
  for(const width of [320,360,390,768,1024,1440]){
    await page.setViewportSize({width,height:900});
    await page.getByRole('button',{name:'Load examples'}).click();
    await page.getByRole('button',{name:'Check identifiers'}).click();
    const first=page.locator('.result-item').first();
    await first.getByText('Identifier breakdown',{exact:true}).click();
    const layout=await page.evaluate(()=>{
      const input=document.querySelector('.input-panel').getBoundingClientRect();
      const results=document.querySelector('.results-column').getBoundingClientRect();
      const guide=document.querySelector('.format-guide').getBoundingClientRect();
      return {viewport:innerWidth, scrollWidth:document.documentElement.scrollWidth, inputTop:input.top, inputBottom:input.bottom, resultsTop:results.top, resultsBottom:results.bottom, guideTop:guide.top};
    });
    assert.ok(layout.scrollWidth<=width+1,JSON.stringify(layout));
    if(width<=760){assert.ok(layout.resultsTop>=layout.inputBottom-1);assert.ok(layout.guideTop>=layout.resultsBottom-1);}
    await page.locator('#results-title').scrollIntoViewIfNeeded();
    if(width===320||width===390||width===1440) await page.screenshot({path:fileURLToPath(new URL('results-'+width+'.png',outDir))});
    record('Responsive layout '+width+'px',layout);
  }
  await page.setViewportSize({width:320,height:800});
  await input.fill('AAA-1234');
  await page.getByRole('button',{name:'Check identifiers'}).click();
  assert.equal(await page.evaluate(()=>document.activeElement.id),'results-title');
  record('Mobile results focus');
  await page.setViewportSize({width:1440,height:900});
  await input.fill('<img src="qa-nonexistent" onerror="window.__qaInjected=true">\n<script>window.__qaInjected=true</script>');
  await page.getByRole('button',{name:'Check identifiers'}).click();
  assert.equal(await page.locator('#results-list img,#results-list script').count(),0);
  assert.equal(await page.evaluate(()=>Boolean(window.__qaInjected)),false);
  assert.match(await page.locator('#results-list').textContent(),/<IMG/);
  record('Adversarial markup displayed as text, no injected elements');
  const many=Array.from({length:5000},(_,i)=>'U62013MH2023PTC'+String(i+1).padStart(6,'0')).join('\n');
  const fillBulk = async value => input.evaluate((el, text) => { el.value = text; el.dispatchEvent(new Event("input", { bubbles: true })); }, value); await fillBulk(many);
  const start=performance.now();
  await page.getByRole('button',{name:'Check identifiers'}).click();
  await page.getByText('Page 1 of 500',{exact:true}).waitFor();
  assert.equal(await page.locator('.result-item').count(),10);
  const responseMs=performance.now()-start;
  await page.getByRole('button',{name:'Next results page'}).click();
  assert.match(await page.locator('#page-label').innerText(),/Page 2 of 500/);
  assert.equal(await page.locator('.result-item').first().getAttribute('data-line'),'11');
  await page.getByRole('button',{name:'Previous results page'}).click();
  assert.match(await page.locator('#page-label').innerText(),/Page 1 of 500/);
  record('5,000 identifier rendering, navigation and observable latency',{responseMs:Math.round(responseMs)});
  await fillBulk(many+'\nAAA-1234');
  await page.getByRole('button',{name:'Check identifiers'}).click();
  assert.equal(await page.getByText('Batch limit exceeded',{exact:true}).isVisible(),true);
  await fillBulk('A'.repeat(500001));
  await page.getByRole('button',{name:'Check identifiers'}).click();
  assert.equal(await page.locator('#input-error').isVisible(),true);
  await page.getByRole('button',{name:'Clear',exact:true}).click();
  assert.equal(await input.inputValue(),'');
  assert.equal(await page.locator('#total-count').innerText(),'0');
  record('Oversized text/line limits and clear');
  assert.deepEqual(pageErrors,[]);
  assert.deepEqual(externalRequests,[]);
  assert.deepEqual(consoleErrors,[]);
  record('No page errors, console errors or external network requests');
  console.log('All browser checks passed.');
} catch(error) {
  log.push({name:'Browser checks',status:'fail',error:String(error)});
  console.error(error);
  process.exitCode=1;
} finally {
  await browser?.close();
  server.kill();
  await writeFile(new URL('browser-results.json',outDir),JSON.stringify(log,null,2));
}

