import {useCallback, useEffect, useMemo, useState} from 'react';
import {useSession} from './auth';
import {ApiError, SessionChanged} from './api';
import {errorMessage} from './hooks';
import type {inboxPage} from './social';

const cooldownMs = 60_000;
type Page = ReturnType<typeof inboxPage>;
type InboxRead = Page | Pick<Page, 'unreadCount'>;
interface InboxSession {
  pending?: { controller: AbortController; mode: 'count' | 'page' };
  checkedAt?: number;
  checkedPage?: boolean;
}

// The bell and inbox share a clock. A fresh page answers both, a count only the bell.
export function useInbox(open: boolean) {
  const {api, user} = useSession();
  const uid = user?.externalId, id = user?.id;
  const session = useMemo<InboxSession>(() => ({}), [api, uid, id]);
  const [state, setState] = useState<{session: InboxSession; data?: InboxRead; error: string; refreshing: boolean}>();
  const current = state?.session === session ? state : undefined;
  const page = current?.data && 'items' in current.data ? current.data : undefined;

  const load = useCallback(async (mode: 'count' | 'page', manual = false) => {
    if (!uid || !id || session.pending) return;
    const now = Date.now();
    const fresh = session.checkedAt !== undefined && now >= session.checkedAt && now - session.checkedAt < cooldownMs;
    if (!manual && fresh && (mode === 'count' || session.checkedPage)) return;
    const controller = new AbortController();
    session.pending = {controller, mode};
    setState(old => ({session, data: old?.session === session ? old.data : undefined, error: '', refreshing: true}));
    try {
      const data = mode === 'count'
        ? await api.inbox(uid, id, null, controller.signal, 'count')
        : await api.inbox(uid, id, null, controller.signal);
      if (controller.signal.aborted) return;
      session.checkedPage = 'items' in data;
      setState({session, data, error: '', refreshing: false});
    } catch (error) {
      if (controller.signal.aborted) return;
      session.checkedPage = mode === 'page';
      const denied = error instanceof SessionChanged || (error instanceof ApiError && [401, 403, 404].includes(error.status));
      setState(old => ({
        session, data: !denied && old?.session === session ? old.data : undefined,
        error: errorMessage(error), refreshing: false,
      }));
    } finally {
      if (session.pending?.controller === controller) {
        session.pending = undefined;
        session.checkedAt = Date.now();
      }
    }
  }, [api, uid, id, session]);

  useEffect(() => {
    if (!id) { setState(undefined); return; }
    return () => {
      session.pending?.controller.abort();
      session.pending = undefined;
    };
  }, [id, session]);

  useEffect(() => {
    if (!id) return;
    if (current?.refreshing) {
      // Don't hold the inbox behind a slow badge request when no rows are cached.
      if (!open || page || session.pending?.mode !== 'count') return;
      session.pending.controller.abort();
      session.pending = undefined;
    }
    // While reading, keep pagination stable. The refresh control still works.
    if (open) { void load('page'); return; }
    const check = () => { if (document.visibilityState === 'visible') void load('count'); };
    if (!current) void load('count');
    else check();
    const timer = window.setInterval(check, cooldownMs);
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [id, open, load, current, session, page]);

  function updateRead(itemId: string | null, read: boolean) {
    // A poll that began before the acknowledgement must not undo the write.
    session.pending?.controller.abort();
    session.pending = undefined;
    session.checkedAt = Date.now();
    session.checkedPage = true;
    setState(old => {
      if (old?.session !== session || !old.data || !('items' in old.data)) return old;
      const page = old.data;
      const unchanged = page.items.find(item => item.id === itemId)?.read === read;
      const delta = unchanged ? 0 : read ? -1 : 1;
      return {session, error: '', refreshing: false, data: {
        ...page,
        unreadCount: itemId === null ? 0 : Math.max(0, page.unreadCount + delta),
        items: page.items.map(item => itemId === null || item.id === itemId ? {...item, read} : item),
      }};
    });
  }

  return {
    data: page, unreadCount: current?.data?.unreadCount, error: current?.error ?? '', refreshing: current?.refreshing ?? true,
    loading: !page && (current?.refreshing || !current?.error),
    retry: () => void load('page', true), updateRead,
  };
}

export type SharedInbox = ReturnType<typeof useInbox>;
