export interface MarkdownRequest { id: number; source: string; path: string }
export interface MarkdownResponse { id: number; html?: string; error?: string }
export interface MarkdownWorker {
  onmessage: ((event: MessageEvent<MarkdownResponse>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
  postMessage(message: MarkdownRequest): void;
  terminate(): void;
}

export function createMarkdownClient(
  createWorker: () => MarkdownWorker,
  fallback: (source: string, path: string) => Promise<string>,
) {
  let worker: MarkdownWorker | undefined;
  let unavailable = false;
  let nextId = 0;
  const pending = new Map<number, { resolve: (html: string) => void; reject: (error: Error) => void }>();
  function disableWorker() {
    unavailable = true;
    worker?.terminate();
    worker = undefined;
    for (const task of pending.values()) task.reject(new Error('Markdown worker unavailable'));
    pending.clear();
  }
  return async (source: string, path: string): Promise<string> => {
    if (unavailable) return fallback(source, path);
    try {
      if (!worker) {
        worker = createWorker();
        worker.onmessage = ({ data }) => {
          const task = pending.get(data.id);
          if (!task) return;
          pending.delete(data.id);
          if (typeof data.html === 'string') task.resolve(data.html);
          else task.reject(new Error(data.error || 'Invalid Markdown response'));
        };
        worker.onerror = (event) => { event.preventDefault?.(); disableWorker(); };
      }
      const id = ++nextId;
      return await new Promise<string>((resolve, reject) => {
        pending.set(id, { resolve, reject });
        try { worker!.postMessage({ id, source, path }); }
        catch { disableWorker(); }
      });
    } catch {
      // Some WebKitGTK configurations do not allow workers for custom URL schemes.
      // Keep the application functional; the fallback is loaded after shell mount.
      if (!worker) unavailable = true;
      return fallback(source, path);
    }
  };
}

export const renderMarkdownAsync = createMarkdownClient(
  () => new Worker(new URL('./markdown.worker.ts', import.meta.url), { type: 'module' }),
  async (source, path) => {
    await new Promise<void>(resolve => setTimeout(resolve, 0));
    const { renderMarkdown } = await import('./markdown');
    return renderMarkdown(source, path);
  },
);
