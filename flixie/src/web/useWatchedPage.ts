import {useContext, useEffect, useMemo, useRef, useState} from 'react';
import {useSession} from './auth';
import {errorMessage} from './hooks';
import {accessLost, MemberCache, useMemberFeed} from './useMemberFeed';
import {appendWatched, selectWatched, type WatchedFilters, type WatchedPage} from './watchedLibrary';

// Match the API's page size when an older server returns the full collection.
const legacyPageSize = 40;

export function useWatchedPage({kind, query, sort}: WatchedFilters, revision: number) {
  const {api, user} = useSession();
  const {externalId: uid, id: owner} = user!;
  const slot = useContext(MemberCache)?.watched;
  const [search, setSearch] = useState('');
  const term = query.trim();
  useEffect(() => {
    if (!term) { setSearch(''); return; }
    const timer = setTimeout(() => setSearch(term), 250);
    return () => clearTimeout(timer);
  }, [term]);
  const submitted = term ? search : '';
  const filters = useMemo(() => ({kind, query: submitted, sort}), [kind, submitted, sort]);
  const key = JSON.stringify([uid, owner, kind, filters.query, sort]);
  const collection = JSON.stringify([uid, owner, kind, revision]);
  const legacy = useRef<{collection: string; page: WatchedPage} | null>(null);
  const result = useMemberFeed(slot, key, async signal => {
    if (legacy.current?.collection === collection) return legacy.current.page;
    legacy.current = null;
    const page = await api.watchedLibrary(uid, owner, filters, signal);
    if (!signal.aborted) legacy.current = page.paged ? null : {collection, page};
    return page;
  }, revision);

  const pending = useRef<AbortController | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [legacyLimit, setLegacyLimit] = useState(legacyPageSize);
  const [moreError, setMoreError] = useState('');
  const [denied, setDenied] = useState('');
  useEffect(() => setDenied(''), [key, revision]);
  useEffect(() => {
    setLegacyLimit(legacyPageSize);
    setLoadingMore(false);
    setMoreError('');
    return () => {
      pending.current?.abort();
      pending.current = null;
    };
  }, [key, revision, term]);

  function retry() {
    legacy.current = null;
    setMoreError('');
    setDenied('');
    result.retry();
  }

  const page = result.data;
  const searching = term !== filters.query;
  const selected = useMemo(() => page ? selectWatched(page, filters) : [], [page, filters]);
  const moreLocal = page?.paged === false && selected.length > legacyLimit;
  const visible = moreLocal ? selected.slice(0, legacyLimit) : selected;
  async function loadMore() {
    if (pending.current || result.refreshing || searching) return;
    if (moreLocal) { setLegacyLimit(limit => limit + legacyPageSize); return; }
    if (!page?.nextCursor) return;
    const controller = new AbortController();
    pending.current = controller;
    setLoadingMore(true);
    setMoreError('');
    try {
      const next = await api.watchedLibrary(uid, owner, filters, controller.signal, page.nextCursor);
      if (controller.signal.aborted) return;
      const updated = appendWatched(page, next);
      result.updateData(() => updated);
      if (slot?.snapshot?.data === page) slot.snapshot = {...slot.snapshot, data: updated};
    } catch (error) {
      if (controller.signal.aborted) return;
      if (accessLost(error)) {
        if (slot) slot.snapshot = undefined;
        setDenied(errorMessage(error));
      } else setMoreError(errorMessage(error));
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setLoadingMore(false);
      }
    }
  }
  return {...result, retry, error: denied || result.error, selected, visible, hasMore: moreLocal || !!page?.nextCursor,
    searching, loadMore, loadingMore, moreError};
}
