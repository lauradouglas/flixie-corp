import { useFilmScores } from './filmScores';
import { useEffect, useRef, useState } from 'react';
import { useSession } from './auth';
import { Avatar, Link } from './components';
import { errorMessage, useLoad } from './hooks';
import { type Plan } from './models';
import { createPlanSchedule, localCalendarDay } from './watchPlanCreation';
import { calendarHref, planPlace, planSchedule } from './watchPlanPresentation';
import { PlanFilmSearch } from './PlanFilmSearch';
import { websiteAnalytics } from '../websiteAnalytics';
import { navigate } from './routing';
import './plan-participation.css';

function InvitePeople({ plan, send }: { plan: Plan; send: (ids: string[]) => void }) {
  const { api, user } = useSession(),
    friends = useLoad('plan-friends:' + user!.id, (signal) => api.profileFriends(signal));
  const [ids, select] = useState<string[]>([]);
  const eligible = friends.data?.filter((f) => !plan.people.some((p) => p.id === f.id));
  if (friends.loading) return <p>Loading friends…</p>;
  if (friends.error)
    return (
      <button className="fx-button" onClick={friends.retry}>
        Retry friends
      </button>
    );
  return (
    <>
      <p>
        {eligible?.length
          ? 'Choose new guests. They’ll see the message, people and arrangements.'
          : 'No other eligible friends. You can share a private link.'}
      </p>
      {eligible?.map((friend) => (
        <label key={friend.id}>
          <input
            type="checkbox"
            checked={ids.includes(friend.id)}
            disabled={!ids.includes(friend.id) && ids.length + plan.people.length >= 21}
            onChange={(e) =>
              select(e.target.checked ? [...ids, friend.id] : ids.filter((id) => id !== friend.id))
            }
          />
          <Avatar person={friend} />
          {friend.username}
        </label>
      ))}
      {!!ids.length && (
        <button className="fx-button fx-primary" onClick={() => send(ids)}>
          Send {ids.length} {ids.length === 1 ? 'invitation' : 'invitations'}
        </button>
      )}
    </>
  );
}

