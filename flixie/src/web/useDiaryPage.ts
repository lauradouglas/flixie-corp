import { useContext, useEffect, useRef, useState } from 'react';
import { useSession } from './auth';
import type { Account } from './models';
import { accessLost, MemberCache, useMemberFeed } from './useMemberFeed';
import { errorMessage, useLoad } from './hooks';
import type { DiaryPageData } from './diaryPage';

export function useDiaryControls() {
  const [view, setView] = useState<'list' | 'calendar'>('list');
  const [query, setQuery] = useState('');
  const today = new Date();
  const currentMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  const [month, setMonth] = useState(currentMonth);
  const [selected, setSelected] = useState<string | null>(null);
  return {view, setView, query, setQuery, currentMonth, month, setMonth, selected, setSelected};
}

function useWideCalendar() {
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.('(min-width: 64rem)').matches);
  useEffect(() => {
    const media = window.matchMedia?.('(min-width: 64rem)');
    const change = () => setWide(!!media?.matches);
    media?.addEventListener('change', change);
    return () => media?.removeEventListener('change', change);
  }, []);
  return wide;
}

export function useDiaryPage({id: owner, externalId: uid}: Account, revision: number) {
  const {api} = useSession();
  const slot = useContext(MemberCache)?.entries;
  const controls = useDiaryControls();
  const {view, query, month, selected} = controls;
  const term = query.trim();
  const [submitted, setSubmitted] = useState('');
  useEffect(() => {
    if (!term) { setSubmitted(''); return; }
    const timer = window.setTimeout(() => setSubmitted(term), 250);
    return () => window.clearTimeout(timer);
  }, [term]);
  const search = term ? submitted : '';
  const searching = term !== search;
  const scope = view === 'list' ? 'list' : selected ?? month;
  const initial = scope === 'list' && !search;
  const key = JSON.stringify([uid, owner, scope, search]);
  const filters = {uid, query: search, scope};
  const [denied, setDenied] = useState('');
  // Losing access on any of the three reads invalidates the entire owner's diary snapshot.
  function checkAccess(error: unknown, signal: AbortSignal): never {
    if (!signal.aborted && accessLost(error)) {
      if (slot) slot.snapshot = undefined;
      setDenied(errorMessage(error));
    }
    throw error;
  }
  // Only the unfiltered list is cached across visits. A month or search must never replace it.
  const result = useMemberFeed(initial ? slot : undefined, key,
    signal => api.diary(owner, false, signal, filters).catch(error => checkAccess(error, signal)), revision);
  const legacy = Array.isArray(result.data) ? result.data : undefined;
  const page = !Array.isArray(result.data) ? result.data : undefined;
  const wide = useWideCalendar();
  const showCalendar = view === 'calendar' || (wide && !!page?.total);
  const calendar = useLoad(JSON.stringify([uid, owner, revision, month, search, showCalendar]),
    signal => showCalendar ? api.diaryCalendar(uid, owner, month, search, signal)
      .catch(error => checkAccess(error, signal)) : Promise.resolve(null));

  const pending = useRef<AbortController | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState('');
  useEffect(() => {
    setLoadingMore(false);
    setMoreError('');
    return () => { pending.current?.abort(); pending.current = null; };
  }, [key, revision, term]);

  async function loadMore() {
    if (pending.current || !page?.nextCursor || searching || result.refreshing) return;
    const controller = new AbortController();
    pending.current = controller;
    setLoadingMore(true);
    setMoreError('');
    try {
      const next = await api.diary(owner, false, controller.signal, filters, page.nextCursor)
        .catch(error => checkAccess(error, controller.signal));
      if (controller.signal.aborted) return;
      if (Array.isArray(next)) throw Error('Reload your diary to continue.');
      const seen = new Set(page.items.map(entry => entry.id));
      const items = next.items.filter(item => !seen.has(item.id));
      if (!items.length && next.nextCursor) throw Error('Reload your diary to continue.');
      const updated: DiaryPageData = {...page, nextCursor: next.nextCursor, items: [...page.items, ...items]};
      result.updateData(() => updated);
    } catch (error) {
      if (controller.signal.aborted) return;
      if (!accessLost(error)) setMoreError(errorMessage(error));
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setLoadingMore(false);
      }
    }
  }
  const first = slot?.snapshot?.data;
  return {controls, legacy, page, calendar, loading: result.loading || searching, error: denied || result.error,
    retry: () => { setDenied(''); result.retry(); calendar.retry(); },
    initial: initial && !term, hasUndated: !!(first && !Array.isArray(first) && first.undated),
    moreError, loadMore, loadingMore: loadingMore || !!result.refreshing};
}
