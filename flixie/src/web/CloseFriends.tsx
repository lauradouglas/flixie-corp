import { useState } from 'react';
import { useSession } from './auth';
import { useLoad } from './hooks';
import { useMemberAction } from './MemberAction';
import { AvatarLink, ErrorState, Link, Poster, Sheet } from './components';
import { object, list, number, text, film } from './models';
import { profilePath, titlePath } from './routing';
import type { readMembership } from './closeMembership';
import { useFilmScores } from './filmScores';

export function MatchingInfo() {
  return (
    <p>
      Once you both agree, you’ll see titles you’ve both saved and when one of you watches a title the other
      saved. Either of you can turn matching off in Saved for us.
    </p>
  );
}
export function CloseDecision({
  request,
  changed,
}: {
  request: ReturnType<typeof readMembership>['requests'][number];
  changed: () => void;
}) {
  const { api, user } = useSession(),
    { run, busy, problem } = useMemberAction();
  const decide = (choice: 'accept' | 'decline' | 'cancel') =>
    run(() => api.respondClose(user!.externalId, request.id, choice), changed);
  return (
    <div className="fx-close-request">
      {request.incoming ? (
        <>
          <MatchingInfo />
          <div className="fxt-line">
            <button className="fx-button fx-primary" disabled={busy} onClick={() => decide('accept')}>
              Accept
            </button>
            <button className="fx-button" disabled={busy} onClick={() => decide('decline')}>
              Decline
            </button>
          </div>
        </>
      ) : (
        <button className="fx-button" disabled={busy} onClick={() => decide('cancel')}>
          Cancel request
        </button>
      )}
      {problem}
    </div>
  );
}
export function CloseDirectory({ changed }: { changed: () => void }) {
  const { api, user } = useSession(),
    [id, view] = useState('');
  const result = useLoad('close-list:' + user!.id, (signal) =>
    api.closeDirectory(user!.externalId, signal),
  );
  if (result.error) return <ErrorState message={result.error} retry={result.retry} />;
  if (!result.data) return <p>Loading Close Friends…</p>;
  const { requests, friends } = result.data;
  return (
    <section className="fxt-page fx-close-list">
      {requests.length > 0 && (
        <>
          <h2>Requests</h2>
          {requests.map((r) => (
            <div className="fx-close-row" key={r.id}>
              <AvatarLink person={r.user} />
              <Link to={profilePath(r.user.id)}>{r.user.username}</Link>
              <CloseDecision
                request={r}
                changed={() => {
                  result.retry();
                  changed();
                }}
              />
            </div>
          ))}
        </>
      )}
      <h2>Close Friends</h2>
      {!friends.length && (
        <p>To invite someone, open their profile and choose Friends, then Send Close Friends request.</p>
      )}
      {friends.map((p) => (
        <div className="fx-close-row" key={p.id}>
          <AvatarLink person={p} />
          <Link to={profilePath(p.id)}>{p.username}</Link>
          <button className="fx-button" onClick={() => view(p.id)}>
            Films together
          </button>
        </div>
      ))}
      {id && (
        <Sheet title="Films together" onClose={() => view('')}>
          <FriendshipFilms id={id} />
        </Sheet>
      )}
    </section>
  );
}
export function FriendshipFilms({ id }: { id: string }) {
  const { api, user } = useSession(),
    scores = useFilmScores();
  const [year, select] = useState('');
  const path = '/users/me/close-friends/friendship-films/' + encodeURIComponent(id);
  const result = useLoad(user!.id + path + year, async (signal) =>
    object(await api.request(path + (year ? '?year=' + year : ''), { signal })),
  );
  const { busy, run, problem } = useMemberAction();
  if (result.error) return <ErrorState message={result.error} retry={result.retry} />;
  if (!result.data) return <p>Loading shared films…</p>;
  const data = result.data,
    recap = object(data.recap),
    template = object(recap.template);
  const years = list(data.years).filter((x): x is number => typeof x === 'number');
  const nights = list(data.nights)
    .map(object)
    .filter((n) => n.status === 'accepted' && (!year || text(n.date).startsWith(year + '-')));
  const act = (action: string) =>
    run(
      () =>
        api.request(path + '/recap', {
          method: 'PUT',
          body: {
            action,
            year: template.year,
            ...(action === 'request'
              ? { revision: recap.revision, fields: ['posters', 'genre'].filter((x) => x in template) }
              : { id: recap.id }),
          },
        }),
      result.retry,
    );
  const pending = recap.status === 'pending',
    approved = recap.status === 'approved';
  return (
    <div className="fxt-stack">
      {years.length > 0 && (
        <label>
          Film nights
          <select value={year} onChange={(e) => select(e.target.value)}>
            <option value="">All years</option>
            {years.map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        </label>
      )}
      {number(template.year) && (
        <section>
          <h3>{number(template.year)} together</h3>
          <p>
            {number(template.count)} films across {number(template.nights)} film nights
            {template.genre ? ' · ' + text(template.genre) : ''}
          </p>
          <div className="fxt-line">
            {list(template.posters)
              .map(object)
              .map((p, i) => (
                <div key={i} style={{ width: 64 }}>
                  <Poster film={{ title: text(p.title), posterPath: text(p.posterPath) }} />
                </div>
              ))}
          </div>
          {pending && (
            <p>
              {recap.mine
                ? 'Waiting for your friend to review this recap.'
                : 'Your friend would like to share this recap.'}
            </p>
          )}
          {approved && <p>You both approved this recap.</p>}
          {(pending || approved) && (
            <p>
              Included with the year and totals:{' '}
              {list(recap.fields)
                .map((x) => text(x))
                .join(', ') || 'no extras'}
              .
            </p>
          )}
          {!approved && !pending && (
            <p>Ask before sharing the totals, posters and favourite genre. Both of you must approve.</p>
          )}
          <div className="fxt-line">
            {(approved
              ? ['withdraw']
              : pending
                ? recap.mine
                  ? ['cancel']
                  : ['approve', 'decline']
                : ['request']
            ).map((a) => (
              <button key={a} className="fx-button" disabled={busy} onClick={() => act(a)}>
                {
                  {
                    withdraw: 'Withdraw approval',
                    request: 'Ask to share',
                    approve: 'Approve recap',
                    cancel: 'Cancel request',
                    decline: 'Decline',
                  }[a]
                }
              </button>
            ))}
          </div>
          {problem}
        </section>
      )}
      {!nights.length && <p>Your confirmed film nights will appear here.</p>}
      {nights.map((n) => {
        const movie = film(n.movie);
        return (
          <div className="fxt-row" key={text(n.id)}>
            <Link to={titlePath(movie.id, 'movie')}>{movie.title}</Link>
            <time>{text(n.date)}</time>
            {scores.visible(movie) && number(n.theirScore) && (
              <span>Friend · {number(n.theirScore)}/10</span>
            )}
          </div>
        );
      })}
    </div>
  );
}
