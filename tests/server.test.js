import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, copyFile, mkdir, writeFile, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import http from 'node:http';

async function startServer(script) {
  const child = spawn(process.execPath, [script], { env:{...process.env,PORT:'0'}, stdio:['ignore','pipe','pipe'] });
  const url=await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error('Server start timeout')),5000);
    child.stdout.once('data', chunk=>{
      clearTimeout(timer);
      const match=String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/);
      if(match) resolve(match[0]); else reject(new Error(String(chunk)));
    });
    child.once('error',e=>{clearTimeout(timer);reject(e)});
    child.once('exit',code=>{clearTimeout(timer);reject(new Error('Server exited '+code))});
  });
  return {url,child};
}

test('HTTP server: serves public assets and HEAD; blocks nonpublic files, traversal, arbitrary Host and POST',async()=>{
  const {url,child}=await startServer(fileURLToPath(new URL('../serve.js',import.meta.url)));
  try{
    const root=await fetch(url);
    assert.equal(root.status,200);
    assert.match(root.headers.get('content-type'),/text\/html/);
    assert.equal(root.headers.get('x-content-type-options'),'nosniff');
    assert.equal(root.headers.get('x-frame-options'),'DENY');
    assert.match(root.headers.get('content-security-policy'),/connect-src 'none'/);
    assert.match(await root.text(),/CIN &amp; LLPIN checker/);
    for(const path of ['/css/styles.css','/js/main.js','/js/engine.js','/assets/plex-regular.ttf']) assert.equal((await fetch(url+path)).status,200,path);
    for(const path of ['/README.md','/.gitignore','/tests/ui.test.js','/serve.js','/package.json','/ai-chats/chat.md','/%2e%2e%2fREADME.md','/%00','/assets/../README.md']) assert.equal((await fetch(url+path)).status,404,path);
    const head=await fetch(url,{method:'HEAD'});
    assert.equal(head.status,200);
    assert.equal(await head.text(),'');
    assert.ok(Number(head.headers.get('content-length'))>0);
    const post=await fetch(url,{method:'POST',body:'SYNTHETIC_INPUT'});
    assert.equal(post.status,405);
    assert.equal(post.headers.get('allow'),'GET, HEAD');
    const badHost=await new Promise((resolve,reject)=>{
      http.get(url,{headers:{Host:'other-origin.invalid'}},r=>{r.resume();resolve(r.statusCode)}).on('error',reject);
    });
    assert.equal(badHost,403);
  }finally{child.kill();}
});
test('HTTP server rejects allowlisted asset symlink escaping the root',async()=>{
  const tmp=await mkdtemp(join(tmpdir(),'cin-qa-'));
  let child;
  try{
    const app=join(tmp,'app');
    await mkdir(join(app,'js'),{recursive:true});
    // Preserve ES-module resolution in the synthetic fixture.
    await writeFile(join(app,'package.json'),'{"type":"module"}');
    await copyFile(fileURLToPath(new URL('../serve.js',import.meta.url)),join(app,'serve.js'));
    await writeFile(join(tmp,'canary.txt'),'SYNTHETIC_QA_CANARY_ONLY');
    try { await symlink(join(tmp,'canary.txt'),join(app,'js','main.js')); }
    catch (error) { if (['EPERM','EACCES','ENOSYS'].includes(error.code)) { return; } throw error; }
    const s=await startServer(join(app,'serve.js'));child=s.child;
    const r=await fetch(s.url+'/js/main.js');
    assert.equal(r.status,403);
    assert.doesNotMatch(await r.text(),/SYNTHETIC_QA_CANARY_ONLY/);
  }finally{child?.kill();await rm(tmp,{recursive:true,force:true});}
});
