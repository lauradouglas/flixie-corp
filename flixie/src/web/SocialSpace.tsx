import { useEffect, useState } from 'react';
import { useSession } from './auth';
import { useLoad } from './hooks';
import { useMemberAction } from './MemberAction';
import { AvatarLink, ErrorState, Link, Poster } from './components';
import { profilePath } from './routing';
import { list, object, text, number, person, type JsonObject } from './models';
import { GroupSpace } from './GroupSpace';
import './social-space.css';

const topics = [
  '',
  'anime',
  'superheroes',
  'true-crime',
  'k-drama',
  'star-wars',
  'studio-ghibli',
  'cult-classics',
];
export function membershipPath(id: number) {
  if (id > 0) return '/community/genres/' + id + '/membership';
  if (topics[-id]) return '/community/topics/' + topics[-id] + '/membership';
  throw Error('Unknown community.');
}
export function SocialSpace({ groups }: { groups: boolean }) {
  return <section className="fxt-page fx-spaces">{groups ? <GroupSpace /> : <Communities />}</section>;
}

function Communities() {
  const { api, user } = useSession();
  const [id, select] = useState<number>(),
    [search, find] = useState('');
  const directory = useLoad('communities:' + user.id, async (signal) => {
    const publicList = object(await api.request('/community/genres?includeTopics=true', { signal }));
    if (!Array.isArray(publicList.items)) throw Error('Could not load communities.');
    return publicList.items.map(object);
  });
  const privateList = useLoad('private:' + user.id, async (signal) => {
    const all: JsonObject[] = [];
    let after: number | null = null;
    do {
      const page = object(
        await api.request('/community/private' + (after ? '?after=' + after : ''), { signal }),
      );
      all.push(...list(page.items).map(object));
      const next = number(page.nextAfter);
      if (next && after && next >= after) throw Error('Could not load private communities.');
      after = next;
    } while (after);
    return all;
  });
  const rows = [...(privateList.data || []), ...(directory.data || [])].filter(
    (r) => number(r.id) && text(r.name).toLowerCase().includes(search.trim().toLowerCase()),
  );
  const back = () => {
    select(undefined);
    directory.retry();
  };
  if (id) return <Community key={id} id={id} back={back} />;
  return (
    <>
      <h2>Communities</h2>
      <div className="fxt-stack">
        <input
          placeholder="Find a community"
          type="search"
          aria-label="Find a community"
          value={search}
          onChange={(e) => find(e.target.value)}
        />
      </div>
      {[directory, privateList].map((r, i) =>
        r.error ? <ErrorState key={i} message={r.error} retry={r.retry} /> : null,
      )}
      {directory.loading ? <p>Loading communities…</p> : !rows.length && <p>No communities found.</p>}
      {[true, false].map((joined) => {
        const group = rows.filter((row) => (row.joined === true) === joined);
        return group.length ? (
          <section key={String(joined)}>
            <h3>{joined ? 'Your communities' : 'Explore'}</h3>
            <div className="fx-space-grid">
              {group.map((row) => (
                <button key={number(row.id)} className="fx-button" onClick={() => select(number(row.id))}>
                  {text(row.name)}
                  {row.private === true ? ' · Private' : ''}
                </button>
              ))}
            </div>
          </section>
        ) : null;
      })}
    </>
  );
}
function Community({ id, back }: { id: number; back: () => void }) {
  const { api, user } = useSession(),
    base = '/community/spaces/' + id;
  const result = useLoad(user.id + base, async (signal) => object(await api.request(base, { signal })));
  const [thread, open] = useState(''),
    [writing, compose] = useState(false),
    [page, setPage] = useState<string[]>([]);
  const path = base + '/discussions' + (page.length ? '?cursor=' + encodeURIComponent(page.at(-1)) : '');
  const feed = useLoad(user.id + path, async (signal) => object(await api.request(path, { signal })));
  const { busy, run, problem } = useMemberAction();
  const joined = result.data?.joined === true;
  const refresh = () => {
    setPage([]);
    feed.retry();
    compose(false);
    open('');
  };
  if (thread)
    return (
      <Discussion
        key={thread}
        base={base + '/discussions/' + encodeURIComponent(thread)}
        joined={joined}
        back={() => {
          open('');
          feed.retry();
        }}
      />
    );
  return (
    <>
      <button className="fx-text-button" onClick={back}>
        All communities
      </button>
      {result.error ? (
        <ErrorState message={result.error} retry={result.retry} />
      ) : (
        result.data && (
          <>
            <h2>{text(result.data.name)}</h2>
            <div className="fxt-line">
              {joined && (
                <button className="fx-button fx-primary" onClick={() => compose(!writing)}>
                  {writing ? 'Cancel' : 'Start a discussion'}
                </button>
              )}
              {result.data.private !== true && (
                <button
                  className="fx-button"
                  disabled={busy}
                  onClick={() =>
                    run(
                      () => api.request(membershipPath(id), { method: 'PUT', body: { joined: !joined } }),
                      () => {
                        result.retry();
                        refresh();
                      },
                    )
                  }
                >
                  {joined ? 'Leave community' : 'Join community'}
                </button>
              )}
            </div>
            {problem}
            {joined && writing && (
              <Compose base={base} pollAllowed={result.data.canCreatePoll === true} saved={refresh} />
            )}
          </>
        )
      )}
      <h3>Discussions</h3>
      {feed.error ? (
        <ErrorState message={feed.error} retry={feed.retry} />
      ) : feed.loading ? (
        <p>Loading discussions…</p>
      ) : !list(feed.data?.items).length ? (
        <p>No discussions yet.</p>
      ) : (
        list(feed.data.items)
          .map(object)
          .map((row) => (
            <article className="fx-space-item" key={text(row.id)}>
              <Author row={row} />
              <button className="fx-text-button" onClick={() => open(text(row.id))}>
                {row.spoiler === 'none' ? text(row.title) : 'Spoiler discussion'}
              </button>
              <small>
                {row.poll ? 'Poll · ' : ''}
                {number(row.replyCount) ?? 0} {row.replyCount === 1 ? 'reply' : 'replies'}
              </small>
            </article>
          ))
      )}
      <Pages page={page} set={setPage} next={text(feed.data?.nextCursor)} />
    </>
  );
}
function Pages({ page, set, next }: { page: string[]; set: (p: string[]) => void; next: string }) {
  return (
    <div className="fxt-line">
      {page.length > 0 && (
        <button className="fx-button" onClick={() => set(page.slice(0, -1))}>
          Previous
        </button>
      )}
      {next && (
        <button className="fx-button" onClick={() => set([...page, next])}>
          Next
        </button>
      )}
    </div>
  );
}
function Author({ row }: { row: JsonObject }) {
  const p = person(row.user);
  return p.id ? (
    <div className="fxt-line">
      <AvatarLink person={p} small />
      <Link to={profilePath(p.id)}>{p.username}</Link>
    </div>
  ) : null;
}
type Choice = { id: number; kind: 'movie' | 'show'; title: string };
export function pollOptions(items: Choice[]) {
  return items.map((i) => (i.kind === 'movie' ? { movieId: i.id } : { showId: i.id }));
}
function Compose({ base, pollAllowed, saved }: { base: string; pollAllowed: boolean; saved: () => void }) {
  const { api } = useSession(),
    { busy, run, problem } = useMemberAction();
  const [poll, toggle] = useState(false),
    [choices, choose] = useState<Choice[]>([]),
    [title, setTitle] = useState(''),
    [body, setBody] = useState(''),
    [query, type] = useState(''),
    [term, find] = useState(''),
    [spoiler, hide] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => find(query.trim()), 300);
    return () => clearTimeout(t);
  }, [query]);
  const hits = useLoad(base + term, async (signal) => {
    if (term.length < 2) return [];
    const raw = object(await api.request(base + '/titles?q=' + encodeURIComponent(term), { signal }));
    return list(raw.items)
      .map(object)
      .flatMap((r): Choice[] =>
        number(r.id) && (r.kind === 'movie' || r.kind === 'show')
          ? [{ id: number(r.id), kind: r.kind, title: text(r.title) }]
          : [],
      );
  });
  return (
    <form
      className="fxt-stack fx-space-item"
      onSubmit={(e) => {
        e.preventDefault();
        if (poll && (!pollAllowed || choices.length < 2)) return;
        run(
          () =>
            api.request(base + '/discussions', {
              method: 'POST',
              body: {
                title: title.trim(),
                body: body.trim(),
                ...(poll
                  ? { poll: { options: pollOptions(choices) } }
                  : { ...pollOptions(choices)[0], spoiler: spoiler ? 'full' : 'none' }),
              },
            }),
          saved,
        );
      }}
    >
      {pollAllowed && (
        <label className="fxt-row">
          <input
            type="checkbox"
            checked={poll}
            onChange={(e) => {
              toggle(e.target.checked);
              choose([]);
              hide(false);
            }}
          />
          Create a poll
        </label>
      )}
      <label>
        {poll ? 'Poll question' : 'Discussion title'}
        <input
          required
          minLength={3}
          maxLength={180}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      <label>
        {poll ? 'Describe the choices' : 'Start the conversation'}
        <textarea required maxLength={5000} value={body} onChange={(e) => setBody(e.target.value)} />
      </label>
      {choices.map((c) => (
        <button
          key={c.kind + c.id}
          type="button"
          className="fx-button"
          onClick={() => {
            choose(choices.filter((i) => i !== c));
            hide(false);
          }}
        >
          Remove {c.title}
        </button>
      ))}
      {choices.length < (poll ? 10 : 1) && (
        <>
          <label>
            {poll ? 'Choose 2 to 10 films or shows' : 'Link a film or show (optional)'}
            <input type="search" value={query} maxLength={100} onChange={(e) => type(e.target.value)} />
          </label>
          {hits.error && <ErrorState message={hits.error} retry={hits.retry} />}
          {term === query.trim() &&
            hits.data
              ?.filter((i) => !choices.some((c) => i.kind === c.kind && i.id === c.id))
              .map((c) => (
                <button
                  type="button"
                  className="fx-text-button"
                  key={c.kind + c.id}
                  onClick={() => {
                    choose([...choices, c]);
                    type('');
                  }}
                >
                  {c.title} · {c.kind === 'movie' ? 'Film' : 'TV'}
                </button>
              ))}
        </>
      )}
      {!poll && !!choices.length && (
        <label className="fxt-row">
          <input type="checkbox" checked={spoiler} onChange={(e) => hide(e.target.checked)} />
          Contains spoilers
        </label>
      )}
      {problem}
      <button
        className="fx-button fx-primary"
        disabled={busy || !title.trim() || !body.trim() || (poll && choices.length < 2)}
      >
        Post {poll ? 'poll' : 'discussion'}
      </button>
    </form>
  );
}
function Discussion({ base, joined, back }: { base: string; joined: boolean; back: () => void }) {
  const { api, user } = useSession(),
    { busy, run, problem } = useMemberAction();
  const [reveal, show] = useState(false),
    [body, write] = useState(''),
    [page, setPage] = useState<string[]>([]);
  const detail = useLoad(user.id + base + reveal, async (signal) =>
    object(await api.request(base + (reveal ? '?reveal=true' : ''), { signal })),
  );
  const row = detail.data,
    visible = !!row && (row.spoiler === 'none' || reveal),
    poll = object(row?.poll);
  const path =
    base + '/replies?reveal=' + reveal + (page.length ? '&cursor=' + encodeURIComponent(page.at(-1)) : '');
  const replies = useLoad(user.id + path + visible, async (signal) =>
    visible ? object(await api.request(path, { signal })) : null,
  );
  return (
    <>
      <button className="fx-text-button" onClick={back}>
        Back to discussions
      </button>
      {problem}
      {detail.error ? (
        <ErrorState message={detail.error} retry={detail.retry} />
      ) : !row ? (
        <p>Loading discussion…</p>
      ) : !visible ? (
        <section>
          <h2>Spoiler discussion</h2>
          <p>
            {text(object(row.movie ?? row.show).title)}{' '}
            {row.spoiler === 'episode' ? ' · S' + number(row.season) + ' E' + number(row.episode) : ''}
          </p>
          <button className="fx-button" onClick={() => show(true)}>
            Reveal discussion and replies
          </button>
        </section>
      ) : (
        <>
          <h2>{text(row.title)}</h2>
          <Author row={row} />
          <p>{text(row.body)}</p>
          {!!row.poll && (
            <section>
              <h3>
                {number(poll.totalVotes) ?? 0} votes{poll.closedAt ? ' · Closed' : ''}
              </h3>
              {list(poll.options)
                .map(object)
                .map((o) => (
                  <button
                    key={text(o.id)}
                    className="fx-button fx-poll-choice"
                    disabled={!joined || busy || !!poll.closedAt}
                    aria-pressed={poll.selectedOptionId === o.id}
                    onClick={() =>
                      run(
                        () =>
                          api.request(base + '/poll/vote', { method: 'POST', body: { optionId: o.id } }),
                        detail.retry,
                      )
                    }
                  >
                    <Poster film={{ title: text(o.title), posterPath: text(o.posterPath) }} />
                    {text(o.title)} · {number(o.votes)} votes
                    {poll.selectedOptionId === o.id ? ' · Your pick' : ''}
                  </button>
                ))}
              {poll.canClose === true && (
                <button
                  className="fx-text-button"
                  disabled={busy}
                  onClick={() =>
                    run(() => api.request(base + '/poll/close', { method: 'POST', body: {} }), detail.retry)
                  }
                >
                  Close poll
                </button>
              )}
            </section>
          )}
          <h3>Replies</h3>
          {replies.error ? (
            <ErrorState message={replies.error} retry={replies.retry} />
          ) : replies.loading ? (
            <p>Loading replies…</p>
          ) : (
            list(replies.data?.items)
              .map(object)
              .map((r) => (
                <article key={text(r.id)} className="fx-space-item">
                  <Author row={r} />
                  <p>{text(r.body)}</p>
                </article>
              ))
          )}
          <Pages page={page} set={setPage} next={text(replies.data?.nextCursor)} />
          {joined ? (
            <form
              className="fxt-stack"
              onSubmit={(e) => {
                e.preventDefault();
                if (body.trim())
                  run(
                    () =>
                      api.request(base + '/replies', {
                        method: 'POST',
                        body: { body: body.trim(), reveal },
                      }),
                    () => {
                      write('');
                      replies.retry();
                    },
                  );
              }}
            >
              <label>
                Your reply
                <textarea required maxLength={3000} value={body} onChange={(e) => write(e.target.value)} />
              </label>
              <button disabled={busy || !body.trim()} className="fx-button fx-primary">
                Reply
              </button>
            </form>
          ) : (
            <p>Join the community to reply or vote.</p>
          )}
        </>
      )}
    </>
  );
}
