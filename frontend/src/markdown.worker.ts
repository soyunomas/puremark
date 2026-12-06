import { renderMarkdown } from './markdown';
import type { MarkdownRequest, MarkdownResponse } from './markdown-client';

const scope = self as unknown as {
  onmessage: (event: MessageEvent<MarkdownRequest>) => void;
  postMessage: (response: MarkdownResponse) => void;
};
scope.onmessage = ({ data }) => {
  try { scope.postMessage({ id: data.id, html: renderMarkdown(data.source, data.path) }); }
  catch (error) { scope.postMessage({ id: data.id, error: error instanceof Error ? error.message : String(error) }); }
};
