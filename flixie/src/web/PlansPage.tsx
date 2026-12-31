import { useContext, useEffect, useId, useRef, useState } from 'react';
import { ArrowRight, CalendarDays, Plus } from 'lucide-react';
import { useSession } from './auth';
import { AvatarLink, ErrorState, FilmCard, Loading, SectionHeading } from './components';
import { usePlanHistory } from './usePlanHistory';
import { useLoad } from './hooks';
import { MemberCache, useMemberFeed } from './useMemberFeed';
import type { Film, Plan } from './models';
import type { PageActions } from './pages';
import { selectPlans, type PlanView } from './planSelection';
import { PlanTicket } from './HomeFeature';
import { PlanOverview } from './WatchPlans';
import './plans-page.css';

interface PlansPageProps { library?: Film[]; owner: string; revision: number; actions: PageActions; planId?: string }

export function PlansPage(props: PlansPageProps) {
  const { user } = useSession();
  return <PlansContent key={`${props.owner}:${user?.externalId}`} {...props} />;
}

function PlansContent({ library, owner, revision, actions, planId }: PlansPageProps) {
  const { api, user } = useSession();
  const [view, setView] = useState<PlanView>('active');
  const cache = useContext(MemberCache);
  const result = useMemberFeed(cache?.activePlans, owner, signal => api.plans(signal, 'active'), revision);
  // Keep the Home ticket visible until the first full Active read finishes.
  const preview = result.loading && cache?.plans.snapshot?.key === owner ? cache.plans.snapshot.data : undefined;
  const legacy = Array.isArray(result.data);
  const active = Array.isArray(result.data) ? result.data : result.data?.items ?? preview ?? [];
  const history = usePlanHistory(api, result.data && !legacy && view !== 'active' ? view : null, revision);
  const available = [...active, ...history.items];
  // The ticket can render immediately. A deep link needs the current invitation.
  const waiting = result.loading || result.refreshing;
  const listed = planId && !waiting && !result.refreshError ? available.find(plan => plan.id === planId) : undefined;
  const missing = !waiting && !listed ? planId : undefined;
  const linked = useLoad(`linked-plan:${owner}:${missing ?? ''}`, signal =>
    missing ? api.watchPlan(user!.externalId, missing, signal) : Promise.resolve(null));
  const target = listed ?? linked.data;
  const opened = useRef('');
  const id = useId();
  useEffect(() => {
    if (!planId) { opened.current = ''; return; }
    if (target && opened.current !== planId) { opened.current = planId; actions.open({ type: 'plan', plan: target }); }
  }, [planId, target, actions]);
  const groups = selectPlans(available, owner);
  const ideas = library?.filter(film => film.kind === 'movie' && !groups.active.some(plan => plan.selectedMovieId === film.id)).slice(0, 6);
  const open = (plan: Plan) => actions.open({ type: 'plan', plan });
  const create = () => actions.open({ type: 'picker',planStart:true });
  const rows = (plans: Plan[]) => <ul className="fx-plan-overview-list">{plans.map(plan => {
    const me = plan.people.find(person => person.id === owner);
    const pastLabel = view === 'past' ? me?.logged ? 'Watched' : me?.missed ? 'Missed' : me?.response === 'declined' ? 'Declined' : 'Past plan' : undefined;
    return <li key={plan.id}><PlanOverview plan={plan} pastLabel={pastLabel} onOpen={() => open(plan)} /></li>;
  })}</ul>;
  return <div className="fx-plans-page">
    <header className="fx-welcome fx-plans-heading">
      <h1>Watch Plans</h1>
      <button className="fx-button fx-primary" onClick={create}><Plus size={19} aria-hidden="true" />Plan a film night</button>
    </header>
    <nav className="fx-plan-views" aria-label="Watch Plan views">
      {(['active', 'past', 'cancelled'] as const).map(value => <button key={value} className={value === 'cancelled' ? 'fx-plan-cancelled-view' : ''} aria-pressed={view === value} aria-controls={id} onClick={() => setView(value)}>
        {{ active: 'Active', past: 'Past', cancelled: 'Cancelled' }[value]}
        {result.data && (legacy || value === 'active' || (value === view && history.loaded)) &&
          <span>{groups[value].length}{value === view && history.more ? '+' : ''}</span>}
      </button>)}
    </nav>
    {missing && linked.loading && <Loading layout="plans" count={1} label="Opening your Watch Plan…" />}
    {linked.error && <ErrorState message={linked.error} retry={linked.retry} />}
    <div id={id} className="fx-plans-view" aria-label={`${view[0].toUpperCase() + view.slice(1)} Watch Plans`}>
      {history.error ? <ErrorState message={history.error} retry={history.retry}/> :
        (result.loading && (view !== 'active' || !preview?.length)) || history.loading ? <Loading layout="plans" label="Loading your plans…" /> : result.error ? <ErrorState message={result.error} retry={result.retry} /> :
        !groups[view].length ? <div className="fx-plans-empty">
          <CalendarDays size={32} aria-hidden="true" />
          <h2>{view === 'active' ? 'Your next film night starts here' : view === 'past' ? 'No past plans yet' : 'No cancelled plans'}</h2>
          <p>{view === 'active' ? 'Choose a film, bring your people, and make a plan.' : view === 'past' ? 'Plans you’ve watched, missed or declined will appear here.' : 'Plans that are cancelled will appear here when you choose this view.'}</p>
          {view === 'active' && <button className="fx-button fx-primary" onClick={create}>Find a film <ArrowRight size={18} aria-hidden="true" /></button>}
        </div> : view === 'active' ? <>
          {groups.next && <div className="fx-plan-next"><section className="fx-plan-section" aria-labelledby={`${id}-next`}><h2 id={`${id}-next`}>Next up</h2><PlanTicket owner={owner} plan={groups.next} onOpen={() => open(groups.next!)} /></section>
            <section className="fx-plan-company">
              <h2>Who’s watching</h2>
              {groups.next.people.filter(p => p.response !== 'declined').map(person => <div key={person.id}>
                <AvatarLink person={person}/>
                <strong>{person.id === owner ? 'You' : person.firstName || person.username}</strong>
                {person.response === 'pending' && <small>Invited</small>}
              </div>)}
            </section>
          </div>}
          {groups.upcoming.length > 0 && <section className="fx-plan-section" aria-labelledby={`${id}-upcoming`}><h2 id={`${id}-upcoming`}>Also coming up</h2>{rows(groups.upcoming)}</section>}
          {groups.takingShape.length > 0 && <section className="fx-plan-section" aria-labelledby={`${id}-planning`}><h2 id={`${id}-planning`}>{groups.takingShape.some(plan => plan.confirmed && !plan.changesProposed) ? 'Other active plans' : 'Still taking shape'}</h2>{rows(groups.takingShape)}</section>}
        </> : <section className="fx-plan-section" aria-labelledby={`${id}-history`}><h2 id={`${id}-history`}>{view === 'past' ? 'Past plans' : 'Cancelled plans'}</h2><p className="fx-plan-view-note">{view === 'past' ? 'Plans you’ve watched, missed or declined.' : 'Kept here for reference, out of the way of your next film night.'}</p>{rows(groups[view])}</section>}
      {history.more && <button className="fx-button" disabled={history.busy} onClick={history.loadMore}>
        {history.busy ? 'Loading…' : history.failed ? 'Retry loading more plans' : 'Load more plans'}
      </button>}
      {view === 'active' && !!ideas?.length && <section className="fx-plan-ideas">
        <SectionHeading to="/app/watchlist" label="View all">Ideas from your watchlist</SectionHeading>
        <div className="fx-film-shelf">
          {ideas.map(film => <FilmCard key={film.id} film={film} saved={actions.saved(film)}
            onSave={actions.save} busy={actions.busyIds.has(`${film.kind}:${film.id}`)}/>)}
        </div>
      </section>}
    </div>
  </div>;
}
