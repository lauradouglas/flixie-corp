import { useEffect, useId, useRef, useState } from 'react';
import { ArrowRight, CalendarDays, Plus } from 'lucide-react';
import { useSession } from './auth';
import { ErrorState, Loading } from './components';
import { useLoad } from './hooks';
import type { Plan } from './models';
import type { PageActions } from './pages';
import { selectPlans, type PlanView } from './planSelection';
import { PlanOverview } from './WatchPlans';
import './plans-page.css';

interface PlansPageProps { owner: string; revision: number; actions: PageActions; planId?: string }

export function PlansPage(props: PlansPageProps) {
  const { user } = useSession();
  return <PlansContent key={`${props.owner}:${user?.externalId}`} {...props} />;
}

function PlansContent({ owner, revision, actions, planId }: PlansPageProps) {
  const { api, user } = useSession();
  const [view, setView] = useState<PlanView>('active');
  const result = useLoad(`plans:${owner}:${revision}`, () => api.plans());
  const linked = useLoad(`linked-plan:${owner}:${planId ?? ''}`, signal => planId ? api.watchPlan(user!.externalId, planId, signal) : Promise.resolve(null));
  const opened = useRef('');
  const id = useId();
  useEffect(() => {
    if (!planId) { opened.current = ''; return; }
    if (linked.data && opened.current !== planId) { opened.current = planId; actions.open({ type: 'plan', plan: linked.data }); }
  }, [planId, linked.data, actions]);
  const groups = selectPlans(result.data ?? [], owner);
  const open = (plan: Plan) => actions.open({ type: 'plan', plan });
  const create = () => actions.open({ type: 'picker' });
  const rows = (plans: Plan[]) => <ul className="fx-plan-overview-list">{plans.map(plan => {
    const me = plan.people.find(person => person.id === owner);
    const pastLabel = view === 'past' ? me?.logged ? 'Watched' : me?.missed ? 'Missed' : me?.response === 'declined' ? 'Declined' : 'Past plan' : undefined;
    return <li key={plan.id}><PlanOverview plan={plan} pastLabel={pastLabel} onOpen={() => open(plan)} /></li>;
  })}</ul>;
  return <div className="fx-plans-page">
    <header className="fx-welcome fx-plans-heading">
      <div><h1>Watch Plans</h1><p>Something good to look forward to.</p></div>
      <button className="fx-button fx-primary" onClick={create}><Plus size={19} aria-hidden="true" />Plan a film night</button>
    </header>
    <nav className="fx-plan-views" aria-label="Watch Plan views">
      {(['active', 'past', 'cancelled'] as const).map(value => <button key={value} className={value === 'cancelled' ? 'fx-plan-cancelled-view' : ''} aria-pressed={view === value} aria-controls={id} onClick={() => setView(value)}>
        {{ active: 'Active', past: 'Past', cancelled: 'Cancelled' }[value]}
        {result.data && <span>{groups[value].length}</span>}
      </button>)}
    </nav>
    {planId && linked.loading && <Loading layout="plans" count={1} label="Opening your Watch Plan…" />}
    {linked.error && <ErrorState message={linked.error} retry={linked.retry} />}
    <div id={id} className="fx-plans-view" aria-label={`${view[0].toUpperCase() + view.slice(1)} Watch Plans`}>
      {result.loading ? <Loading layout="plans" label="Loading your plans…" /> : result.error ? <ErrorState message={result.error} retry={result.retry} /> :
        !groups[view].length ? <div className="fx-plans-empty">
          <CalendarDays size={32} aria-hidden="true" />
          <h2>{view === 'active' ? 'Your next film night starts here' : view === 'past' ? 'No past plans yet' : 'No cancelled plans'}</h2>
          <p>{view === 'active' ? 'Choose a film, bring your people, and make a plan.' : view === 'past' ? 'Plans you’ve watched, missed or declined will appear here.' : 'Plans that are cancelled will appear here when you choose this view.'}</p>
          {view === 'active' && <button className="fx-button fx-primary" onClick={create}>Find a film <ArrowRight size={18} aria-hidden="true" /></button>}
        </div> : view === 'active' ? <>
          {groups.next && <section className="fx-plan-section" aria-labelledby={`${id}-next`}><h2 id={`${id}-next`}>Next up</h2><PlanOverview featured plan={groups.next} onOpen={() => open(groups.next!)} /></section>}
          {groups.upcoming.length > 0 && <section className="fx-plan-section" aria-labelledby={`${id}-upcoming`}><h2 id={`${id}-upcoming`}>Also coming up</h2>{rows(groups.upcoming)}</section>}
          {groups.takingShape.length > 0 && <section className="fx-plan-section" aria-labelledby={`${id}-planning`}><h2 id={`${id}-planning`}>{groups.takingShape.some(plan => plan.confirmed && !plan.changesProposed) ? 'Other active plans' : 'Still taking shape'}</h2>{rows(groups.takingShape)}</section>}
        </> : <section className="fx-plan-section" aria-labelledby={`${id}-history`}><h2 id={`${id}-history`}>{view === 'past' ? 'Past plans' : 'Cancelled plans'}</h2><p className="fx-plan-view-note">{view === 'past' ? 'Plans you’ve watched, missed or declined.' : 'Kept here for reference, out of the way of your next film night.'}</p>{rows(groups[view])}</section>}
    </div>
  </div>;
}
