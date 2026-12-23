// Only credential-free catalogue reads. A public flag alone is insufficient:
// reviews, search text, country detection and login have different privacy rules.
export function reusableCataloguePath(path: string) {
  return !/[?&]userId=/i.test(path) && (
    /^\/(movies|shows)\/(id\/\d+|\d+\/(credits|images|videos|trailers|cinema-status|[A-Z]{2}\/watch\/providers|seasons\/\d+)|popular|now_playing)(\?|$)/.test(path)
    || /^\/people\/\d+(\/credits)?$/.test(path)
    || path === '/trending/show/week' || path === '/utils/watch-providers'
  );
}

export function freshness(headers: Headers) {
  const policy = headers.get('cache-control') ?? '';
  if (/\b(no-store|no-cache|private)\b/i.test(policy)) return 0;
  const age = Number(headers.get('age') || 0);
  const seconds = Number(policy.match(/\bmax-age\s*=\s*"?(\d+)/i)?.[1] ?? 30);
  return Math.max(0, Math.min(30, seconds - age)) * 1000;
}

interface Entry {
  controller: AbortController;
  promise: Promise<unknown>;
  readers: number;
  expires?: number;
}

// One per FlixieApi. Keep short-lived results and outstanding requests in
// the same bounded map. Each view can independently cancel its subscription.
export class PublicReads {
  private entries = new Map<string, Entry>();

  clear() {
    this.entries.clear();
  }

  async read(key: string, signal: AbortSignal | undefined,
    load: (signal: AbortSignal, ttl: (ms: number) => void) => Promise<unknown>) {
    if (signal?.aborted) throw signal.reason;
    let entry = this.entries.get(key);
    if (!entry || (entry.expires !== undefined && entry.expires <= Date.now())) {
      this.entries.delete(key);
      if (this.entries.size >= 32) this.entries.delete(this.entries.keys().next().value!);
      const controller = new AbortController();
      let lifetime = 0;
      const pending: Entry = {
        controller, readers: 0,
        promise: load(AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]), ms => { lifetime = ms; })
          .then(value => {
            pending.expires = Date.now() + lifetime;
            return value;
          }).finally(() => {
            if ((!lifetime || pending.expires === undefined) && this.entries.get(key) === pending) this.entries.delete(key);
          }),
      };
      entry = pending;
      this.entries.set(key, entry);
    }
    entry.readers++;
    // React can switch pairs in the same effect cycle. Remove the orphaned
    // request before the replacement view subscribes to the same URL.
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      if (--entry.readers === 0 && entry.expires === undefined) {
        if (this.entries.get(key) === entry) this.entries.delete(key);
        entry.controller.abort();
      }
    };
    let cancel: (() => void) | undefined;
    try {
      if (!signal) return await entry.promise;
      const aborted = new Promise<never>((_, reject) => {
        cancel = () => { release(); reject(signal.reason); };
        signal.addEventListener('abort', cancel, {once: true});
      });
      return await Promise.race([entry.promise, aborted]);
    } finally {
      if (cancel) signal?.removeEventListener('abort', cancel);
      release();
    }
  }
}
