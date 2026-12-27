import { useState } from 'react';
import { useSession } from './auth';
import { PlanParticipation } from './PlanParticipation';
import { ArrowRight, CalendarDays, Check, Clock3, MapPin, Users } from 'lucide-react';
import { Avatar, AvatarLink, ErrorState, Link, Poster, Sheet } from './components';
import { useLoad } from './hooks';
import type { Plan } from './models';
import { profilePath, titlePath } from './routing';
import {
  participantReply,
  planFilm,
  planPlace,
  planSchedule,
  planStatus,
  planTitle,
} from './watchPlanPresentation';
import TitleTrailer from './TitleTrailer';
import './watch-plans.css';
import './cinematic-title.css';

function Status({ plan }: { plan: Plan }) {
  const status = planStatus(plan);
  return (
    <span className="fx-plan-status" data-tone={status.tone}>
      {status.tone === 'confirmed' ? (
        <Check size={15} aria-hidden="true" />
      ) : (
        <Clock3 size={15} aria-hidden="true" />
      )}
      {status.label}
    </span>
  );
}

/** Supporting rows for the active, past and cancelled lists. */
export function PlanOverview({
  plan,
  onOpen,
  pastLabel,
}: {
  plan: Plan;
  onOpen: () => void;
  pastLabel?: string;
}) {
  const film = planFilm(plan),
    when = planSchedule(plan);
  const names = plan.people.slice(0, 3).map((person) => person.firstName || person.username);
  const company = names.join(', ') + (plan.people.length > 3 ? ` +${plan.people.length - 3}` : '');
  const year = film?.releaseDate.match(/^\d{4}/)?.[0];
  return (
    <article className="fx-plan-overview">
      {film ? (
        <Link
          className="fx-plan-overview-art fx-plan-art"
          to={titlePath(film.id, film.kind)}
          aria-label={`View ${film.title}`}
        >
          <Poster film={film} />
        </Link>
      ) : (
        <button
          className="fx-plan-overview-art fx-plan-art"
          onClick={onOpen}
          aria-label={`View plan for ${planTitle(plan)}`}
        >
          <span className="fx-plan-no-art">
            <CalendarDays size={26} aria-hidden="true" />
            <span>
              {plan.films.length
                ? `${plan.films.length} film ${plan.films.length === 1 ? 'option' : 'options'}`
                : 'Film to be decided'}
            </span>
          </span>
        </button>
      )}
      <div className="fx-plan-overview-copy">
        {pastLabel ? (
          <span className="fx-plan-status" data-tone="quiet">
            {pastLabel}
          </span>
        ) : (
          <Status plan={plan} />
        )}
        <h3>
          {film ? <Link to={titlePath(film.id, film.kind)}>{film.title}</Link> : planTitle(plan)}
          {year && <span className="fx-plan-year">{year}</span>}
        </h3>
        <div className="fx-plan-overview-facts">
          <p>
            <CalendarDays size={17} aria-hidden="true" />
            <span>
              <time dateTime={when.dateTime}>{when.shortDate}</time>
              {!plan.dateOnly && when.dateTime && <> · {when.time}</>}
            </span>
          </p>
          <p>
            <MapPin size={17} aria-hidden="true" />
            <span>{planPlace(plan)}</span>
          </p>
        </div>
        <div className="fx-plan-overview-bottom">
          <div className="fx-plan-overview-people">
            <div>
              {plan.people.slice(0, 4).map((person) => (
                <AvatarLink key={person.id} person={person} small />
              ))}
            </div>
            <span>{company || 'People to be decided'}</span>
          </div>
          <button className="fx-button fx-soft" onClick={onOpen}>
            View plan <ArrowRight size={18} aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
}

export function WatchPlanPreview({
  plan: initial,
  onClose,
  onChanged,
  onRepeat,
  created = false,
  onViewPlans,
}: {
  plan: Plan;
  onChanged?: () => void;
  onRepeat?: (ids: string[]) => void;
  onClose: () => void;
  created?: boolean;
  onViewPlans?: () => void;
}) {
  const { api, user } = useSession();
  const [saved, setPlan] = useState<Plan | null>(null);
  const needsVotes = !!user && !!initial.revision && !initial.selectedMovieId &&
    initial.films.length > 1 && initial.votes === undefined;
  const poll = useLoad(`poll:${user?.id}:${initial.id}:${initial.revision}:${needsVotes}`, async (signal) => {
    if (!needsVotes || !user) return null;
    const full = await api.watchPlan(user.externalId, initial.id, signal);
    if (!full.selectedMovieId && full.films.length > 1 && !full.votes) {
      throw new Error('Could not load the votes. Please try again.');
    }
    return full;
  });
  const plan = saved ?? poll.data ?? initial;
  const film = planFilm(plan),
    when = planSchedule(plan);
  const viewer = plan.people.find((person) => person.id === user?.id);
  const finished =
    viewer?.logged || (plan.placeKind !== 'separately' && plan.people.some((person) => person.logged));
  const shortlist = !film && plan.films.length > 0;
  return (
    <Sheet
      title={created ? 'Watch Plan created' : 'Your Watch Plan'}
      presentation="modal"
      mobileFullScreen
      className="fx-plan-modal"
      onClose={onClose}
    >
      <div className="fx-plan-content">
        {created && (
          <p className="fx-plan-created-note" role="status">
            {plan.openInvite
              ? 'Plan saved. Preview your link before sharing.'
              : plan.arranged
                ? 'Arrangement recorded.'
                : plan.people.length > 1
                  ? 'Invitations sent. Your friends can join or decline in Flixie.'
                  : 'Your film night is saved.'}
          </p>
        )}
        <div className={`fx-plan-summary ${film ? '' : 'fx-plan-unselected'}`}>
          <div className="fx-plan-hero">
            {film && (
              <Link
                className="fx-plan-hero-art"
                to={titlePath(film.id, film.kind)}
                aria-label={`View ${film.title}`}
              >
                <Poster film={film} />
              </Link>
            )}
            <div>
              <h3>{film ? <Link to={titlePath(film.id, film.kind)}>{film.title}</Link> : planTitle(plan)}</h3>
              {film?.runtime ? (
                <p className="fx-plan-runtime">
                  {Math.floor(film.runtime / 60) ? `${Math.floor(film.runtime / 60)}h ` : ''}
                  {film.runtime % 60 ? `${film.runtime % 60}m` : ''}
                </p>
              ) : null}
              {viewer?.logged ? (
                <span className="fx-plan-status" data-tone="confirmed">
                  <Check size={15} />
                  Watched
                </span>
              ) : (
                <Status plan={plan} />
              )}
              {film && <TitleTrailer key={film.id} film={film} />}
            </div>
          </div>
          <dl className="fx-plan-facts">
            <div>
              <dt>
                <CalendarDays size={18} aria-hidden="true" />
                {finished ? 'Planned date' : 'Date'}
              </dt>
              <dd>
                <time dateTime={when.dateTime}>{when.date}</time>
              </dd>
            </div>
            <div>
              <dt>
                <Clock3 size={18} aria-hidden="true" />
                {finished ? 'Planned time' : 'Time'}
              </dt>
              <dd>{when.time}</dd>
            </div>
            <div className="fx-plan-place">
              <dt>
                <MapPin size={18} aria-hidden="true" />
                Where
              </dt>
              <dd>{planPlace(plan)}</dd>
            </div>
          </dl>
        </div>
        {shortlist && (
          <section className="fx-plan-shortlist" aria-labelledby="plan-shortlist-title">
            <h3 id="plan-shortlist-title">Films in the running</h3>
            <div>
              {plan.films.map((film) => (
                <div key={`${film.kind}:${film.id}`}>
                  <Link to={titlePath(film.id, film.kind)}>
                    <Poster film={film} />
                    <span>{film.title}</span>
                  </Link>
                  <TitleTrailer film={film} />
                </div>
              ))}
            </div>
          </section>
        )}
        {user && plan.revision && (needsVotes && !poll.data ? (
          poll.error ? <ErrorState message={poll.error} retry={poll.retry} /> : <p role="status">Loading votes…</p>
        ) : (
          <PlanParticipation plan={plan} replace={setPlan} repeat={onRepeat} changed={onChanged} />
        ))}
        <section className="fx-plan-members" aria-labelledby="plan-members-title">
          <h3 id="plan-members-title">
            <Users size={20} aria-hidden="true" />
            Who’s watching <span>{plan.people.length}</span>
          </h3>
          {plan.people.length ? (
            <ul>
              {plan.people.map((person) => (
                <li key={person.id}>
                  <Link
                    to={profilePath(person.id)}
                    className="fx-plan-member-link"
                    aria-label={`View ${person.username}’s profile`}
                  >
                    <Avatar person={person} />
                    <span>
                      <strong>{person.firstName || person.username}</strong>
                      {person.firstName && <small>@{person.username}</small>}
                    </span>
                    <ArrowRight size={17} aria-hidden="true" />
                  </Link>
                  <span className="fx-plan-reply">{participantReply(person.response)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="fx-muted">People will appear here once they’re part of the plan.</p>
          )}
        </section>
      </div>
      <div className={onViewPlans ? 'fx-plan-footer' : 'fx-plan-footer fx-plan-close-only'}>
        <div>
          {onViewPlans ? (
            <button className="fx-button" onClick={onViewPlans}>
              View Watch Plans
            </button>
          ) : (
            <button className="fx-button" onClick={onClose}>
              Close plan
            </button>
          )}
        </div>
      </div>
    </Sheet>
  );
}
