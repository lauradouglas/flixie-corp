import { useState } from 'react';
import { useSession } from './auth';
import { Avatar, Empty, ErrorState, Link, Loading, Poster, Sheet } from './components';
import { errorMessage, useLoad } from './hooks';
import { film, list, object, person, text, type Film, type Person } from './models';
import { titlePath } from './routing';
import type { PageActions } from './pages';

const root = '/users/me/close-friends/saved-for-us';
function titleEntry(value: unknown) {
  const row = object(value),
    title = object(row.title);
  if (title.type !== 'show' && title.type !== 'movie') throw new Error('This shared title is unavailable.');
  return {
    film: film(title, title.type),
    group: text(row.category),
    mine: row.mine === true,
    watched: text(row.watchedOn).slice(0, 10),
    note: text(row.note),
    id: text(row.id),
    plan: text(row.planId),
  };
}
export function readPair(value: unknown, friend: string) {
  const raw = object(value);
  if (
    !friend ||
    raw.friendId !== friend ||
    !Array.isArray(raw.items) ||
    !Array.isArray(raw.pending) ||
    !Array.isArray(raw.together)
  )
    throw new Error('This shared list couldn’t load.');
  const matches = raw.matches === true;
  return {
    matches,
    sharing: raw.sharing === true,
    pending: raw.pending.map(titleEntry),
    titles: [
      ...raw.items.map(titleEntry).filter((r) => matches || r.group === 'agreed'),
      ...raw.together.map((value) => ({ ...titleEntry(value), group: 'together' })),
    ],
  };
}

