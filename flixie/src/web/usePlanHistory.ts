import {useEffect, useRef, useState} from 'react';
import type {FlixieApi, PlanPage} from './api';
import {useLoad} from './hooks';
import {accessLost} from './useMemberFeed';

export function usePlanHistory(api: FlixieApi, view: 'past' | 'cancelled' | null, revision: number) {
  const key = `${view}:${revision}`;
  const result = useLoad<PlanPage | null>(key, async signal => {
    if (!view) return null;
    const page = await api.plans(signal, view);
    return Array.isArray(page) ? {items: page, nextCursor: null} : page;
  });
  const seen = useRef(new Set<string>());
  const pending = useRef<AbortController | null>(null);
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');
  useEffect(() => {
    seen.current.clear();
    setState('idle');
    return () => { pending.current?.abort(); pending.current = null; };
  }, [key]);
  const cursor = result.data?.nextCursor;
  async function loadMore() {
    if (!view || !cursor || pending.current) return;
    const request = new AbortController();
    pending.current = request;
    setState('busy');
    try {
      const page = await api.plans(request.signal, view, cursor);
      if (request.signal.aborted) return;
      const next = Array.isArray(page) ? {items: page, nextCursor: null} : page;
      if (next.nextCursor && seen.current.has(next.nextCursor)) throw Error('Repeated Watch Plan page.');
      seen.current.add(cursor);
      result.updateData(current => {
        if (!current || current.nextCursor !== cursor) return current;
        const items = new Map([...current.items, ...next.items].map(item => [item.id, item]));
        return {items: [...items.values()], nextCursor: next.nextCursor};
      });
      setState('idle');
    } catch (error) {
      if (request.signal.aborted) return;
      if (accessLost(error)) { seen.current.clear(); result.retry(); }
      setState('failed');
    } finally {
      if (pending.current === request) pending.current = null;
    }
  }
  return {items: result.data?.items ?? [], loaded: !!result.data, more: !!cursor,
    loading: !!view && result.loading, error: result.error, retry: result.retry,
    busy: state === 'busy', failed: state === 'failed', loadMore};
}
