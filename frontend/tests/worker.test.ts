import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { Worker } from 'node:worker_threads';

test('the actual Markdown worker renders a large document while the caller remains responsive', {timeout:10000}, async()=>{
 const worker=new Worker(process.env.PUREMARK_TEST_WORKER!);
 let ticks=0;const ticker=setInterval(()=>ticks++,10);
 try {
  const response=new Promise<any>((resolve,reject)=>{worker.once('message',resolve);worker.once('error',reject);});
  worker.postMessage({id:42,path:'/lab/a.md',source:'```\nconsole.log("hello");\n```\n\n'.repeat(500)});
  const result=await response;
  assert.equal(result.id,42);assert.equal(result.error,undefined);
  assert.equal((result.html.match(/<pre>/g)??[]).length,500);
  assert.ok(ticks>0, 'the caller event loop should keep running');
 } finally {clearInterval(ticker);await worker.terminate();}
});
