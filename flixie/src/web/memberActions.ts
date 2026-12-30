import { useEffect, useRef, useState } from 'react';
import { errorMessage } from './hooks';
import { useSession } from './auth';

export function useMemberAction() {
  const { api, user } = useSession(),
    live = useRef(true),
    lock = useRef(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState('');
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  async function run(task: () => Promise<void>, success = '') {
    if (lock.current || !user) return;
    lock.current = true;
    setError('');
    setNotice('');
    setBusy(true);
    try {
      api.assertIdentity(user.externalId);
      await task();
      if (live.current) setNotice(success);
    } catch (e) {
      if (live.current) setError(errorMessage(e));
    } finally {
      lock.current = false;
      if (live.current) setBusy(false);
    }
  }
  return {
    busy,
    error,
    notice,
    run,
    clear: () => {
      setError('');
      setNotice('');
    },
  };
}
export function episodePreference(owner?: string) {
  try {
    return !!owner && localStorage.getItem('flixie:show-episode-details:' + owner) !== 'no';
  } catch {
    return true;
  }
}
