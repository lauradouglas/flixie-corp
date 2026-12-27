import { useContext, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Bell, BellRing, CalendarDays, ChartNoAxesColumn, ChevronDown } from 'lucide-react';
import { SessionContext } from '../web/auth';
import AuthForm from '../web/AuthForm';
import { Sheet } from '../web/components';
import { useLoad } from '../web/hooks';
import { signupJourney } from '../web/signupJourney';
import { pickMediaPath, picksPath, type FlixiePick, type PickFilm } from './flixiePicks';
import { publishedPickHref } from './guideLinks';
import { PickCollectionEntry, PickFilmActions } from './PickFilmActions';
import { ReaderPoll } from './ReaderPoll';
import { type Reminder, reminderChoices, shortDate, ukToday, type ReleaseGuide, type ReleaseShow, type ReminderMode } from './releaseSchedule';

type Entry = { film: PickFilm; show: ReleaseShow };
type PosterView = ComponentType<{ film: PickFilm; eager?: boolean }>;
const season = (show: ReleaseShow) => show.season > 1 && <span> S{show.season}</span>;
const backdrop = (show: ReleaseShow) => ({ backgroundImage:
  'linear-gradient(0deg, var(--fx-bg), transparent 92%), linear-gradient(90deg, var(--fx-bg), transparent 86%), url(https://image.tmdb.org/t/p/w780' + show.backdrop + ')' });

function Calendar({ show, film }: Entry) {
  const last = show.drops[show.drops.length - 1];
  return (
    <details className="fx-drop-calendar">
      <summary><CalendarDays size={18} aria-hidden="true"/> Episode dates
        <ChevronDown size={18} aria-hidden="true"/></summary>
      <p>{show.pattern === 'Weekly' ? 'New episodes on ' + new Date(show.drops[0].date).toLocaleDateString('en-GB',
        { weekday: 'long', timeZone: 'UTC' }) + 's' : show.pattern} · {show.provider} UK</p>
      <ol aria-label={film.title + ' UK episode dates'}>
        {show.drops.map(({ date, first, last }, i) => (
          <li key={date}>
            <time dateTime={date}>{shortDate(date)}</time>
            <span>{!first ? (i === 0 ? 'Premiere' : 'New episode') :
              last === first ? 'Ep ' + first : 'Eps ' + first + '–' + last}</span>
          </li>
        ))}
      </ol>
      <strong>{show.complete ? 'All ' + last.last + ' episodes from ' + shortDate(last.date)
        : 'More UK dates to be confirmed'}</strong>
      {film.paragraphs.slice(1).map(text => <p key={text}>{text}</p>)}
    </details>
  );
}

