export interface ProseDocument { path: string; rawContent: string }
export interface ProseHTML { source: string; path: string; html: string }

export function createProseCache(
  render: (source: string, path: string) => Promise<string>,
  sanitize: (html: string) => string,
) {
  const completed = new WeakMap<ProseDocument, ProseHTML>();
  const pending = new WeakMap<ProseDocument, { source: string; path: string; promise: Promise<ProseHTML> }>();
  function peek(document: ProseDocument): ProseHTML | undefined {
    const cached = completed.get(document);
    return cached?.source === document.rawContent && cached.path === document.path ? cached : undefined;
  }
  function get(document: ProseDocument): Promise<ProseHTML> {
    const cached = peek(document);
    if (cached) return Promise.resolve(cached);
    const source = document.rawContent;
    const path = document.path;
    const inFlight = pending.get(document);
    if (inFlight?.source === source && inFlight.path === path) return inFlight.promise;
    const promise = render(source, path).then(raw => {
      const result = { source, path, html: sanitize(raw) };
      if (document.rawContent === source && document.path === path) completed.set(document, result);
      return result;
    }).finally(() => {
      if (pending.get(document)?.promise === promise) pending.delete(document);
    });
    pending.set(document, { source, path, promise });
    return promise;
  }
  return { peek, get };
}
