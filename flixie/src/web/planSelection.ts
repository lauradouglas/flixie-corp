import type { Plan } from './models';
import { planFilm } from './watchPlanPresentation';

export type PlanView = 'active' | 'past' | 'cancelled';

// Keep the website's sections aligned with UnifiedWatchPlan.isPastFor in the app.
// A date passing alone does not mean someone watched or missed their plan.
export function planIsPastFor(plan: Plan, viewer: string) {
  const me = plan.people.find(person => person.id === viewer);
  const going = plan.people.filter(person => person.response === 'joined' || person.response === 'included');
  const complete = going.length > 0 && !plan.people.some(person => person.response === 'pending') &&
    going.every(person => person.logged || person.missed || plan.reportedMissed?.includes(person.id));
  return plan.status.toLowerCase() !== 'active' || complete || me?.response === 'declined' || me?.logged === true || me?.missed === true;
}

function timestamp(plan: Plan) {
  const value = Date.parse(plan.date);
  return Number.isFinite(value) ? value : null;
}

export function planIsUpcoming(plan: Plan, now: Date) {
  const at = timestamp(plan);
  if (at === null) return false;
  // Date-only plans store their calendar date in UTC. Keep the entire local day
  // available, including in time zones on either side of the date line.
  if (plan.dateOnly) {
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    return new Date(at).toISOString().slice(0, 10) >= today;
  }
  return at >= now.getTime();
}

export function selectPlans(plans: Plan[], viewer: string, now = new Date()) {
  const active: Plan[] = [], past: Plan[] = [], cancelled: Plan[] = [];
  for (const plan of plans) {
    if (plan.status.toLowerCase() === 'cancelled') cancelled.push(plan);
    else if (planIsPastFor(plan, viewer)) past.push(plan);
    else active.push(plan);
  }
  active.sort((a, b) => (timestamp(a) ?? Infinity) - (timestamp(b) ?? Infinity));
  const newestFirst = (a: Plan, b: Plan) => (timestamp(b) ?? -Infinity) - (timestamp(a) ?? -Infinity);
  past.sort(newestFirst); cancelled.sort(newestFirst);
  const scheduled = active.filter(plan => plan.confirmed && canFeature(plan, viewer, now));
  const next = scheduled[0] ?? null;
  const upcoming = scheduled.slice(1);
  const takingShape = active.filter(plan => !scheduled.includes(plan));
  return { active, past, cancelled, next, upcoming, takingShape };
}

function canFeature(plan: Plan, viewer: string, now: Date) {
  if (plan.placeKind !== 'separately' && plan.people.some(person => person.logged)) return false;
  return !plan.changesProposed && planFilm(plan) && planIsUpcoming(plan, now) &&
    plan.people.some(person => person.id === viewer && (person.response === 'joined' || person.response === 'included'));
}

// A host can open a scheduled night from Home while the other invitees reply.
// Keep unaccepted invitations and proposed changes in the Plans inbox.
export function homePlan(plans: Plan[], viewer: string, now = new Date()) {
  return selectPlans(plans, viewer, now).active.find(plan =>
    canFeature(plan, viewer, now) &&
    (plan.confirmed || plan.people.some(person => person.response === 'pending'))
  );
}