export function ReleaseArticle({ pick, guide, Poster, children }: {
  pick: FlixiePick; guide: ReleaseGuide; Poster: PosterView; children: ReactNode;
}) {
  const session = useContext(SessionContext);
  const owner = session?.user?.externalId;
  const reminders = useLoad<Map<number, Reminder>>(JSON.stringify([pick.slug, owner]), async signal =>
    owner && session ? session.api.guideReminders(owner, pick.slug, signal) : new Map());
  const [editor, setEditor] = useState<{ entry: Entry; owner?: string }>();
  const [choice, setChoice] = useState<ReminderMode>();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState(false);
  const [notice, setNotice] = useState('');
  useEffect(() => setNotice(''), [owner]);
  const saving = useRef(false);
  const [today, setToday] = useState('');
  const entries = pick.films.map((film, i) => ({ film, show: guide.shows[i] }));
  const hero = guide.shows.find(s => s.showId === guide.heroShowId) ?? guide.shows[0];
  const accent = pick.titleAccent && pick.title.endsWith(pick.titleAccent) ? pick.titleAccent : '';
  useEffect(() => {
    setToday(ukToday());
    const refresh = () => setToday(ukToday());
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, []);
  useEffect(() => {
    if (editor && owner !== editor.owner) {
      // A guest may sign in here. A switch away from a signed-in account cancels the edit.
      setEditor(editor.owner ? undefined : { ...editor, owner });
    }
  }, [editor, owner]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  const current = editor?.entry;
  const active = current && reminders.data?.get(current.show.showId);
  const choices = current ? reminderChoices(current.show, today) : [];
  const selected = choice ?? choices.find(c => c.mode === active?.mode)?.mode ?? choices[0]?.mode;

  async function save(mode: ReminderMode | null) {
    if (!current || !session || !owner || editor?.owner !== owner || !reminders.data || saving.current) return;
    saving.current = true;
    setBusy(true);
    setFailure(false);
    try {
      const id = current.show.showId;
      const result = await session.api.setGuideReminder(owner, pick.slug, id, mode, active?.id ?? null);
      reminders.updateData(data => {
        const next = new Map(data);
        if (result) next.set(id, result);
        else next.delete(id);
        return next;
      });
      setEditor(undefined);
      setNotice(current.film.title + (result ? ' reminder saved' : ' reminders off'));
    } catch {
      setFailure(true);
      setChoice(undefined);
      setToday(ukToday());
      reminders.retry();
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  function actions(film: PickFilm) {
    const entry = entries.find(e => e.film.id === film.id);
    if (!entry) return null;
    const on = !!reminders.data?.has(entry.show.showId);
    const ended = !!today && !reminderChoices(entry.show, today).length;
    const Icon = on ? BellRing : Bell;
    return <PickFilmActions film={film} returnTo={publishedPickHref(pick) + '#pick-film-' + film.id}
      reminder={ended && !on ? <span className="fx-release-ended">All listed dates have passed</span> :
        <button type="button" className="fx-button fx-primary fx-release-bell" aria-pressed={on}
          aria-label={(on ? 'Manage reminders for ' : 'Remind me about ') + film.title}
          onClick={() => {
            if (!owner) signupJourney().entry('picks_article');
            setChoice(undefined);
            setFailure(false);
            setToday(ukToday());
            setEditor({ entry, owner });
          }}>
          <Icon size={18} aria-hidden="true"/>{on ? 'Reminders on' : 'Remind me'}
        </button>}
    />;
  }

  return <article className="fx-pick-article fx-release">
    <header className="fx-release-art fx-pick-header" style={backdrop(hero)}>
      <a href={picksPath} className="fx-picks-back"><ArrowLeft size={18} aria-hidden="true"/>Flixie Picks</a>
      <h1>{accent ? <>{pick.title.slice(0, -accent.length)}<span>{accent}</span></> : pick.title}</h1>
      <div className="fx-pick-meta">
        <span>By <strong>{pick.byline}</strong></span>
        <span>{entries.length} shows</span><span>{pick.readMinutes} min read</span>
      </div>
    </header>
    <p>Pick a show for UK dates and reminders.</p>
    <div className="fx-release-index">
      <h2>{guide.heading}</h2>
      {pick.poll && <a href="#reader-poll"><ChartNoAxesColumn size={18} aria-hidden="true"/>Vote now</a>}
    </div>
    <nav aria-label="UK release dates" className="fx-release-grid">
      {entries.map(({ film, show }) => (
        <a href={'#pick-film-' + film.id} key={film.id} onClick={() => {
          const dates = document.getElementById('pick-film-' + film.id)?.querySelector('details');
          if (dates) dates.open = true;
        }}>
          <Poster film={film} eager/>
          <strong>{film.title}{season(show)}</strong>
          <time dateTime={show.drops[0].date}>{shortDate(show.drops[0].date)}</time>
          <b data-pattern={show.pattern}>{show.pattern}</b>
        </a>
      ))}
    </nav>
    <PickCollectionEntry pick={pick} compact/>
    <div className="fx-pick-reading" id="pick-save-start">
      <div className="fx-pick-intro">{pick.intro.map(text => <p key={text}>{text}</p>)}</div>
      {entries.map(({ film, show }) => (
        <section key={film.id} className="fx-release-chapter" id={'pick-film-' + film.id} tabIndex={-1}
          aria-labelledby={'pick-' + film.id + '-title'}>
          <header className="fx-release-art" style={backdrop(show)}>
            <h2 id={'pick-' + film.id + '-title'}>
              <a href={pickMediaPath(film)}>{film.title}{season(show)}</a>
            </h2>
            <strong>{shortDate(show.drops[0].date)} · {show.provider} · <span>{show.pattern}</span></strong>
          </header>
          <p>{film.paragraphs[0]}</p>
          {actions(film)}
          <Calendar film={film} show={show}/>
          <a className="fx-picks-film-link" href={pickMediaPath(film)}>View {film.title}
            <ArrowRight size={17} aria-hidden="true"/></a>
        </section>
      ))}
      {pick.poll && <ReaderPoll pick={pick} poll={pick.poll} afterVote={actions}/>}
      {children}
    </div>
    {current && (!editor?.owner || editor.owner === owner) && (
      <Sheet title={active ? 'Manage reminders' : 'Remind me'} onClose={() => setEditor(undefined)} dismissible={!busy}>
        <div className="fx-release-editor">
          <div className="fx-release-selection">
            <Poster film={current.film}/>
            <div><strong>{current.film.title}{season(current.show)}</strong>
              <p>{current.show.provider} · UK</p></div>
          </div>
          {!session || session.loading ? <p role="status">Checking your account…</p> :
            !owner ? <AuthForm onComplete={() => { /* Show choices once signed in. */ }}/> :
            reminders.loading ? <p role="status">Checking your reminders…</p> :
            reminders.error ? <p role="alert">Couldn’t load reminders. <button className="fx-text-button" onClick={reminders.retry}>Try again</button></p> :
            <>
              {failure && <p role="alert">Couldn’t confirm the change. Check your current reminder and try again.</p>}
              {active?.mode === 'existing' && <p>You already have a show reminder. Choosing a schedule below replaces it with these UK dates only.</p>}
              {choices.length ? <>
                <fieldset disabled={busy} aria-label="Reminder schedule">
                  {choices.map(({ mode, title, detail }) => (
                    <label key={mode}>
                      <input type="radio" name="schedule" value={mode} checked={selected === mode} onChange={() => setChoice(mode)}/>
                      <span>{title}<small>{detail}</small></span>
                    </label>
                  ))}
                </fieldset>
                <button className="fx-button fx-primary" disabled={busy || !selected || selected === active?.mode}
                  onClick={() => selected && save(selected)}>
                  <Bell size={18} aria-hidden="true"/>{busy ? 'Saving…' : active ? 'Update reminders' : 'Set reminders'}
                </button>
                <p>We’ll remind you in your Flixie inbox and send a push if app notifications are on.</p>
              </> : <p>There are no more confirmed UK dates in this guide.</p>}
              {active && <button className="fx-text-button" disabled={busy} onClick={() => save(null)}>Turn off reminders</button>}
            </>}
        </div>
      </Sheet>
    )}
    {notice && <div role="status" className="fx-toast">{notice}</div>}
  </article>;
}
