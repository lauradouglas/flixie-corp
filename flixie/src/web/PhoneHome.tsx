import { useState } from 'react';
import { CalendarDays, ChevronRight, Shuffle, SmilePlus, Users } from 'lucide-react';
import { useSession } from './auth';
import { ErrorState, Link, Loading, Sheet } from './components';
import { errorMessage, useLoad } from './hooks';
import { object, number, text, type Activity, type Account, type Film, type Plan } from './models';
import type { PageActions } from './pages';
import { PhoneFeature, PhoneRail } from './PhoneBrowse';

const reactions = ['❤️', '👀', '🔥', '😂', '😮', '💯', '👎', '👍', '😡', '🌶️', '😭', '🤨'];
export function useActivityReactions(owner?: string) {
  const { user, api } = useSession();
  return useLoad(`activity-reactions:${user?.id}:${owner}`, async (signal) => {
    if (!user || !owner || owner === user.id) return object(null);
    return object(await api.request('/friends/activity-reactions/' + encodeURIComponent(owner), { signal }));
  });
}

export function ActivityReaction({ item }: { item: Activity }) {
  const state = useActivityReactions(item.person.id);
  return <ReactionPicker item={item} state={state} />;
}

export function ReactionPicker({
  item,
  state,
}: {
  item: Activity;
  state: ReturnType<typeof useActivityReactions>;
}) {
  const { user, api } = useSession();
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const path = '/friends/activity-reactions/' + encodeURIComponent(item.person.id);
  const key = item.kind.replaceAll('_', '-') + ':' + item.id;
  if (!user || item.person.id === user.id) return null;
  const row = object(state.data?.[key]);
  const mine = text(row.mine),
    counts = object(row.counts);
  async function vote(emoji: string) {
    if (!user || busy) return;
    setBusy(true);
    setError('');
    try {
      api.assertIdentity(user.externalId);
      const next = await api.request(path, {
        method: 'PUT',
        body: { activityId: item.id, activityType: item.kind, reaction: mine === emoji ? null : emoji },
      });
      api.assertIdentity(user.externalId);
      state.updateData((rows) => ({ ...rows, [key]: object(next) }));
      setOpen(false);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="fxp-votes">
      {reactions
        .filter((emoji) => number(counts[emoji]))
        .map((emoji) => (
          <button key={emoji} disabled={busy} aria-pressed={mine === emoji} onClick={() => void vote(emoji)}>
            {emoji} {number(counts[emoji])}
          </button>
        ))}
      <button
        aria-label={'React to ' + item.person.username + '’s activity'}
        onClick={() => {
          setError('');
          setOpen(true);
        }}
      >
        <SmilePlus size={18} />
      </button>
      {open && (
        <Sheet title="React to this activity" description={item.film?.title} onClose={() => setOpen(false)}>
          {state.error ? (
            <ErrorState message={state.error} retry={state.retry} />
          ) : (
            <div className="fxp-emoji">
              {reactions.map((emoji) => (
                <button
                  disabled={state.loading || busy}
                  aria-pressed={mine === emoji}
                  key={emoji}
                  onClick={() => void vote(emoji)}
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
          {error && <p role="alert">{error}</p>}
        </Sheet>
      )}
      {!open && error && <p role="alert">{error}</p>}
    </div>
  );
}

export function HomeWelcome({
  desktop = false,
  user,
  plan,
  actions,
}: {
  desktop?: boolean;
  user: Account;
  plan?: Plan | null;
  actions: PageActions;
}) {
  const hour = new Date().getHours();
  const title = plan?.films.find((f) => f.id === plan.selectedMovieId) ?? plan?.films[0];
  const date = plan?.date ? new Date(plan.date) : null;
  const companion =
    desktop && plan?.people.find((person) => person.id !== user.id && person.response !== 'declined');
  const time =
    date && Number.isFinite(date.getTime())
      ? date.toLocaleString('en-GB', {
          day: 'numeric',
          month: 'short',
          ...(!plan?.dateOnly ? { hour: 'numeric', minute: '2-digit' } : {}),
        })
      : 'Watch Plan';
  return (
    <div className="fxp-greeting">
      <div>
        <h1>
          Good {hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'},{' '}
          {user.firstName || user.username}
        </h1>
        {plan && (
          <button onClick={() => actions.open({ type: 'plan', plan })}>
            <CalendarDays size={17} />
            {time} · {title?.title || 'Choose a film'}
            {companion && ' with ' + (companion.firstName || companion.username)}
            <ChevronRight size={16} />
          </button>
        )}
      </div>
      <img src={desktop ? '/images/pip-cosy-movie-night.png' : '/web/pip-hoodie.png'} alt="" />
    </div>
  );
}

export function PhoneDiscovery({
  actions,
  personal,
  region,
}: {
  actions: PageActions;
  personal: ReturnType<typeof import('./PersonalPicks').usePersonalPicks>;
  region: string;
}) {
  const { api } = useSession();
  const cinema = useLoad('cinema:' + region, (signal) => api.cinemaDiscovery(region, signal));
  const {picks}=personal;
  return (
    <>
      <div className="fxp-pickers">
        <button className="fx-button" onClick={() => actions.open({ type: 'picker' })}>
          <Shuffle size={18} />
          Pick for me
        </button>
        <button className="fx-button" onClick={() => actions.open({ type: 'picker', together: true })}>
          <Users size={18} />
          Pick together
        </button>
      </div>
      {personal.tools}
      <PhoneFeature
        films={picks}
        heading="For you"
        actions={actions}
        reason={personal.reason}
      />
      {cinema.loading ? (
        <Loading layout="cinema" label="Checking cinema releases…" />
      ) : cinema.error ? (
        <ErrorState message="Cinema listings couldn’t load." retry={cinema.retry} />
      ) : (
        <PhoneRail heading="In cinemas" films={cinema.data ?? []} />
      )}
    </>
  );
}
