import { PlanFilmSearch } from './PlanFilmSearch';
import { websiteAnalytics } from '../websiteAnalytics';
import PickProgress from './PickProgress';
import { Loading } from './Loading';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, CalendarPlus, Send } from 'lucide-react';
import { useSession } from './auth';
import { Avatar, ErrorState, FilmMeta, Poster, Sheet } from './components';
import { useAudienceDirectory } from './useAudienceDirectory';
import { errorMessage } from './hooks';
import type { Film, Plan } from './models';
import {
  createPlanInput,
  localCalendarDay,
  WatchPlanSubmission,
  type PickPlanContext,
  type PlanPlaceKind,
} from './watchPlanCreation';
import { WatchPlanPreview } from './WatchPlans';
import './watch-plan-composer.css';

export default function WatchPlanComposer({
  film,
  mode,
  repeat,
  context,
  fromTitle = false,
  onBack,
  onClose,
  onSaved,
  onViewPlans,
}: {
  mode?: 'one' | 'poll' | 'later';
  repeat?: string[];
  fromTitle?: boolean;
  film?: Film;
  context: PickPlanContext;
  onBack: () => void;
  onClose: () => void;
  onSaved: () => void;
  onViewPlans: () => void;
}) {
  const { api, user } = useSession();
  const owner = useRef({ uid: user!.externalId, id: user!.id }),
    active = useRef(true),
    attempt = useRef(new WatchPlanSubmission()),
    draftId = useRef(crypto.randomUUID());
  const [films, setFilms] = useState<Film[]>(film ? [film] : []);
  const [query, setQuery] = useState(''),
    [note, setNote] = useState(''),
    [arranged, setArranged] = useState(false);
  const [audience, setAudience] = useState<'solo' | 'friends' | 'group' | 'link'>(
    repeat?.length || fromTitle
      ? 'friends'
      : context.viewer.type === 'solo'
        ? 'solo'
        : context.viewer.type === 'friend'
          ? 'friends'
          : 'group'
  );
  const [friendIds, setFriendIds] = useState<string[]>(
      context.viewer.type === 'friend' ? [context.viewer.id] : []
    ),
    [groupId, setGroupId] = useState(context.viewer.type === 'group' ? context.viewer.id : '');
  const {friends, groups, group, loading: directoryLoading, error: directoryError, retry} =
    useAudienceDirectory(owner.current, audience === 'link' ? 'solo' : audience, groupId);
  const restored = useRef(false);
  useEffect(() => {
    if (!restored.current && audience === 'friends' && !directoryLoading && !directoryError && repeat) {
      restored.current = true;
      setFriendIds(friends.filter((person) => repeat.includes(person.id)).map((p) => p.id));
    }
  }, [audience, friends, directoryLoading, directoryError, repeat]);
  const [place, setPlace] = useState<PlanPlaceKind>(context.place),
    [hostId, setHostId] = useState(owner.current.id),
    [venue, setVenue] = useState(''),
    [day, setDay] = useState(''),
    [time, setTime] = useState('');
  const [busy, setBusy] = useState(false),
    [uncertain, setUncertain] = useState(false),
    [error, setError] = useState(''),
    [saved, setSaved] = useState<Plan | null>(null);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const invitees =
      audience === 'group'
        ? (group?.members.filter((p) => p.id !== owner.current.id) ?? [])
        : audience === 'friends'
          ? (friends ?? []).filter((p) => friendIds.includes(p.id))
          : [];
  const participants = [user!, ...invitees];
  const unavailable =
    audience === 'group'
      ? !!groupId && !group
      : audience === 'friends'
        ? friendIds.some((id) => !friends?.some((p) => p.id === id))
        : false;
  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await attempt.current.save(
        () =>
          createPlanInput({
            id: draftId.current,
            ownerId: owner.current.id,
            films,
            later: mode === 'later',
            note,
            arranged,
            audience,
            friendIds,
            groupId,
            friends: friends ?? [],
            groups: group ? [group] : [],
            place,
            hostId,
            venue,
            day,
            time,
          }),
        (input) => api.createWatchPlan(owner.current.uid, owner.current.id, input)
      );
      if (active.current) {
        setSaved(result);
        onSaved();
        websiteAnalytics().capture('watch_plan_created');
        if (repeat) websiteAnalytics().capture('watch_plan_repeated');
      }
    } catch (error) {
      if (active.current) {
        setError(errorMessage(error));
        setUncertain(attempt.current.snapshot !== null);
      }
    } finally {
      if (active.current) setBusy(false);
    }
  }
  if (saved)
    return (
      <WatchPlanPreview plan={saved} created onChanged={onSaved} onClose={onClose} onViewPlans={onViewPlans} />
    );
  return (
    <Sheet
      title="Make it a film night"
      presentation="modal"
      mobileFullScreen
      className="fx-plan-compose"
      dismissible={!busy}
      onClose={onClose}
    >
      <div className="fx-plan-compose-body">
        {!fromTitle && !mode && <PickProgress current={3} />}
        {films.map((item) => (
          <div key={item.id} className="fx-plan-compose-film">
            <Poster film={item} />
            <div>
              <h3>{item.title}</h3>
              <FilmMeta film={item} />
              {mode && (
                <button
                  className="fx-button"
                  disabled={busy || uncertain}
                  onClick={() => setFilms(films.filter((f) => f.id !== item.id))}
                >
                  Remove film
                </button>
              )}
            </div>
          </div>
        ))}
        {mode === 'later' && !films.length && <p>Add your films after you’ve planned the night.</p>}
        {mode && mode !== 'later' && films.length < (mode === 'poll' ? 5 : 1) && !busy && !uncertain && (
          <PlanFilmSearch films={films} add={(f) => setFilms([...films, f])} />
        )}
        {repeat && <p>Only current friends are preselected. Review who to invite before saving.</p>}
        <form id="fx-plan-compose-form" onSubmit={(e) => void save(e)}>
          <fieldset disabled={busy || uncertain}>
            <legend>Who’s coming?</legend>
            <div className="fx-plan-audience" role="group" aria-label="Plan audience">
              {(['solo', 'friends', 'group', 'link'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  className="fx-button"
                  aria-pressed={audience === value}
                  onClick={() => {
                    setAudience(value);
                    if (value !== 'group') setGroupId('');
                    setHostId(owner.current.id);
                  }}
                >
                  {{ solo: 'Just me', friends: 'Invite friends', group: 'My group', link: 'Private link' }[value]}
                </button>
              ))}
            </div>
            {audience === 'friends' && (
              <>
                <label className="fx-plan-input">
                  Find friends · {invitees.length} selected
                  <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
                </label>
                {!!friends?.length && (
                  <ul className="fx-plan-friend-choices">
                    {friends
                      .filter((person) =>
                        (person.username + ' ' + person.firstName).toLowerCase().includes(query.toLowerCase())
                      )
                      .map((person) => (
                        <li key={person.id}>
                          <label>
                            <input
                              type="checkbox"
                              checked={friendIds.includes(person.id)}
                              disabled={!friendIds.includes(person.id) && friendIds.length >= 20}
                              onChange={(e) => {
                                setFriendIds(
                                  e.target.checked
                                    ? [...friendIds, person.id]
                                    : friendIds.filter((id) => id !== person.id)
                                );
                                if (!e.target.checked && hostId === person.id) setHostId(owner.current.id);
                              }}
                            />
                            <Avatar person={person} />
                            <span>
                              <strong>{person.firstName || person.username}</strong>
                              {person.firstName && <small>@{person.username}</small>}
                            </span>
                          </label>
                        </li>
                      ))}
                  </ul>
                )}
                {!directoryLoading && !directoryError && !friends?.length && (
                  <p>No friends to invite yet. You can save a plan just for you.</p>
                )}
              </>
            )}
            {audience === 'group' && (
              <>
                <label className="fx-plan-input">
                  Choose your group
                  <select
                    value={groupId}
                    onChange={(e) => {
                      setGroupId(e.target.value);
                      setHostId(owner.current.id);
                    }}
                  >
                    <option value="">Choose a group</option>
                    {groups?.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name} · {'memberCount' in g ? g.memberCount : g.members.length} people
                      </option>
                    ))}
                  </select>
                </label>
                {!directoryLoading && !directoryError && !groups?.length && (
                  <p>No eligible groups yet. Invite individual friends instead.</p>
                )}
              </>
            )}
            {audience === 'friends' && invitees.length > 0 && (
              <label>
                <input type="checkbox" checked={arranged} onChange={(e) => setArranged(e.target.checked)} />{' '}
                Already arranged outside Flixie
              </label>
            )}
            {audience === 'link' && <p>Preview your private link after saving. Nothing is sent automatically.</p>}
            {directoryLoading && <Loading layout="rows" count={2} label="Loading your people…" />}
            {directoryError && (
              <ErrorState message={directoryError} retry={retry} />
            )}
            {unavailable && !directoryLoading && !directoryError && (
              <p role="alert">Your earlier selection is unavailable. Choose who to invite again.</p>
            )}
            {(audience === 'solo' || audience === 'group') && (
              <div className="fx-pick-viewers">
                {participants.map((person) => (
                  <span key={person.id}>
                    <Avatar person={person} />
                    <span>{person.id === owner.current.id ? 'You' : person.firstName || person.username}</span>
                  </span>
                ))}
              </div>
            )}
            <div className="fx-plan-compose-details">
              <h3>The plan</h3>
              <p className="fx-small fx-muted">Date, time and place can stay undecided.</p>
              <div className="fx-plan-compose-fields">
                <label className="fx-plan-input">
                  Date <span className="fx-muted">Optional</span>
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
                  Time <span className="fx-muted">Optional · your local time</span>
                  <input type="time" disabled={!day} value={time} onChange={(e) => setTime(e.target.value)} />
                </label>
              </div>
              <label className="fx-plan-input">
                Where?
                <select value={place} onChange={(e) => setPlace(e.target.value as PlanPlaceKind)}>
                  <option value="undecided">Decide together</option>
                  <option value="home">At home</option>
                  <option value="cinema">At the cinema</option>
                  <option value="separately">From different places</option>
                </select>
              </label>
              {place === 'home' && (
                <label className="fx-plan-input">
                  Who’s hosting?
                  <select value={hostId} onChange={(e) => setHostId(e.target.value)}>
                    <option value="">Decide together</option>
                    {participants.map((person) => (
                      <option key={person.id} value={person.id}>
                        {person.id === owner.current.id ? 'Me' : person.firstName || person.username}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {place === 'cinema' && (
                <label className="fx-plan-input">
                  Cinema <span className="fx-muted">Optional</span>
                  <input
                    type="text"
                    maxLength={150}
                    value={venue}
                    onChange={(e) => setVenue(e.target.value)}
                    placeholder="Choose a cinema together"
                  />
                </label>
              )}
              {audience !== 'solo' && (
                <label className="fx-plan-input">
                  Message (optional)
                  <input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
                </label>
              )}
            </div>
          </fieldset>
        </form>
        {error && <ErrorState message={error} />}
        {uncertain && (
          <p role="status">
            This invitation may already be saved. Retry sends the same plan, without inviting anyone twice. You can
            also check Watch Plans before starting another.
          </p>
        )}
        {busy && <p role="status">Creating your plan{invitees.length ? ' and sending invitations' : ''}…</p>}
      </div>
      <footer className="fx-plan-compose-footer">
        <p>
          {audience === 'friends' && arranged
            ? 'This records an arrangement without asking for replies.'
            : audience === 'link'
              ? 'Share after reviewing your plan.'
              : invitees.length
                ? `${invitees.length} ${invitees.length === 1 ? 'friend will' : 'friends will'} receive an invitation. They can join or decline in Flixie.`
                : audience === 'solo'
                  ? 'This plan is just for you.'
                  : 'Choose friends or a group to invite.'}
        </p>
        <div>
          {uncertain ? (
            <button type="button" className="fx-button" disabled={busy} onClick={onViewPlans}>
              Check Watch Plans
            </button>
          ) : (
            <button type="button" className="fx-button" disabled={busy} onClick={onBack}>
              <ArrowLeft size={17} aria-hidden="true" />
              {mode ? 'Back' : fromTitle ? 'Back to film' : 'Back to picks'}
            </button>
          )}
          <button
            type="submit"
            form="fx-plan-compose-form"
            className="fx-button fx-primary"
            disabled={
              busy ||
              (!uncertain &&
                ((!films.length && mode !== 'later') ||
                  directoryLoading ||
                  !!directoryError ||
                  unavailable ||
                  (audience === 'group' && !group) ||
                  (audience === 'friends' && !friendIds.length)))
            }
          >
            {invitees.length ? (
              <Send size={17} aria-hidden="true" />
            ) : (
              <CalendarPlus size={17} aria-hidden="true" />
            )}
            {busy
              ? 'Creating…'
              : uncertain
                ? 'Retry same plan'
                : audience === 'link'
                  ? 'Create & preview'
                  : arranged && audience === 'friends'
                    ? 'Save arrangement'
                    : audience !== 'solo'
                      ? 'Create plan & invite'
                      : 'Create my plan'}
          </button>
        </div>
      </footer>
    </Sheet>
  );
}