type Panel = 'details' | 'seen' | 'log' | 'add' | 'link' | 'invite' | 'leave' | 'cancel' | '';
interface Props {
  plan: Plan;
  replace: (p: Plan) => void;
  repeat?: (ids: string[]) => void;
  changed?: () => void;
}
export function PlanParticipation({ plan: p, replace, repeat, changed }: Props) {
  const { api, user } = useSession();
  const id = user!.id,
    uid = user!.externalId,
    owner = p.ownerId === id,
    me = p.people.find((person) => person.id === id);
  const going = p.people.filter((person) => person.response === 'joined' || person.response === 'included');
  const joined = going.some((person) => person.id === id);
  const guests = p.people.filter((person) => person.id !== p.ownerId);
  const allDeclined = guests.length > 0 && guests.every((person) => person.response === 'declined');
  const watchedTogether = p.placeKind !== 'separately' && p.people.some((person) => person.logged);
  const planning = !watchedTogether && !me?.logged;
  const proposal = planning ? p.proposal : null;
  const chosen = p.selectedMovieId,
    locked = p.people.some((person) => person.logged);
  const voting = !chosen && p.films.length > 1;
  const when = proposal
    ? planSchedule({ date: proposal.at, dateOnly: proposal.dateOnly })
    : planSchedule(p);
  const place = proposal
    ? planPlace({ ...p, location: proposal.venue, placeKind: proposal.kind, hostId: proposal.hostId })
    : planPlace(p);
  const [picks, setPicks] = useState(p.votes?.[id] ?? []),
    [panel, show] = useState<Panel>(
      new URLSearchParams(location.search).get('suggest') === '1' ? 'details' : '',
    );
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [link, setLink] = useState('');
  const at = proposal ? proposal.at : p.date;
  const dateOnly = proposal ? proposal.dateOnly : p.dateOnly;
  const [day, setDay] = useState(
      at ? (dateOnly ? new Date(at).toISOString().slice(0, 10) : localCalendarDay(new Date(at))) : '',
    ),
    [time, setTime] = useState(at && !dateOnly ? when.time : ''),
    [kind, setKind] = useState(proposal?.kind || p.placeKind || 'undecided'),
    [venue, setVenue] = useState(proposal?.venue ?? p.location),
    [host, setHost] = useState(proposal ? proposal.hostId : p.hostId);
  const [rating, setRating] = useState(''),
    [notes, setNotes] = useState(''),
    [cinema, setCinema] = useState(p.placeKind === 'cinema'),
    [watched, setWatched] = useState('');
  const writing = useRef(false),
    active = useRef(true),
    solo = useRef(crypto.randomUUID());
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const ratingPreference = useFilmScores();
  const reveal =
    !ratingPreference.enabled || (!!chosen && ratingPreference.visible({ id: chosen, kind: 'movie' }));
  if (!me || !p.revision) return null;
  const canInvite =
    owner &&
    !p.arranged &&
    !p.groupId &&
    !locked &&
    !p.people.some((person) => person.missed) &&
    p.people.length < 21;
  const canConfirm =
    planning &&
    owner &&
    !!chosen &&
    !allDeclined &&
    (!p.confirmed || !!proposal) &&
    (going.length > 1 || p.arranged || (!p.openInvite && p.people.length === 1)) &&
    (p.arranged || going.every((person) => (proposal?.approvals ?? p.confirmedFor)?.includes(person.id)));
  const scores = !reveal
    ? []
    : going.filter((x) => x.logged && x.recapRating != null).map((x) => x.recapRating!);
  const attendees = going.filter((person) => person.id !== id).map((person) => person.id);
  const linkActive = p.inviteExpiresAt && Date.parse(p.inviteExpiresAt) > Date.now();
  const logAvailable =
    !!chosen &&
    !me.logged &&
    !allDeclined &&
    (going.length > 1 || p.arranged || (!p.openInvite && !guests.length));
  const approve = proposal && !proposal.approvals.includes(id);
  function toggle(value: Panel) {
    if (value === 'seen' && panel !== 'seen') setWatched(localCalendarDay());
    if (value === 'log' && panel !== 'log') setWatched('');
    if (value === 'details' && panel !== 'details') {
      setDay(
        at ? (dateOnly ? new Date(at).toISOString().slice(0, 10) : localCalendarDay(new Date(at))) : '',
      );
      setTime(at && !dateOnly ? when.time : '');
      setKind(proposal?.kind || p.placeKind || 'undecided');
      setVenue(proposal ? proposal.venue : p.location);
      setHost(proposal ? proposal.hostId : p.hostId);
    }
    show(panel === value ? '' : value);
    setError('');
    setNotice('');
  }
  async function save(action: string, fields: Record<string, unknown> = {}, next: Panel = '') {
    if (writing.current) return;
    writing.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (action === 'refresh') {
        const latest = await api.watchPlan(uid, p.id);
        if (active.current) {
          replace(latest);
          setPicks(latest.votes?.[id] ?? []);
          show('');
          setLink('');
        }
        return;
      }
      if (action === 'propose')
        fields = {
          id: crypto.randomUUID(),
          schedule: createPlanSchedule(day, time),
          where: {
            kind,
            hostId: kind === 'home' ? host : null,
            venue: kind === 'cinema' ? venue.trim() : '',
          },
        };
      const endpoint = action === 'link' || action === 'solo' || action === 'log' ? action : 'change';
      const result = await api.writePlan(
        uid,
        p,
        endpoint,
        endpoint === 'change' ? { action, ...fields } : fields,
      );
      if (!active.current) return;
      if (action === 'solo') {
        changed?.();
        navigate('/app/plans?plan=' + encodeURIComponent(result.plan.id));
        return;
      }
      replace(result.plan);
      changed?.();
      show(next);
      if (action === 'link') setLink(location.origin + '/app/plans?invite=1#' + result.token);
      if (action === 'revokeInvite') setLink('');
      if (action === 'addMovie' || action === 'vote') setPicks(result.plan.votes?.[id] ?? []);
      setNotice(
        action === 'log'
          ? 'Your watch is saved.'
          : action === 'link'
            ? 'Private link ready. Nothing has been sent.'
            : 'Plan updated.',
      );
      const event = (
        { join: 'accepted', vote: 'voted', confirm: 'scheduled', log: 'logged' } as Record<string, string>
      )[action];
      if (event && !(action === 'join' && joined)) websiteAnalytics().capture('watch_plan_' + event);
      if (
        action === 'log' &&
        result.plan.people.every((x) => x.logged || x.missed || x.response === 'declined')
      )
        websiteAnalytics().capture('watch_plan_completed');
    } catch (e) {
      if (active.current) setError(errorMessage(e));
    } finally {
      writing.current = false;
      if (active.current) setBusy(false);
    }
  }
  const button = (text: string, fn: () => void, primary = false) => (
    <button type="button" className={'fx-button' + (primary ? ' fx-primary' : '')} onClick={fn}>
      {text}
    </button>
  );
  const join = () =>
    save('join', {
      agreeProposalId: proposal?.id ?? null,
      ...(p.confirmed && !proposal ? { agreeCurrent: true } : {}),
    });
  return (
    <fieldset disabled={busy} className="fx-plan-controls" aria-label="Your Watch Plan actions">
      {p.note && <p>{p.note}</p>}
      {proposal && p.status === 'active' && (
        <div className="fx-plan-change">
          <strong>{p.confirmed ? 'Proposed change' : 'Proposed arrangement'}</strong>
          <p>
            {when.date}
            {proposal.at && !proposal.dateOnly ? ' · ' + when.time : ''} · {place}
          </p>
          {joined && (
            <small>
              {going.filter((person) => proposal.approvals.includes(person.id)).length} of {going.length}{' '}
              agreed
            </small>
          )}
        </div>
      )}
      {me.logged && (
        <>
          <h3>Your film night</h3>
          <p>
            {me.watchedAt
              ? 'Watched on ' + new Date(me.watchedAt).toLocaleDateString('en-GB')
              : 'Watch date unknown'}
          </p>
          {!reveal && <p>Rate the film to see group scores.</p>}
          {scores.length > 0 && (
            <strong>
              {(scores.reduce((a, b) => a + b) / scores.length).toFixed(1)}/10 · {scores.length} shared
              ratings
            </strong>
          )}
          {going
            .filter((person) => person.logged)
            .map((person) => (
              <p key={person.id}>
                {person.username} ·{' '}
                {reveal && person.recapRating ? person.recapRating + '/10' : 'Watch logged'}
                {person.hasReview ? ' · Review available' : ''}
              </p>
            ))}
          <Link
            className="fx-button"
            to={me.watchEntryId ? '/app/diary?entry=' + encodeURIComponent(me.watchEntryId) : '/app/diary'}
          >
            {me.watchEntryId ? (me.hasReview ? 'Edit review' : 'Write a review') : 'View my diary'}
          </Link>
          {repeat && button('Plan another night', () => repeat(attendees), true)}
        </>
      )}
      {p.status === 'active' && (
        <>
          {!joined && !p.arranged && (
            <>
              {me.response === 'declined' && (
                <p>Updates are off. Rejoin to agree to the current details.</p>
              )}
              {button(
                me.response === 'declined'
                  ? me.previewOnly
                    ? 'Rejoin to review details'
                    : 'Rejoin & agree details'
                  : at
                    ? 'Join & agree date'
                    : (proposal?.kind ?? p.placeKind) !== 'undecided'
                      ? 'Join & agree place'
                      : 'Join plan',
                join,
                true,
              )}
              {me.response === 'pending' &&
                button('Join & suggest another date', () =>
                  save('join', { agreeProposalId: null }, 'details'),
                )}
              {me.response === 'pending' && button('Not this time', () => save('decline'))}
            </>
          )}
          {joined && (
            <>
              {owner && allDeclined && (
                <>
                  <p>
                    {guests.length === 1
                      ? guests[0].username + ' can’t make it.'
                      : 'Everyone else declined.'}{' '}
                    Your invitation history stays here.
                  </p>
                  {button('Make a solo plan', () => save('solo', { id: solo.current }), true)}
                </>
              )}
              {me.logged &&
                p.people.length > 1 &&
                (me.canShareRating || me.shareRating) &&
                button(me.shareRating ? 'Stop sharing my rating' : 'Share my rating with this plan', () =>
                  save('shareRating', { enabled: !me.shareRating }),
                )}
              {!locked && !chosen && (
                <>
                  {voting && (
                    <>
                      <h3>What are we watching?</h3>
                      <p>
                        {going.filter((person) => p.votes?.[person.id]).length} of {going.length} voted.
                        Clear all picks to abstain.
                      </p>
                    </>
                  )}
                  {p.films.map((f) => (
                    <div key={f.id} className="fx-film-vote">
                      {voting && (
                        <label>
                          <input
                            type="checkbox"
                            checked={picks.includes(f.id)}
                            onChange={(e) =>
                              setPicks(
                                e.target.checked ? [...picks, f.id] : picks.filter((n) => n !== f.id),
                              )
                            }
                          />
                          {f.title}
                          {f.runtime ? ' · ' + f.runtime + ' min' : ''}
                        </label>
                      )}
                      {voting && (
                        <small>
                          {going
                            .filter((person) => p.votes?.[person.id]?.includes(f.id))
                            .map((person) => person.username)
                            .join(', ') || 'No picks yet'}
                        </small>
                      )}
                      {owner && button('Choose ' + f.title, () => save('chooseMovie', { movieId: f.id }))}
                    </div>
                  ))}
                  {voting &&
                    button(
                      picks.length ? 'Save my picks' : 'Abstain',
                      () => save('vote', { movieIds: picks }),
                      true,
                    )}
                </>
              )}
              {!locked &&
                p.films.length < 5 &&
                !chosen &&
                button(
                  p.films.length ? 'Suggest another film' : 'Add a film',
                  () => toggle('add'),
                  !p.films.length,
                )}
              {!chosen && panel === 'add' && (
                <PlanFilmSearch
                  films={p.films}
                  add={(film) => void save('addMovie', { movieId: film.id })}
                />
              )}
              {approve &&
                button('Agree to proposed details', () => save('agree', { proposalId: proposal.id }), true)}
              {p.confirmed &&
                proposal &&
                button('Keep current arrangement', () => save('keepCurrent', { proposalId: proposal.id }))}
              {canConfirm &&
                button(
                  p.confirmed ? 'Confirm change' : 'Confirm plan',
                  () => save('confirm', { proposalId: proposal?.id ?? null }),
                  true,
                )}
              {planning &&
                p.confirmed &&
                !proposal &&
                !p.arranged &&
                !p.confirmedFor?.includes(id) &&
                button('Agree to current arrangement', join, true)}
              {planning &&
                p.confirmed &&
                !!chosen &&
                p.date &&
                p.confirmedFor?.includes(id) &&
                !me.logged &&
                !me.missed &&
                !allDeclined && (
                  <a className="fx-button" href={calendarHref(p)} download="flixie-film-night.ics">
                    Add to calendar
                  </a>
                )}
              {logAvailable && (
                <>
                  <div className="fx-plan-log-choice">
                    <button
                      type="button"
                      className="fx-button fx-primary"
                      aria-label="Already seen"
                      aria-expanded={panel === 'seen'}
                      onClick={() => toggle('seen')}
                    >
                      <span>Already seen</span>
                      <small>Rate today’s watch</small>
                    </button>
                    <button
                      type="button"
                      className="fx-button"
                      aria-label="Log my watch"
                      aria-expanded={panel === 'log'}
                      onClick={() => toggle('log')}
                    >
                      <span>Log my watch</span>
                      <small>Pick a date or leave it open</small>
                    </button>
                  </div>
                  {(panel === 'log' || panel === 'seen') && (
                    <>
                      {panel === 'seen' && (
                        <>
                          <p>
                            {!watched ? 'Date unknown' : watched === localCalendarDay() ? 'Today' : watched}{' '}
                            · Only your watch will be logged.
                          </p>
                          <fieldset className="fx-watch-rating">
                            <legend>Your rating (optional)</legend>
                            <div className="fx-watch-rating-grid">
                              {Array.from({ length: 10 }, (_, i) => {
                                const value = String(i + 1);
                                return (
                                  <label key={value} className="fx-watch-rating-option">
                                    <input
                                      type="radio"
                                      name="seen-rating"
                                      value={value}
                                      checked={rating === value}
                                      aria-label={`Rate ${value} out of 10`}
                                      onChange={() => setRating(value)}
                                    />
                                    <span>{value}</span>
                                  </label>
                                );
                              })}
                            </div>
                            {rating && button('Clear rating', () => setRating(''))}
                          </fieldset>
                        </>
                      )}
                      <details key={panel} className="fx-plan-log-details" open={panel === 'log'}>
                        <summary>
                          {panel === 'log' ? 'Your watch details' : 'Change date or add details'}
                        </summary>
                        <label className="fx-plan-input">
                          Actual watch date (leave blank if unknown)
                          <input
                            type="date"
                            max={localCalendarDay()}
                            value={watched}
                            onChange={(e) => setWatched(e.target.value)}
                          />
                        </label>
                        {panel === 'log' && (
                          <label className="fx-plan-input">
                            Rating
                            <select value={rating} onChange={(e) => setRating(e.target.value)}>
                              <option value="">No rating</option>
                              {Array.from({ length: 10 }, (_, i) => (
                                <option key={i} value={i + 1}>
                                  {i + 1}/10
                                </option>
                              ))}
                            </select>
                          </label>
                        )}{' '}
                        <label className="fx-plan-input">
                          Private notes
                          <textarea
                            maxLength={2000}
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                          />
                        </label>
                        <label>
                          <input
                            type="checkbox"
                            checked={cinema}
                            onChange={(e) => setCinema(e.target.checked)}
                          />
                          Watched at the cinema
                        </label>
                      </details>
                      {button(
                        'Save my watch',
                        () =>
                          save('log', {
                            movieId: chosen,
                            watchedAt: watched ? new Date(watched + 'T00:00:00').toISOString() : null,
                            watchedAtCinema: cinema,
                            rating: rating ? Number(rating) : null,
                            notes: notes || null,
                            recommended: null,
                          }),
                        true,
                      )}
                    </>
                  )}
                </>
              )}
              {planning && button('Suggest a date or place', () => toggle('details'))}
              {planning && panel === 'details' && (
                <>
                  <label className="fx-plan-input">
                    Proposed date (blank for flexible)
                    <input
                      type="date"
                      min={localCalendarDay()}
                      value={day}
                      onChange={(e) => {
                        setDay(e.target.value);
                        if (!e.target.value) setTime('');
                      }}
                    />
                  </label>
                  <label className="fx-plan-input">
                    Local time (optional)
                    <input
                      type="time"
                      value={time}
                      disabled={!day}
                      onChange={(e) => setTime(e.target.value)}
                    />
                  </label>
                  <label className="fx-plan-input">
                    Place
                    <select value={kind} onChange={(e) => setKind(e.target.value)}>
                      <option value="home">Home</option>
                      <option value="cinema">Cinema</option>
                      <option value="separately">Separately</option>
                      <option value="undecided">Decide together</option>
                    </select>
                  </label>
                  {kind === 'home' && (
                    <label className="fx-plan-input">
                      Host
                      <select value={host ?? ''} onChange={(e) => setHost(e.target.value || null)}>
                        <option value="">Choose a host</option>
                        {going.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.username}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {kind === 'cinema' && (
                    <label className="fx-plan-input">
                      Cinema
                      <input value={venue} maxLength={150} onChange={(e) => setVenue(e.target.value)} />
                    </label>
                  )}
                  {button(day ? 'Send proposal' : 'Suggest flexible date', () => save('propose'), true)}
                </>
              )}
              {!locked &&
                !!chosen &&
                p.films.length < 5 &&
                button('Suggest another film', () => toggle('add'))}
              {chosen && panel === 'add' && (
                <PlanFilmSearch
                  films={p.films}
                  add={(film) => void save('addMovie', { movieId: film.id })}
                />
              )}
              {canInvite && (
                <>
                  {button(allDeclined ? 'Invite someone else' : 'Invite more friends', () =>
                    toggle('invite'),
                  )}
                  {panel === 'invite' && (
                    <InvitePeople
                      plan={p}
                      send={(friendIds) => void save('inviteFriends', { friendIds })}
                    />
                  )}
                  {button(
                    'Preview & share link',
                    () => toggle('link'),
                    p.openInvite && !guests.length && !linkActive,
                  )}
                  {panel === 'link' && (
                    <>
                      <p>
                        Guests will see @{user!.username},{' '}
                        {p.films.map((f) => f.title).join(', ') || 'film to decide'}, {when.date}
                        {at && !dateOnly ? ' · ' + when.time : ''} and the type of place. Joining reveals
                        the message, people and arrangements. One person can respond within seven days.
                      </p>
                      {link && linkActive ? (
                        <>
                          {button(
                            'Copy private link',
                            () =>
                              void navigator.clipboard
                                .writeText(link)
                                .then(() => setNotice('Link copied.'))
                                .catch(() => setError('Couldn’t copy this link.')),
                          )}
                          {navigator.share &&
                            button(
                              'Share link',
                              () =>
                                void navigator
                                  .share({ url: link })
                                  .catch(() => setNotice('Sharing closed.')),
                            )}
                        </>
                      ) : (
                        button(
                          linkActive ? 'Replace existing link' : 'Create private link',
                          () => save('link', {}, 'link'),
                          true,
                        )
                      )}
                    </>
                  )}
                </>
              )}
              {owner && linkActive && button('Revoke invitation link', () => save('revokeInvite'))}
              {logAvailable && !me.missed && button('I didn’t make it', () => save('missed'))}
              {planning &&
                (owner || !p.arranged) &&
                button(owner ? 'Cancel this plan' : 'Leave plan', () => toggle(owner ? 'cancel' : 'leave'))}
              {(panel === 'cancel' || panel === 'leave') && (
                <>
                  <p>
                    {owner ? 'This closes the plan for everyone.' : 'This stops your updates.'} Diary
                    entries stay saved.
                  </p>
                  {button('Keep plan', () => show(''))}
                  {button(owner ? 'Confirm cancellation' : 'Confirm leaving', () =>
                    save(owner ? 'cancel' : 'decline'),
                  )}
                </>
              )}
            </>
          )}
        </>
      )}
      {(busy || notice) && <p role="status">{busy ? 'Saving…' : notice}</p>}
      {error && (
        <>
          <p role="alert">{error}</p>
          {button('Refresh current plan', () => save('refresh'))}
        </>
      )}
    </fieldset>
  );
}
