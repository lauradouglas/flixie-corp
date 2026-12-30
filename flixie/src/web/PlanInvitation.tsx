import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CalendarDays, LockKeyhole, MapPin } from 'lucide-react';
import { useSession } from './auth';
import AccountGate from './AccountGate';
import { ErrorState, Poster } from './components';
import { useLoad, errorMessage } from './hooks';
import { navigate } from './routing';
import { planSchedule } from './watchPlanPresentation';
import { websiteAnalytics } from '../websiteAnalytics';
import './plan-participation.css';

type Intent = {
  token: string;
  choice?: 'join' | 'vote' | 'suggest' | 'decline';
  picks: number[];
  expires: number;
  revision?: number;
  actor?: string;
};
const key = 'flixie.plan-intention';
const valid = /^[a-f0-9-]{36}\.[\w-]{43}$/i;
function readIntent(): Intent {
  const fragment = location.hash.slice(1);
  const empty = { token: '', picks: [], expires: Date.now() + 30 * 60000 };
  if (fragment) return { ...empty, token: valid.test(fragment) ? fragment : '' };
  try {
    const cached = JSON.parse(sessionStorage.getItem(key) ?? 'null');
    if (cached?.expires > Date.now() && valid.test(cached.token) && Array.isArray(cached.picks)) return cached;
  } catch {
    /* Private browsing can disable storage. */
  }
  return empty;
}
function forget() {
  try {
    sessionStorage.removeItem(key);
  } catch {
    /* no storage */
  }
}
export default function PlanInvitation() {
  const { api, user, loading } = useSession();
  const [intent, setIntent] = useState(readIntent);
  const [auth, setAuth] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const active = useRef(true),
    opening = useRef(false),
    measured = useRef(false);
  useLayoutEffect(() => {
    active.current = true;
    if (location.hash) history.replaceState(history.state, '', location.pathname + location.search);
    const robots = document.querySelector('meta[name="robots"]');
    robots?.setAttribute('content', 'noindex, nofollow, noarchive');
    return () => {
      active.current = false;
    };
  }, []);
  useEffect(() => {
    try {
      if (intent.token && active.current) sessionStorage.setItem(key, JSON.stringify(intent));
      else forget();
    } catch {
      /* Continue in memory. */
    }
  }, [intent]);
  const result = useLoad('plan-invitation-' + (user?.id ?? 'guest'), (signal) =>
    intent.token
      ? api.previewPlanInvite(intent.token, signal)
      : Promise.reject(new Error('Open the original invitation to continue.'))
  );
  const preview = result.data;
  useEffect(() => {
    if (preview && !measured.current) {
      measured.current = true;
      websiteAnalytics().capture('watch_plan_invite_preview');
    }
  }, [preview]);
  useEffect(() => {
    if (user && intent.choice && !intent.actor) setIntent((current) => ({ ...current, actor: user.id }));
  }, [user, intent.choice, intent.actor]);
  const leave = () => {
    forget();
    navigate('/app/plans', true);
  };
  if (auth && !user)
    return (
      <>
        <button className="fx-button" onClick={() => setAuth(false)}>
          Back to invitation
        </button>
        <AccountGate initialJoin={false} onComplete={() => setAuth(false)}>
          <></>
        </AccountGate>
      </>
    );
  if (!preview)
    return (
      <div className="fx-invite">
        {result.error ? (
          <>
            <ErrorState message={result.error} retry={result.retry} />
            <button className="fx-button" onClick={leave}>
              Close invitation
            </button>
          </>
        ) : (
          <p role="status">Opening invitation…</p>
        )}
      </div>
    );
  const date = planSchedule(preview);
  const poll = !preview.selectedMovieId && preview.films.length > 1;
  const declined = intent.choice === 'decline',
    vote = intent.choice === 'vote';
  const changed = intent.revision !== undefined && intent.revision !== preview.revision;
  const accountChanged = intent.actor && user && intent.actor !== user.id;
  const select = (choice: Intent['choice']) => {
    setError('');
    setIntent({ ...intent, choice, picks: [], revision: preview.revision, actor: user?.id });
  };
  async function submit() {
    if (opening.current || !intent.choice || !preview || changed || accountChanged) return;
    if (Date.now() >= intent.expires) {
      forget();
      setError('Your reply expired. Open the original invitation to continue.');
      return;
    }
    if (!user) {
      setAuth(true);
      return;
    }
    opening.current = true;
    setBusy(true);
    setError('');
    try {
      const id = await api.respondToPlanInvite(user.externalId, {
        token: intent.token,
        expectedActor: user.id,
        revision: preview.revision,
        response: declined ? 'decline' : 'join',
        ...(vote ? { movieIds: intent.picks } : {}),
      });
      if (!active.current) return;
      forget();
      if (!declined) websiteAnalytics().capture('watch_plan_accepted');
      if (vote) websiteAnalytics().capture('watch_plan_voted');
      navigate(
        '/app/plans?plan=' + encodeURIComponent(id) + (intent.choice === 'suggest' ? '&suggest=1' : ''),
        true
      );
    } catch (e) {
      if (active.current) setError(errorMessage(e));
    } finally {
      opening.current = false;
      if (active.current) setBusy(false);
    }
  }
  return (
    <section className="fx-invite" aria-label="Private film invitation">
      <p className="fx-invite-label">
        <LockKeyhole size={18} /> Private invitation from {preview.inviter}
      </p>
      <h1>
        {poll
          ? 'What should we watch?'
          : (preview.films.find((f) => f.id === preview.selectedMovieId)?.title ?? 'Let’s plan a film night')}
      </h1>
      <div className="fx-invite-art">
        {preview.films
          .filter((f) => !preview.selectedMovieId || preview.selectedMovieId === f.id)
          .map((f) => (
            <div key={f.id}>
              <Poster film={f} />
              {poll && <strong>{f.title}</strong>}
            </div>
          ))}
      </div>
      <div className="fx-invite-facts">
        <p>
          <CalendarDays size={20} />
          {date.date}
          {preview.date && !preview.dateOnly ? ' · ' + date.time : ''}
          {preview.date && !preview.confirmed ? ' · proposed' : ''}
        </p>
        <p>
          <MapPin size={20} />
          {{ cinema: 'Cinema', home: 'At home', separately: 'Watching separately' }[preview.place] ??
            'Place to decide'}
        </p>
      </div>
      <p>Respond here with a Flixie account. You can review the full arrangements after joining. No app needed.</p>
      <fieldset disabled={busy} className="fx-plan-controls">
        {!intent.choice || changed || accountChanged ? (
          <>
            {(changed || accountChanged) && <p role="alert">The plan or account changed. Please choose again.</p>}
            <button className="fx-button fx-primary" onClick={() => select(poll ? 'vote' : 'join')}>
              {poll ? 'Join & vote' : 'Join plan'}
            </button>
            {poll && (
              <button className="fx-button" onClick={() => select('join')}>
                Join without voting
              </button>
            )}
            <button className="fx-button" onClick={() => select('suggest')}>
              Join & suggest another date
            </button>
            <button className="fx-button" onClick={() => select('decline')}>
              Not this time
            </button>
          </>
        ) : (
          <>
            {vote && (
              <>
                <p>Choose any films you’d watch. Leave all unchecked to abstain.</p>
                {preview.films.map((f) => (
                  <label key={f.id}>
                    <input
                      type="checkbox"
                      checked={intent.picks.includes(f.id)}
                      onChange={(e) =>
                        setIntent({
                          ...intent,
                          picks: e.target.checked
                            ? [...intent.picks, f.id]
                            : intent.picks.filter((id) => id !== f.id),
                        })
                      }
                    />
                    {f.title}
                  </label>
                ))}
              </>
            )}
            <p>
              {user ? 'Replying as @' + user.username + '. ' : ''}
              {declined
                ? 'You’ll appear as declined on the guest list. You won’t get updates.'
                : 'Your name and reply will be visible to the plan. You’ll agree the date and place separately.'}
            </p>
            <button className="fx-button fx-primary" disabled={loading} onClick={() => void submit()}>
              {busy
                ? 'Saving…'
                : !user
                  ? 'Sign in or create an account'
                  : declined
                    ? 'Confirm decline'
                    : vote
                      ? 'Join & save my vote'
                      : intent.choice === 'suggest'
                        ? 'Join & choose a date'
                        : 'Confirm and join'}
            </button>
            <button className="fx-button" onClick={() => select(undefined)}>
              Change my reply
            </button>
          </>
        )}
        {error && <ErrorState message={error} retry={result.retry} />}
        <button className="fx-button" onClick={leave}>
          Close invitation
        </button>
      </fieldset>
    </section>
  );
}
