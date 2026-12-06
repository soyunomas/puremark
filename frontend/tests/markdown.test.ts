import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import hljs from 'highlight.js';
import { renderMarkdown } from '../src/markdown';

test('many short unlabelled blocks have a document-wide autodetection budget', () => {
 const original = hljs.highlightAuto;
 let calls = 0;
 hljs.highlightAuto = ((...args: Parameters<typeof original>) => { calls++; return original(...args); }) as typeof original;
 try {
  const html = renderMarkdown('```\nconsole.log("hello");\n```\n\n'.repeat(100), '/lab/test.md');
  assert.equal((html.match(/<pre>/g) ?? []).length,100);
  assert.ok(calls <= 4, `autodetection ran ${calls} times; expected at most 4`);
  assert.equal((html.match(/hello/g) ?? []).length,100);
 } finally { hljs.highlightAuto = original; }
});

test('huge labelled blocks remain complete and escaped without expensive highlighting', () => {
 const original = hljs.highlight;
 let calls = 0;
 hljs.highlight = ((...args: Parameters<typeof original>) => { calls++; return (original as any)(...args); }) as typeof original;
 const source = '<script>alert("unsafe")</script>\n'.repeat(1000);
 try {
  const html = renderMarkdown('```javascript\n'+source+'```', '/lab/test.md');
  assert.equal(calls,0);
  assert.ok(html.includes('&lt;script&gt;'));
  assert.equal((html.match(/unsafe/g) ?? []).length,1000);
  assert.ok(!html.includes('<script>'));
 } finally { hljs.highlight = original; }
});

test('explicit language names can include code fence metadata', () => {
 const html = renderMarkdown('```javascript title="example"\nconst answer = 42;\n```', '/lab/test.md');
 assert.ok(html.includes('hljs-keyword'));
 assert.ok(html.includes('language-javascript'));
});

test('an explicit unsupported language does not trigger guessing', () => {
 const original = hljs.highlightAuto;
 let calls=0;
 hljs.highlightAuto = ((...args: Parameters<typeof original>) => { calls++; return original(...args); }) as typeof original;
 try { const html=renderMarkdown('```unknown-language\n<a>&example</a>\n```','/lab/test.md'); assert.equal(calls,0); assert.ok(html.includes('&lt;a&gt;&amp;example&lt;/a&gt;')); }
 finally { hljs.highlightAuto = original; }
});

test('image resolution uses the document path, never another active tab', () => {
 const source='![example](./image.png)';
 const first=renderMarkdown(source,'/first/report.md');
 const second=renderMarkdown(source,'/second/report.md');
 assert.ok(first.includes('/__local/?p=%2Ffirst%2Fimage.png'));
 assert.ok(second.includes('/__local/?p=%2Fsecond%2Fimage.png'));
 assert.ok(renderMarkdown('![remote](https://example.invalid/a.png)','/first/report.md').includes('https://example.invalid/a.png'));
 assert.ok(renderMarkdown(source,'untitled:1').includes('src="./image.png"'));
});
