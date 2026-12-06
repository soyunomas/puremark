const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const esbuild = require('esbuild');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'puremark-benchmark-'));
try {
 const entry = path.join(temp, 'renderer.cjs');
 esbuild.buildSync({entryPoints:['src/markdown.ts'],outfile:entry,bundle:true,platform:'node',format:'cjs',logLevel:'error'});
 const {renderMarkdown}=require(entry);
 const snippet='## Ejemplo\n\n```\nfunction saludar(nombre) {\n  console.log("Hola", nombre);\n  return nombre.trim();\n}\n```\n\n';
 const paragraph='## Sección de prueba\n\nTexto de ejemplo con **negrita**, una [referencia](https://example.invalid) y suficiente contenido para medir la carga completa.\n\n- Primero\n- Segundo\n\n';
 for(const [name,source] of Object.entries({unlabelled500:snippet.repeat(500),labelled500:snippet.replace('```\n','```javascript\n').repeat(500),prose5MiB:paragraph.repeat(Math.ceil(5242880/Buffer.byteLength(paragraph)))})) {
  const times=[];
  for(let i=0;i<3;i++){const start=performance.now();renderMarkdown(source,'/lab/benchmark.md');times.push(+(performance.now()-start).toFixed(2));}
  console.log(JSON.stringify({name,bytes:Buffer.byteLength(source),parseAndHighlightMs:times}));
 }
} finally {fs.rmSync(temp,{recursive:true,force:true});}
