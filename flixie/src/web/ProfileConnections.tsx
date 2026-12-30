import { LockedEpisode } from './EpisodeMessage';
import { MatchingInfo, CloseDecision, FriendshipFilms } from './CloseFriends';
import { useState } from 'react';
import { CalendarPlus, ChevronDown, Heart, MessageCircle, Send, Shuffle } from 'lucide-react';
import { useSession } from './auth';
import { errorMessage, useLoad } from './hooks';
import { ErrorState, Link, Poster, Sheet } from './components';
import type { FlixieApi } from './api';
import { type Film, object, text } from './models';
import { titlePath, navigate } from './routing';
import type { UserProfile } from './userProfiles';
import WatchPlanComposer from './WatchPlanComposer';

function Conversation({ id, close }: { id: string; close: () => void }) {
  const { api, user } = useSession(),
    owner = user!.id,
    uid = user!.externalId;
  const [body, setBody] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const thread = useLoad(`chat:${owner}:${id}`, (signal) => api.directChat(uid, owner, id, signal));
  const messages = useLoad(`messages:${owner}:${thread.data}`, (signal) =>
    thread.data ? api.messages(uid, owner, thread.data, signal) : Promise.resolve([]),
  );
  return (
    <Sheet title="Message" onClose={close}>
      {thread.error ? (
        <ErrorState message={thread.error} retry={thread.retry} />
      ) : messages.error ? (
        <ErrorState message={messages.error} retry={messages.retry} />
      ) : (
        <>
          <form
            className="fx-memory-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy || !body.trim() || !thread.data) return;
              setBusy(true);
              setError('');
              try {
                await api.message(uid, owner, thread.data, body);
                setBody('');
                messages.retry();
              } catch (e) {
                setError(errorMessage(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            <textarea
              autoFocus
              aria-label="Write a message"
              maxLength={1000}
              placeholder="Write a message"
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
            {error && <p role="alert">{error}</p>}
            <button className="fx-button fx-primary" disabled={busy || !thread.data || !body.trim()}>
              Send message
            </button>
          </form>
          <button className="fx-text-button" disabled={messages.loading} onClick={messages.retry}>
            Refresh recent messages
          </button>
          {messages.data?.map((m) => (
            <p key={m.id} className="fx-profile-line">
              <strong>{m.mine ? 'You' : 'Friend'}</strong> {m.text}
            </p>
          ))}
        </>
      )}
    </Sheet>
  );
}

function Recommend({ id, close }: { id: string; close: () => void }) {
  const { api, user } = useSession();
  const [query, setQuery] = useState(''),
    [search, setSearch] = useState(''),
    [title, setTitle] = useState<Film | null>(null),
    [note, setNote] = useState('');
  const [busy, setBusy] = useState(false),
    [status, setStatus] = useState(''),
    [sent, setSent] = useState(false);
  const result = useLoad('recommend:' + search, (signal) =>
    search ? api.search(search, signal) : Promise.resolve([]),
  );
  return (
    <Sheet title="Recommend a title" onClose={close}>
      {sent ? (
        <p role="status">Recommendation sent.</p>
      ) : title ? (
        <div className="fx-memory-form">
          <h3>{title.title}</h3>
          <textarea
            maxLength={200}
            placeholder="Add a private note"
            aria-label="Private note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <button
            className="fx-button fx-primary"
            disabled={busy}
            onClick={async () => {
              if (busy) return;
              setBusy(true);
              try {
                await api.recommend(user!.externalId, id, title, note);
                setSent(true);
              } catch (e) {
                setStatus(errorMessage(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            Send recommendation
          </button>
          {status && <p role="alert">{status}</p>}
        </div>
      ) : (
        <>
          <form
            className="fx-memory-form"
            onSubmit={(e) => {
              e.preventDefault();
              setSearch(query.trim());
            }}
          >
            <input
              autoFocus
              type="search"
              aria-label="Film or show"
              placeholder="Film or show"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button className="fx-button" disabled={!query.trim()}>
              Search
            </button>
          </form>
          {result.error && <ErrorState message={result.error} retry={result.retry} />}
          {result.data?.slice(0, 10).map((f) => (
            <button
              key={f.kind + f.id}
              className="fx-text-button fx-profile-line"
              onClick={() => setTitle(f)}
            >
              {f.title} · {f.kind === 'movie' ? 'Film' : 'Show'}
            </button>
          ))}
          {search && result.data?.length === 0 && <p>No matches found.</p>}
        </>
      )}
    </Sheet>
  );
}

function PrivateInbox({
  id,
  kind,
  close,
}: {
  id: string;
  kind: 'recommendations' | 'episode-messages';
  close: () => void;
}) {
  const { api, user } = useSession(),
    uid = user!.externalId,
    episodes = kind === 'episode-messages';
  const inbox = useLoad(`${kind}:${uid}:${id}`, (signal) => api.privateItems(uid, id, kind, signal));
  const [thread, setThread] = useState<{ text: string; mine: boolean }[] | null>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  return (
    <Sheet title={episodes ? 'Episode messages' : 'Recommendations'} onClose={close}>
      {inbox.error && <ErrorState message={inbox.error} retry={inbox.retry} />}
      {inbox.loading && <p role="status">Loading…</p>}
      {error && <p role="alert">{error}</p>}
      {!inbox.data?.length && !inbox.loading && !inbox.error && (
        <p>{episodes ? 'No episode messages together yet.' : 'No recommendations to review.'}</p>
      )}
      {thread ? (
        <>
          <button className="fx-text-button" onClick={() => setThread(null)}>
            Back to messages
          </button>
          {thread.map((line, i) => (
            <p className="fx-profile-line" key={i}>
              <strong>{line.mine ? 'You' : 'Friend'}</strong> {line.text}
            </p>
          ))}
        </>
      ) : (
        inbox.data?.map((i) => {
          const key = text(i.id);
          async function choose(action: 'accept' | 'decline' | 'open') {
            if (busy) return;
            setBusy(true);
            setError('');
            try {
              if (action === 'open' && i.watched === true) setThread(await api.openEpisode(uid, key));
              else if (action !== 'open') {
                await api.decideRecommendation(uid, key, action);
                inbox.retry();
              }
            } catch (e) {
              setError(errorMessage(e));
            } finally {
              setBusy(false);
            }
          }
          return (
            <div className="fx-profile-line" key={key}>
              {episodes ? (
                <>
                  <strong>
                    {text(i.title)} · S{String(i.season)} E{String(i.episode)}
                  </strong>
                  {i.watched === true ? (
                    <button className="fx-text-button" disabled={busy} onClick={() => choose('open')}>
                      Open messages
                    </button>
                  ) : (
                    <LockedEpisode item={i} refresh={inbox.retry} />
                  )}
                </>
              ) : (
                <>
                  <strong>{text(object(i.title).title)}</strong>
                  <p>{text(i.note)}</p>
                  <button className="fx-button" disabled={busy} onClick={() => choose('accept')}>
                    Add to watchlist
                  </button>
                  <button className="fx-text-button" disabled={busy} onClick={() => choose('decline')}>
                    Decline
                  </button>
                </>
              )}
            </div>
          );
        })
      )}
    </Sheet>
  );
}

export function ProfileConnections({
  profile,
  refresh,
  closeStatus,
}: {
  profile: UserProfile;
  refresh: () => void;
  closeStatus: ReturnType<typeof useCloseStatus>;
}) {
  const { api, user } = useSession(),
    uid = user!.externalId,
    owner = user!.id,
    id = profile.id,
    friend = profile.relationship === 'friend';
  const requests = useLoad(`pending:${owner}:${id}:${friend}`, (signal) =>
    friend ? Promise.resolve([]) : api.friendRequests(uid, owner, signal),
  );
  const following = useLoad(`following:${owner}:${id}`, (signal) =>
    api.following(uid, id, undefined, signal),
  );
  const [panel, setPanel] = useState<'menu' | 'plan' | 'chat' | 'remove' | 'recommend' | null>(null);
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const request = requests.data?.find(
    (r) => r.status === 'PENDING' && (r.from.id === id || r.to.id === id),
  );
  const close = () => setPanel(null);
  async function run(task: () => Promise<unknown>, complete: () => void) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await task();
      complete();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  const follow = following.error ? (
    <button className="fx-text-button" onClick={following.retry}>
      Retry follow status
    </button>
  ) : (
    following.data !== undefined && (
      <button
        className="fx-button"
        disabled={busy}
        onClick={() => run(() => api.following(uid, id, !following.data), following.retry)}
      >
        {following.data ? 'Unfollow' : '+ Follow'}
      </button>
    )
  );
  const problem = error && (
    <p className="fx-form-error" role="alert">
      {error}
    </p>
  );
  return (
    <div className="fx-profile-actions">
      {friend ? (
        <>
          <button className="fx-button fx-primary" onClick={() => setPanel('chat')}>
            <MessageCircle size={16} />
            Message
          </button>
          <button
            className={`fx-button ${closeStatus.data?.mine ? 'fx-is-close' : ''}`}
            onClick={() => setPanel('menu')}
          >
            {closeStatus.data?.mine ? (
              <>
                <Heart size={15} />
                Close friends
              </>
            ) : (
              'Friends'
            )}
            <ChevronDown size={15} />
          </button>
          <button
            aria-label="Watch Plan"
            title="Watch Plan"
            className="fx-button"
            onClick={() => setPanel('plan')}
          >
            <CalendarPlus size={18} />
          </button>
          {panel === 'chat' && <Conversation id={id} close={close} />}
          {panel === 'plan' && <Plan id={id} close={close} />}
          {panel === 'recommend' && <Recommend id={id} close={close} />}
          {panel === 'menu' && (
            <Sheet title="Friends" onClose={close}>
              <div className="fx-memory-form">
                {closeStatus.error && <ErrorState message={closeStatus.error} retry={closeStatus.retry} />}
                {closeStatus.data && (
                  <>
                    {!closeStatus.data.pending && !closeStatus.data.mutual && <MatchingInfo />}
                    {closeStatus.data.pending ? (
                      <CloseDecision request={closeStatus.data.pending} changed={closeStatus.retry} />
                    ) : (
                      !closeStatus.data.mutual && (
                        <button
                          className="fx-button"
                          disabled={busy}
                          onClick={() => run(() => api.inviteClose(uid, id), closeStatus.retry)}
                        >
                          Send Close Friends request
                        </button>
                      )
                    )}
                    {closeStatus.data.mine && (
                      <button
                        className="fx-button"
                        disabled={busy}
                        onClick={() =>
                          run(
                            () => api.setClose(uid, id, false),
                            () => {
                              closeStatus.retry();
                              close();
                            },
                          )
                        }
                      >
                        Remove from Close Friends
                      </button>
                    )}
                    {closeStatus.data.canSend && (
                      <button className="fx-button" onClick={() => setPanel('recommend')}>
                        Recommend a title
                      </button>
                    )}
                  </>
                )}
                {follow}
                <button className="fx-button" onClick={() => setPanel('remove')}>
                  Remove friend
                </button>
                {problem}
              </div>
            </Sheet>
          )}
          {panel === 'remove' && (
            <Sheet title={`Remove @${profile.username} as a friend?`} onClose={close}>
              <button className="fx-button" onClick={close}>
                Cancel
              </button>
              <button
                className="fx-button"
                disabled={busy}
                onClick={() => run(() => api.removeFriend(uid, owner, id), refresh)}
              >
                Remove friend
              </button>
              {problem}
            </Sheet>
          )}
        </>
      ) : (
        <>
          {requests.error ? (
            <ErrorState message={requests.error} retry={requests.retry} />
          ) : request?.from.id === id ? (
            <>
              {(['ACCEPTED', 'DECLINED'] as const).map((status) => (
                <button
                  className="fx-button"
                  key={status}
                  disabled={busy}
                  onClick={() => run(() => api.replyToFriend(uid, owner, request.id, status), refresh)}
                >
                  {status === 'ACCEPTED' ? 'Accept' : 'Decline'}
                </button>
              ))}
            </>
          ) : request ? (
            <button
              className="fx-button"
              disabled={busy}
              onClick={() => run(() => api.cancelFriendRequest(uid, owner, request.id), requests.retry)}
            >
              Cancel request
            </button>
          ) : (
            <button
              className="fx-button fx-primary"
              disabled={busy || requests.loading}
              onClick={() => run(() => api.sendFriendRequest(uid, owner, profile), requests.retry)}
            >
              Add friend
            </button>
          )}
          {follow}
        </>
      )}
      {!panel && problem}
    </div>
  );
}
export function useCloseStatus(owner: string, id: string, friend: boolean) {
  const { api } = useSession();
  return useLoad(`close:${owner}:${id}:${friend}`, (signal) =>
    friend ? api.closeMembership(owner, id, signal) : Promise.resolve(undefined),
  );
}
function Plan({ id, close }: { id: string; close: () => void }) {
  return (
    <WatchPlanComposer
      context={{ viewer: { type: 'friend', id }, place: 'undecided' }}
      onClose={close}
      onBack={close}
      onSaved={close}
      onViewPlans={() => {
        close();
        navigate('/app/plans');
      }}
    />
  );
}
export function Gallery({ films, ranked = false }: { films: Film[]; ranked?:boolean }) {
  return (
    <div className="fx-rank-grid">
      {films.map((f,index) => (
        <Link key={f.kind + f.id} to={titlePath(f.id, f.kind)} aria-label={ranked ? (index+1)+". "+f.title : f.title}>
          {ranked && <span className="fx-sr-only">{index+1}. {f.title}</span>}
          <Poster film={f} />
        </Link>
      ))}
    </div>
  );
}
export function SharedTaste({
  id,
  mutual,
  onPick,
}: {
  id: string;
  mutual: boolean;
  onPick?: (id: string) => void;
}) {
  const { api, user } = useSession();
  const shared = useLoad(`overlap:${user!.id}:${id}`, (signal) => api.profileOverlap(id, signal));
  const saved = useLoad(`pair:${user!.id}:${id}:${mutual}`, (signal) =>
    mutual ? api.pairCollection(user!.externalId, id, signal) : Promise.resolve(undefined),
  );
  const [panel, setPanel] = useState<
    'history' | 'ratings' | 'saved' | 'plan' | 'recommend' | 'episode-messages' | 'recommendations' | null
  >(null);
  const close = () => setPanel(null);
  const data = shared.data;
  const plan = (
    <button className="fx-button" onClick={() => setPanel('plan')}>
      <CalendarPlus size={16} /> Watch Plan
    </button>
  );
  return (
    <>
      {mutual && saved.data && (
        <section className="fx-profile-section">
          <div className="fx-month-bar">
            <h2>Saved for us</h2>
            <button className="fx-text-button" onClick={() => setPanel('saved')}>
              See all {saved.data.agreed.length}
            </button>
          </div>
          {saved.data.agreed.length ? (
            <Gallery films={saved.data.agreed.slice(0, 4)} />
          ) : (
            <p className="fx-muted">Choose your first title together.</p>
          )}
          <div className="fx-profile-actions">
            {plan}
            <button className="fx-button" onClick={() => setPanel('recommend')}>
              <Send size={16} />
              Recommend
            </button>
          </div>
          <h2>Just between us</h2>
          <button className="fx-profile-line fx-text-button" onClick={() => setPanel('history')}>
            Films together &amp; yearly recap
          </button>
          {panel === 'history' && (
            <Sheet title="Films together" onClose={close}>
              <FriendshipFilms id={id} />
            </Sheet>
          )}
          <button className="fx-profile-line fx-text-button" onClick={() => setPanel('episode-messages')}>
            Episode messages
          </button>
          <button className="fx-profile-line fx-text-button" onClick={() => setPanel('recommendations')}>
            Recommendations
          </button>
        </section>
      )}
      {saved.error && <ErrorState message={saved.error} retry={saved.retry} />}
      {shared.error && <ErrorState message={shared.error} retry={shared.retry} />}
      {data && (
        <section className="fx-profile-section">
          {(data.ratings.length > 0 || data.favourites.length > 0) && (
            <button className="fx-overlap" onClick={() => setPanel('ratings')}>
              <strong>In common</strong>
              <span>
                {data.ratings.length} films rated by both of you · {data.favourites.length} shared
                favourites
              </span>
            </button>
          )}
          {!mutual && data.watchlist.length > 0 && (
            <>
              <h2>Your next film night</h2>
              <p className="fx-muted">Films you both want to see</p>
              <Gallery films={data.watchlist.slice(0, 4)} />
            </>
          )}
          <div className="fx-profile-actions">
            {onPick && (
              <button className="fx-button" onClick={() => onPick(id)}>
                <Shuffle size={16} />
                Pick for us
              </button>
            )}
            {!mutual && plan}
          </div>
        </section>
      )}
      {panel === 'plan' && <Plan id={id} close={close} />}
      {panel === 'recommend' && mutual && <Recommend id={id} close={close} />}
      {(panel === 'recommendations' || panel === 'episode-messages') && mutual && (
        <PrivateInbox id={id} kind={panel} close={close} />
      )}
      {panel === 'saved' && mutual && (
        <Sheet title="Saved for us" onClose={close}>
          {saved.data ? (
            <PairLibrary id={id} pair={saved.data} refresh={saved.retry} />
          ) : saved.error ? (
            <ErrorState message={saved.error} retry={saved.retry} />
          ) : (
            <p role="status">Loading…</p>
          )}
        </Sheet>
      )}
      {panel === 'ratings' && data && (
        <Sheet title="In common" onClose={close}>
          <Gallery films={data.favourites} />
          {data.ratings.map((r) => (
            <Link className="fx-profile-line" to={titlePath(r.film.id)} key={r.film.id}>
              {r.film.title} · You {r.mine}/10 · Friend {r.theirs}/10
            </Link>
          ))}
        </Sheet>
      )}
    </>
  );
}

function PairLibrary({
  id,
  pair,
  refresh,
}: {
  id: string;
  pair: Awaited<ReturnType<FlixieApi['pairCollection']>>;
  refresh: () => void;
}) {
  const { api, user } = useSession();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [choosing, setChoosing] = useState(false);
  const [draft] = useState(() => crypto.randomUUID());
  const [choice, setChoice] = useState<Film | null>(null);
  const list = useLoad('candidate:' + user!.id + choosing, (signal) =>
    choosing ? api.watchlist(user!.id, signal) : Promise.resolve([]),
  );
  const candidates = list.data?.filter(
    (f) =>
      ![...pair.agreed, ...pair.pending.map((p) => p.film)].some(
        (other) => other.kind === f.kind && other.id === f.id,
      ),
  );
  async function update(change: Parameters<FlixieApi['changePair']>[2]) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await api.changePair(user!.externalId, id, change);
      refresh();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="fx-memory-form">
      {error && <p role="alert">{error}</p>}
      {pair.agreed.length > 0 && <Gallery films={pair.agreed} />}
      {pair.pending.map((p) => (
        <div className="fx-profile-line" key={p.id}>
          <strong>{p.film.title}</strong>
          {p.note && <p>{p.note}</p>}
          {p.watchedOn && <p>Watched together · {p.watchedOn}</p>}
          {p.mine ? (
            <button
              className="fx-text-button"
              disabled={busy}
              onClick={() => update({ request: p.id, decision: 'cancel' })}
            >
              Cancel invitation
            </button>
          ) : (
            <div className="fx-month-actions">
              <button
                className="fx-button"
                disabled={busy}
                onClick={() => update({ request: p.id, decision: 'accept' })}
              >
                Accept
              </button>
              <button
                className="fx-text-button"
                disabled={busy}
                onClick={() => update({ request: p.id, decision: 'decline' })}
              >
                Decline
              </button>
            </div>
          )}
        </div>
      ))}
      <button className="fx-button" onClick={() => setChoosing(!choosing)}>
        {choosing ? 'Close Watchlist' : 'Choose from your Watchlist'}
      </button>
      {choosing && (
        <>
          {list.error && <ErrorState message={list.error} retry={list.retry} />}
          {candidates?.length === 0 && <p>No other titles to suggest.</p>}
          {candidates && candidates.length > 0 && (
            <>
              <select
                aria-label="Choose a title"
                value={choice ? choice.kind + choice.id : ''}
                onChange={(e) =>
                  setChoice(candidates.find((f) => f.kind + f.id === e.target.value) || null)
                }
              >
                <option value="">Choose a title</option>
                {candidates.map((f) => (
                  <option key={f.kind + f.id} value={f.kind + f.id}>
                    {f.title}
                  </option>
                ))}
              </select>
              <button
                className="fx-button fx-primary"
                disabled={!choice || busy}
                onClick={() => choice && update({ film: choice, draft })}
              >
                Send invitation
              </button>
            </>
          )}
        </>
      )}
      <label>
        <span>
          <input
            type="checkbox"
            checked={pair.sharing}
            disabled={busy}
            onChange={(e) => update({ enabled: e.target.checked })}
          />{' '}
          Watchlist matching
        </span>
        <span className="fx-muted">Both people must opt in to see matches and solo watches.</span>
      </label>
      {pair.matches && pair.both.length > 0 && (
        <>
          <h3>Both saved</h3>
          <Gallery films={pair.both} />
        </>
      )}
      {pair.together.length > 0 && (
        <>
          <h3>Watched together</h3>
          <Gallery films={pair.together} />
        </>
      )}
    </div>
  );
}
