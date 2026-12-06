const esbuild = require('esbuild');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const output = fs.mkdtempSync(path.join(os.tmpdir(), 'puremark-tests-'));
(async () => {
 try {
  const files = fs.readdirSync('tests').filter(name => name.endsWith('.test.ts'));
  const workerFile = path.join(output,'markdown-worker.cjs');
  await esbuild.build({entryPoints:['src/markdown.worker.ts'],outfile:workerFile,bundle:true,platform:'node',format:'cjs',logLevel:'error',banner:{js:'const {parentPort}=require("node:worker_threads"); globalThis.self={postMessage:message=>parentPort.postMessage(message)}; parentPort.on("message",data=>globalThis.self.onmessage({data}));'}});
  await esbuild.build({entryPoints:files.map(name => path.join('tests', name)),outdir:output,bundle:true,platform:'node',format:'cjs',logLevel:'error'});
  for (const name of files) {
   const result = spawnSync(process.execPath, [path.join(output,name.replace(/\.ts$/,'.js'))], {stdio:'inherit',env:{...process.env,PUREMARK_TEST_WORKER:workerFile}});
   if (result.status !== 0) process.exitCode = result.status ?? 1;
  }
 } finally { fs.rmSync(output, {recursive:true,force:true}); }
})().catch(error => { console.error(error); process.exitCode = 1; });
