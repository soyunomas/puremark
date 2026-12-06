import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { createProseCache } from '../src/prose-cache';

function deferred<T>() { let resolve!: (value:T)=>void;let reject!: (error:Error)=>void;const promise=new Promise<T>((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject}; }

test('deduplicates work and sanitizes before caching', async () => {
 let renders=0,sanitizes=0;const work=deferred<string>();
 const cache=createProseCache(async()=>{renders++;return work.promise;},html=>{sanitizes++;return html.replace('<script>bad()</script>','');});
 const doc={path:'/test.md',rawContent:'source'};
 const first=cache.get(doc),second=cache.get(doc);
 assert.equal(cache.peek(doc),undefined);assert.equal(renders,1);
 work.resolve('<p>ok</p><script>bad()</script>');
 const [a,b]=await Promise.all([first,second]);assert.equal(a.html,'<p>ok</p>');assert.equal(a,b);assert.equal(sanitizes,1);
 assert.equal((await cache.get(doc)).html,a.html);assert.equal(renders,1);
});

test('a stale response cannot overwrite a newer document revision', async () => {
 const old=deferred<string>(),fresh=deferred<string>();
 const cache=createProseCache((src)=>src==='old'?old.promise:fresh.promise,html=>html);
 const doc={path:'/test.md',rawContent:'old'};
 const oldResult=cache.get(doc);doc.rawContent='new';const newResult=cache.get(doc);
 fresh.resolve('<p>new</p>');await newResult;old.resolve('<p>old</p>');await oldResult;
 assert.equal(cache.peek(doc)?.source,'new');assert.equal(cache.peek(doc)?.html,'<p>new</p>');
});

test('failed renders can be retried', async () => {
 let attempts=0;
 const cache=createProseCache(async()=>{if(attempts++===0)throw new Error('test failure');return '<p>retry</p>';},html=>html);
 const doc={path:'/test.md',rawContent:'source'};
 await assert.rejects(cache.get(doc));assert.equal(cache.peek(doc),undefined);
 assert.equal((await cache.get(doc)).html,'<p>retry</p>');
});

test('saving under a different directory invalidates relative images', async () => {
 let renders=0;
 const cache=createProseCache(async(_source,path)=>{renders++;return path;},html=>html);
 const doc={path:'/first/a.md',rawContent:'![image](image.png)'};
 await cache.get(doc);doc.path='/second/a.md';assert.equal(cache.peek(doc),undefined);
 assert.equal((await cache.get(doc)).html,'/second/a.md');assert.equal(renders,2);
});