type Props = { actions: PageActions; items: Film[] };
export default function PhonePairs(props: Props) {
  const { api, user } = useSession(),
    [selected, select] = useState('');
  const friends = useLoad('pairs:' + user?.id, async (signal) => {
    const response = object(await api.request(root, { signal }));
    if (!Array.isArray(response.friends)) throw new Error('Shared watchlists couldn’t load.');
    return list(response.friends)
      .map((row) => person(object(row).user))
      .filter((p) => p.id);
  });
  if (friends.loading) return <Loading layout="posterRows" label="Checking shared watchlists…" />;
  if (friends.error) return <ErrorState message={friends.error} retry={friends.retry} />;
  const friend = friends.data?.find((f) => f.id === selected) ?? friends.data?.[0];
  if (!friend)
    return (
      <Empty title="Saved for us">
        When you both add each other to Close Friends in Flixie, your shared list will appear here.
      </Empty>
    );
  return (
    <section className="fxp fxp-pairs">
      <label className="fxp-person">
        <Avatar person={friend} />
        With
        <select aria-label="Choose a friend" value={friend.id} onChange={(e) => select(e.target.value)}>
          {friends.data?.map((f) => (
            <option key={f.id} value={f.id}>
              {f.firstName || f.username}
            </option>
          ))}
        </select>
      </label>
      <Collection key={friend.id} {...props} friend={friend} />
    </section>
  );
}
function Collection({ actions, items, friend }: Props & { friend: Person }) {
  const { api, user } = useSession(),
    path = root + '/' + encodeURIComponent(friend.id);
  const load = useLoad(path, async (signal) => readPair(await api.request(path, { signal }), friend.id));
  const [dialog, setDialog] = useState<'match' | 'invite'>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const [draft, setDraft] = useState({ id: '', key: '', note: '' });
  const data = load.data;
  async function update(endpoint: string, body: Record<string, unknown>, method: 'PUT' | 'POST' = 'PUT') {
    if (!user || busy) return;
    setBusy(true);
    setError('');
    try {
      api.assertIdentity(user.externalId);
      const response = object(await api.request(path + endpoint, { method, body }));
      api.assertIdentity(user.externalId);
      if (endpoint === '/sharing' && response.enabled !== body.enabled)
        throw new Error('Matching could not be confirmed.');
      if (endpoint === '/requests' && response.id !== body.id)
        throw new Error('Your suggestion could not be confirmed.');
      if (endpoint.startsWith('/requests/')) {
        const expected = { accept: 'accepted', decline: 'declined', cancel: 'cancelled' }[
          String(body.decision)
        ];
        if (
          response.status !== expected ||
          response.id !== decodeURIComponent(endpoint.slice('/requests/'.length))
        )
          throw new Error('The decision could not be confirmed.');
      }
      setDialog(undefined);
      load.retry();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  if (load.loading) return <Loading layout="posterRows" label="Loading shared titles…" />;
  if (load.error || !data) return <ErrorState message={load.error} retry={load.retry} />;
  const name = friend.firstName || friend.username;
  const saved = items.filter(
    (f) =>
      ![...data.pending, ...data.titles.filter((i) => i.group === 'agreed')].some(
        (row) => row.film.kind === f.kind && row.film.id === f.id,
      ),
  );
  const chosen = saved.find((f) => f.kind + ':' + f.id === draft.key);
  const link = (f: Film) => (
    <Link className="fxp-title" to={titlePath(f.id, f.kind)}>
      <Poster film={f} />
      <div>
        <h3>{f.title}</h3>
        <p>
          {[f.releaseDate.slice(0, 4), f.kind === 'show' ? 'TV show' : 'Film'].filter(Boolean).join(' · ')}
        </p>
      </div>
    </Link>
  );
  return (
    <>
      <div className="fxp-line">
        <button
          onClick={() => {
            setError('');
            setDialog('match');
          }}
        >
          Matching {data.matches ? 'on' : data.sharing ? 'pending' : 'off'}
        </button>
        <button
          onClick={() => {
            setError('');
            setDraft({ id: crypto.randomUUID(), key: '', note: '' });
            setDialog('invite');
          }}
        >
          + Save for us
        </button>
      </div>
      {error && !dialog && <p role="alert">{error}</p>}
      {data.pending.map((row) => (
        <div className="fxp-request" key={row.id}>
          <strong>{row.mine ? 'Waiting for ' + name : name + ' suggested'}</strong>
          {link(row.film)}
          {row.watched && (
            <p>
              {row.mine
                ? 'You asked to confirm a shared watch on ' + row.watched + '.'
                : 'Did you and ' + name + ' watch this together on ' + row.watched + '?'}
            </p>
          )}
          {row.note && <p>{row.note}</p>}
          <div className="fxp-pickers">
            {(row.mine ? ['cancel'] : ['accept', 'decline']).map((decision) => (
              <button
                key={decision}
                className={'fx-button ' + (decision === 'accept' ? 'fx-primary' : '')}
                disabled={busy}
                onClick={() => void update('/requests/' + encodeURIComponent(row.id), { decision })}
              >
                {row.watched && decision === 'accept'
                  ? 'Confirm watch'
                  : decision[0].toUpperCase() + decision.slice(1)}
              </button>
            ))}
          </div>
        </div>
      ))}
      {!data.titles.length && !data.pending.length && <p>Choose Save for us to suggest a title to {name}.</p>}
      {Object.entries({
        agreed: 'You both said yes',
        both: 'On both Watchlists',
        one: 'One of you has watched',
        together: 'Watched together',
      }).map(([key, label]) => {
        const titles = data.titles.filter((i) => i.group === key);
        return titles.length ? (
          <section key={key}>
            <h2>{label}</h2>
            {titles.map((row, i) => (
              <article className="fxp-row" key={i}>
                {link(row.film)}
                {row.plan ? (
                  <Link className="fx-text-button" to={'/app/plans?plan=' + encodeURIComponent(row.plan)}>
                    View Watch Plan
                  </Link>
                ) : (
                  key === 'agreed' &&
                  row.film.kind === 'movie' && (
                    <button
                      className="fx-text-button"
                      onClick={() => actions.open({ type: 'plan-film', film: row.film, repeat: [friend.id] })}
                    >
                      Start a Watch Plan
                    </button>
                  )
                )}
              </article>
            ))}
          </section>
        ) : null;
      })}
      {dialog && (
        <Sheet
          title={dialog === 'match' ? 'Matching Watchlists' : 'Save for us'}
          onClose={() => setDialog(undefined)}
        >
          <div className="fxp-choices">
            {dialog === 'match' ? (
              <>
                <p>
                  When you both agree, you and {name} can see which titles you both saved and whether one of
                  you has watched them. You can stop sharing matches at any time.
                </p>
                <button
                  className="fx-button fx-primary"
                  disabled={busy}
                  onClick={() => void update('/sharing', { enabled: !data.sharing })}
                >
                  {data.sharing ? 'Stop sharing matches' : 'Turn on matching'}
                </button>
              </>
            ) : saved.length ? (
              <>
                <label>
                  Suggest a title to {name}
                  <select
                    value={draft.key}
                    onChange={(e) => setDraft({ ...draft, key: e.target.value, id: crypto.randomUUID() })}
                  >
                    <option value="">Choose a title</option>
                    {saved.map((f) => (
                      <option key={f.kind + f.id} value={f.kind + ':' + f.id}>
                        {f.title} · {f.kind === 'show' ? 'TV show' : 'Film'}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Optional note
                  <input
                    maxLength={120}
                    value={draft.note}
                    onChange={(e) => setDraft({ ...draft, note: e.target.value })}
                  />
                </label>
                <button
                  className="fx-button fx-primary"
                  disabled={busy || !chosen}
                  onClick={() =>
                    chosen &&
                    void update(
                      '/requests',
                      {
                        type: chosen.kind,
                        titleId: chosen.id,
                        id: draft.id,
                        ...(draft.note.trim() ? { note: draft.note.trim() } : {}),
                      },
                      'POST',
                    )
                  }
                >
                  Send suggestion
                </button>
              </>
            ) : (
              <p>Save another title to your Watchlist to suggest it.</p>
            )}
            {error && <p role="alert">{error}</p>}
          </div>
        </Sheet>
      )}
    </>
  );
}
