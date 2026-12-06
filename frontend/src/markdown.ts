import { Marked, Renderer } from 'marked';
import hljs from 'highlight.js';

// Bound optional work across the whole document, not just each code fence.
const MAX_AUTO_BLOCKS = 4;
const MAX_AUTO_CHARS = 4000;
const MAX_HIGHLIGHT_CHARS = 20000;

function escapeHTML(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function imageHref(href: string, documentPath: string): string {
  if (!href || /^(https?:|data:|blob:)/i.test(href) || /^\/__local\//.test(href)) return href;
  let absolute = href;
  if (href.startsWith('file://')) {
    try { absolute = decodeURIComponent(href.slice(7)); } catch { return href; }
  } else if (!href.startsWith('/')) {
    if (documentPath.startsWith('untitled:')) return href;
    absolute = documentPath.replace(/[^/\\]+$/, '') + href.replace(/^\.\//, '');
  }
  return '/__local/?p=' + encodeURIComponent(absolute);
}

// This returns untrusted HTML. The caller must sanitize it before using the DOM
// or exporting it. No DOM APIs are used here, so it can also run in a worker.
export function renderMarkdown(source: string, documentPath: string): string {
  const renderer = new Renderer();
  let autoBlocks = 0;
  let autoChars = 0;
  renderer.image = ({ href, text, title }) => {
    const titleAttr = title ? ` title="${escapeHTML(title)}"` : '';
    return `<img src="${escapeHTML(imageHref(href, documentPath))}" alt="${escapeHTML(text)}"${titleAttr} loading="lazy" decoding="async">`;
  };
  renderer.code = ({ text, lang }) => {
    const language = lang?.trim().split(/\s+/, 1)[0].toLowerCase();
    let html = escapeHTML(text);
    if (text.length <= MAX_HIGHLIGHT_CHARS) {
      if (language && hljs.getLanguage(language)) {
        html = hljs.highlight(text, { language }).value;
      } else if (!language && text.length < 2000 && autoBlocks < MAX_AUTO_BLOCKS && autoChars + text.length <= MAX_AUTO_CHARS) {
        autoBlocks++;
        autoChars += text.length;
        html = hljs.highlightAuto(text).value;
      }
    }
    return `<pre><code class="hljs${language ? ` language-${escapeHTML(language)}` : ''}">${html}</code></pre>`;
  };
  return new Marked({ gfm: true, breaks: true, renderer }).parse(source) as string;
}
