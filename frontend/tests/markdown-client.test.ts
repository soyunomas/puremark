import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { createMarkdownClient, MarkdownRequest, MarkdownResponse, MarkdownWorker } from '../src/markdown-client';

class FakeWorker implements MarkdownWorker {
 onmessage: ((event: MessageEvent<MarkdownResponse>)=>void)|null=null;
 onerror: ((event: ErrorEvent)=>void)|null=null;
 sent: MarkdownRequest[]=[];
 terminated=false;
 postMessage(request:MarkdownRequest){this.sent.push(request);}
 terminate(){this.terminated=true;}
 respond(data:MarkdownResponse){this.onmessage?.({data} as MessageEvent<MarkdownResponse>);}
}

test('out-of-order worker responses are routed to their original request', async()=>{
 const worker=new FakeWorker();
 const render=createMarkdownClient(()=>worker,async()=>{throw new Error('unexpected fallback');});
 const a=render('first','/first/a.md'),b=render('second','/second/a.md');
 worker.respond({id:worker.sent[1].id,html:'second HTML'});
 worker.respond({id:worker.sent[0].id,html:'first HTML'});
 assert.deepEqual(await Promise.all([a,b]),['first HTML','second HTML']);
});

test('worker startup denial falls back and does not retry the denied constructor',async()=>{
 let attempts=0;
 const render=createMarkdownClient(()=>{attempts++;throw new Error('SecurityError');},async(source,path)=>path+source);
 assert.equal(await render('one','/a.md'),'/a.mdone');
 assert.equal(await render('two','/b.md'),'/b.mdtwo');assert.equal(attempts,1);
});

test('a worker crash settles every pending render through the fallback',async()=>{
 const worker=new FakeWorker();const render=createMarkdownClient(()=>worker,async source=>'fallback '+source);
 const a=render('one','/a.md'),b=render('two','/b.md');
 worker.onerror?.({preventDefault(){}} as ErrorEvent);
 assert.deepEqual(await Promise.all([a,b]),['fallback one','fallback two']);assert.ok(worker.terminated);
});
