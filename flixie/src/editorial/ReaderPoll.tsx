import { useContext, useEffect, useRef, useState } from 'react';
import { ArrowUp, ChartNoAxesColumn, ChevronRight, CircleCheck } from 'lucide-react';
import { SessionContext, type Session } from '../web/auth';
import type { ReaderVote } from '../web/api';
import AuthForm from '../web/AuthForm';
import { Sheet } from '../web/components';
import { useLoad } from '../web/hooks';
import { signupJourney } from '../web/signupJourney';
import { interstellarGuide, pickPosterPath, type FlixiePick, type PickPoll, type PickFilm } from './flixiePicks';

type Props = { pick: FlixiePick; poll: PickPoll; afterVote?: (film: PickFilm) => React.ReactNode };

export function ReaderPoll({ pick, poll, afterVote }: Props) {
  const session = useContext(SessionContext);
  const owner = session?.user?.externalId;
  // Only the visitor's unsubmitted choice crosses the sign-in sheet. An
  // existing vote belongs to the member and always wins on sign-in.
  const [joiningWith, setJoiningWith] = useState('');
  useEffect(() => {
    if (owner) setJoiningWith('');
  }, [owner]);
  return (
    <section id="reader-poll" tabIndex={-1} className="fx-reader-poll" aria-labelledby="reader-question">
      <div className="fx-poll-heading">
        <ChartNoAxesColumn size={18} aria-hidden="true" />
        Reader poll
      </div>
      <h2 id="reader-question">{poll.question}</h2>
      {!pick.spoilerFree && (
        <p className="fx-poll-note">
          {pick.slug === interstellarGuide ? 'Contains spoilers for Interstellar.' : 'Contains spoilers.'}
        </p>
      )}
      <Ballot
        key={owner ?? 'guest'}
        pick={pick}
        poll={poll}
        afterVote={afterVote}
        session={session}
        initial={owner ? joiningWith : ''}
        onJoin={setJoiningWith}
      />
      {pick.slug === interstellarGuide && (
        <a className="fx-picks-film-link" href="#moments">
          Back to all {pick.films.length} films <ArrowUp size={16} aria-hidden="true" />
        </a>
      )}
    </section>
  );
}

function Ballot({
  pick,
  poll,
  initial,
  session,
  onJoin,
  afterVote,
}: Props & {
  session: Session | null;
  initial: string;
  onJoin: (id: string) => void;
}) {
  const uid = session?.user?.externalId;
  const [choice, setChoice] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [joining, setJoining] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const locked = useRef(false);
  const result = useRef<HTMLDivElement>(null);
  const ballot = useRef<HTMLFieldSetElement>(null);
  async function readVote(id?: string, signal?: AbortSignal) {
    if (!uid || !session) return null;
    const receipt = await session.api.readerVote(uid, pick.slug, id, signal);
    if (
      receipt &&
      (receipt.results.length !== poll.options.length ||
        !poll.options.every((o) => receipt.results.some((row) => row.filmId === o.filmId)))
    )
      throw Error('Unknown poll answer');
    return receipt;
  }
  const vote = useLoad<ReaderVote | null>(pick.slug, (signal) => readVote(undefined, signal));
  const previous = poll.options.find((o) => o.filmId === vote.data?.filmId);
  const confirmed = previous && !editing;
  const selected = confirmed ? previous.filmId : choice;
  const match = pick.films.find((f) => f.id === selected);
  const checking = !session || session.loading || Boolean(uid && vote.loading);

  async function submit() {
    if (!session || !match || locked.current || checking) return;
    if (!uid) {
      signupJourney().entry('picks_article');
      onJoin(choice);
      setJoining(true);
      return;
    }
    locked.current = true;
    setBusy(true);
    setFailed(false);
    try {
      const receipt = await readVote(choice);
      if (!receipt) throw Error('Vote unavailable');
      vote.updateData(() => receipt);
      setEditing(false);
      requestAnimationFrame(() => result.current?.focus());
    } catch {
      setFailed(true);
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  if (uid && vote.error)
    return (
      <div role="alert">
        We couldn’t load your vote.{' '}
        <button className="fx-text-button" onClick={vote.retry}>
          Try again
        </button>
      </div>
    );

  const recommendation = match && (
    <a className="fx-poll-match" href={`#pick-film-${match.id}`}>
      {pickPosterPath(match) && <img src={pickPosterPath(match)} alt="" width="46" height="69" />}
      <span>
        {poll.mode === 'titles' ? 'Your pick' : 'Your next recommended watch'}
        <strong>{match.title}</strong>
      </span>
      <ChevronRight size={18} aria-hidden="true" />
    </a>
  );

  if (confirmed && vote.data)
    return (
      <div ref={result} tabIndex={-1} className="fx-poll-result">
        <div role="status">
          <CircleCheck size={18} aria-hidden="true" />
          <div>
            Your vote<strong>{previous.label}</strong>
          </div>
        </div>
        <p className="fx-poll-note">
          {vote.data.totalVotes.toLocaleString('en-GB')} {vote.data.totalVotes === 1 ? 'vote' : 'votes'}
        </p>
        <ul className="fx-poll-shares" aria-label="Poll results">
          {poll.options.map((option) => {
            const percentage = vote.data!.results.find((row) => row.filmId === option.filmId)!.percentage;
            const mine = option.filmId === previous.filmId;
            return (
              <li key={option.filmId} data-mine={mine}>
                <span>
                  {mine && <CircleCheck size={15} aria-label="Your vote" />}
                  {option.label}
                </span>
                <b>{percentage}%</b>
                <div aria-hidden="true">
                  <div style={{ width: percentage + '%' }} />
                </div>
              </li>
            );
          })}
        </ul>
        {recommendation}
        {match && afterVote?.(match)}
        <button
          className="fx-text-button"
          onClick={() => {
            setChoice(previous.filmId);
            setEditing(true);
            requestAnimationFrame(() => ballot.current?.querySelector<HTMLInputElement>('input:checked')?.focus());
          }}
        >
          Change vote
        </button>
      </div>
    );

  return (
    <>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <fieldset ref={ballot} disabled={checking || busy} aria-labelledby="reader-question">
          {poll.options.map((option) => (
            <label key={option.filmId}>
              <input
                type="radio"
                name="pick-scene"
                checked={choice === option.filmId}
                required
                value={option.filmId}
                onChange={() => {
                  setChoice(option.filmId);
                  setFailed(false);
                }}
              />
              {option.label}
            </label>
          ))}
        </fieldset>
        {!uid && choice && recommendation}
        {failed && <p role="alert">We couldn’t confirm your vote. Try again.</p>}
        <button type="submit" className="fx-button fx-primary" disabled={!match || checking || busy}>
          {busy ? 'Saving vote…' : !uid ? 'Sign in to vote' : editing ? 'Update vote' : 'Vote'}
        </button>
        {editing && (
          <button
            type="button"
            disabled={busy}
            className="fx-text-button"
            onClick={() => {
              setEditing(false);
              setFailed(false);
            }}
          >
            Cancel
          </button>
        )}
        <p className="fx-poll-note">Vote to see the results. You can change your vote any time.</p>
      </form>
      {joining && !uid && (
        <Sheet
          title="Sign in to vote"
          onClose={() => {
            setJoining(false);
            onJoin('');
          }}
        >
          <p>Confirm your choice after signing in.</p>
          <AuthForm onComplete={() => setJoining(false)} />
        </Sheet>
      )}
    </>
  );
}
