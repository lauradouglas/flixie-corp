import {useCallback, useEffect, useMemo, useState} from 'react';
import {useSession} from './auth';
import {ApiError, SessionChanged} from './api';
import {errorMessage} from './hooks';
import type {inboxPage} from './social';

const cooldownMs = 60_000;
type Page = ReturnType<typeof inboxPage>;
interface InboxSession {
  pending?: AbortController;
  checkedAt?: number;
}

// The bell, full page and panel use one owner-scoped page and one polling clock.
export function useInbox(open: boolean) {
  const {api, user} = useSession();
  const uid = user?.externalId, id = user?.id;
  const session = useMemo<InboxSession>(() => ({}), [api, uid, id]);
  const [state, setState] = useState<{session: InboxSession; data?: Page; error: string; refreshing: boolean}>();
  const current = state?.session === session ? state : undefined;

  const load = useCallback(async (manual = false) => {
    if (!uid || !id || session.pending) return;
    const now = Date.now();
    if (!manual && session.checkedAt !== undefined && now >= session.checkedAt && now - session.checkedAt < cooldownMs) return;
    const controller = new AbortController();
    session.pending = controller;
    setState(old => ({session, data: old?.session === session ? old.data : undefined, error: '', refreshing: true}));
    try {
      const data = await api.inbox(uid, id, null, controller.signal);
      if (!controller.signal.aborted) setState({session, data, error: '', refreshing: false});
    } catch (error) {
      const denied = error instanceof SessionChanged || (error instanceof ApiError && [401, 403, 404].includes(error.status));
      if (!controller.signal.aborted) setState(old => ({
        session, data: !denied && old?.session === session ? old.data : undefined,
        error: errorMessage(error), refreshing: false,
      }));
    } finally {
      if (session.pending === controller) {
        session.pending = undefined;
        session.checkedAt = Date.now();
      }
    }
  }, [api, uid, id, session]);

  useEffect(() => {
    if (!id) { setState(undefined); return; }
    void load();
    return () => {
      session.pending?.abort();
      session.pending = undefined;
    };
  }, [id, session, load]);

  useEffect(() => {
    if (!id || !current || current.refreshing) return;
    const check = () => { if (document.visibilityState === 'visible') void load(); };
    check();
    // While reading, keep pagination stable. The refresh control still works.
    if (open) return;
    const timer = window.setInterval(check, cooldownMs);
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [id, open, load, current]);

  function updateRead(itemId: string | null, read: boolean) {
    // A poll that began before the acknowledgement must not undo the write.
    session.pending?.abort();
    session.pending = undefined;
    session.checkedAt = Date.now();
    setState(old => {
      if (old?.session !== session || !old.data) return old;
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
    data: current?.data, error: current?.error ?? '', refreshing: current?.refreshing ?? true,
    loading: !current || (!current.data && current.refreshing),
    retry: () => void load(true), updateRead,
  };
}

export type SharedInbox = ReturnType<typeof useInbox>;
