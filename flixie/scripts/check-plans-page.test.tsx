import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import { act, createElement } from 'react';
import { plan, type Plan } from '../src/web/models';
import { homePlan, planIsPastFor, planIsUpcoming, selectPlans } from '../src/web/planSelection';

const viewer = 'fictional-alex';
function fixture(id: string, extra: Record<string, unknown> = {}): Plan {
  return plan({ id, status: 'active', confirmed: true, selectedMovieId: 348,
    films: [{ id: 348, title: id, posterPath: '/alien.jpg', releaseDate: '1979-05-25' }],
    people: [{ response: 'joined', user: { id: viewer, username: 'Alex', profileBadges: ['OG_USER', 'FRAME:OG_USER'] } }],
    schedule: { at: '2099-12-06T19:30:00Z', dateOnly: false }, where: { kind: 'cinema', venue: 'Fictional cinema' }, ...extra });
}
const cancelled = fixture('Cancelled Alien', { status: 'cancelled' });
const past = fixture('Past Arrival', { people: [{ response: 'joined', logged: true, user: { id: viewer, username: 'Alex' } }] });
const pending = fixture('Choosing a film', { confirmed: false, selectedMovieId: null, schedule: null });
const next = fixture('Next Alien');

test('a shared night watched early stays available to rate but leaves Upcoming', () => {
  const shared = fixture('Spontaneous Alien', {people:[
    {response:'joined', user:{id:viewer}}, {response:'joined', logged:true, user:{id:'jamie'}}
  ]});
  const separate = {...shared, placeKind:'separately'};
  const now = new Date('2026-12-05T12:00Z');
  assert.deepEqual(selectPlans([shared],viewer,now).active,[shared]);
  assert.equal(homePlan([shared],viewer,now),undefined);
  assert.equal(homePlan([separate],viewer,now)?.id,shared.id);
});

test('plan sections use participant outcomes, preserve overdue active arrangements, and always isolate cancellations', () => {
  const overdue = fixture('Overdue', { schedule: { at: '2020-01-01T19:30:00Z' } });
  const declined = fixture('Declined', { people: [{ response: 'declined', user: { id: viewer } }] });
  const missed = fixture('Missed', { people: [{ response: 'joined', missed: true, user: { id: viewer } }] });
  const reported = fixture('Completed', { people: [{ response: 'joined', user: { id: viewer } }], attendance: { other: { [viewer]: 'missed' } } });
  const notComplete = fixture('Still invited', { people: [{ response: 'joined', logged: true, user: { id: 'other' } }, { response: 'pending', user: { id: viewer } }] });
  const input = [cancelled, past, overdue, declined, missed, reported, notComplete, next, pending];
  const snapshot = [...input]; const groups = selectPlans(input, viewer, new Date('2026-12-05T12:00Z'));
  assert.deepEqual(input, snapshot, 'selection does not reorder the API response');
  assert.deepEqual(groups.cancelled.map(p => p.id), [cancelled.id]);
  assert.deepEqual(new Set(groups.past.map(p => p.id)), new Set([past.id, declined.id, missed.id, reported.id]));
  assert(groups.active.includes(overdue)); assert(groups.active.includes(notComplete));
  assert.equal(groups.next?.id, next.id); assert(groups.takingShape.includes(overdue));
  assert(!groups.active.includes(cancelled)); assert(!groups.past.includes(cancelled));
  assert.equal(planIsPastFor(notComplete, viewer), false);
});

test('Next up selects the nearest confirmed upcoming chosen film, with safe date-only and undecided states', () => {
  const earlier = fixture('Earlier', { schedule: { at: '2099-12-05T19:30Z' } });
  const proposal = fixture('Proposal', { schedule: { at: '2099-12-05T18:30Z' }, proposal: { id: 'change' } });
  const invalid = fixture('Invalid date', { schedule: { at: 'invalid' } });
  const groups = selectPlans([next, pending, proposal, earlier, invalid], viewer, new Date('2099-12-05T12:00Z'));
  assert.equal(groups.next?.id, earlier.id); assert.deepEqual(groups.upcoming, [next]);
  assert.deepEqual(new Set(groups.takingShape), new Set([pending, proposal, invalid]));
  assert.equal(selectPlans([pending, invalid], viewer).next, null);
  const dateOnly = fixture('Calendar day', { schedule: { at: '2026-12-05T12:00Z', dateOnly: true } });
  assert(planIsUpcoming(dateOnly, new Date(2026, 11, 5, 23, 59)));
  assert(!planIsUpcoming(dateOnly, new Date(2026, 11, 6, 0, 0)));
  assert.equal(planIsUpcoming(invalid, new Date()), false);
});

const output = resolve(`.impeccable/review/plans-page-${process.pid}.mjs`);
await mkdir(resolve('.impeccable/review'), { recursive: true });
const compiled = await build({ stdin: { contents: `export {PlansPage} from './src/web/PlansPage';export {SessionContext} from './src/web/auth';`, resolveDir: process.cwd(), loader: 'tsx' }, bundle: true, write: false, format: 'esm', platform: 'node', packages: 'external', jsx: 'automatic', loader: { '.css': 'empty' }, define: { 'import.meta.env': '{}' } });
await writeFile(output, compiled.outputFiles[0].contents);
const runtime = await import(pathToFileURL(output).href); after(() => unlink(output));

async function setup(plans: Plan[], overrides: Record<string, unknown> = {}) {
  const dom = new JSDOM('<!doctype html><body><div id="root"></div>', { url: 'https://www.flixie.co.uk/app/plans' });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true });
  const { createRoot } = await import('react-dom/client'); const root = createRoot(document.getElementById('root')!);
  let reads = 0; const opened: { type: string; plan?: Plan }[] = [];
  const api = { plans: async () => { reads++; return plans; }, watchPlan: async () => cancelled, ...overrides };
  const actions = { open: (value: { type: string; plan?: Plan }) => opened.push(value), save: async () => {}, saved: () => false, busyIds: new Set(), refresh() {}, toast() {} };
  const render = (owner = viewer, planId?: string) => act(async () => root.render(createElement(runtime.SessionContext.Provider, { value: { api, user: { id: owner, externalId: `${owner}-uid` } } }, createElement(runtime.PlansPage, { owner, revision: 0, actions, planId }))));
  await render();
  const click = async (label: string) => { const button = [...document.querySelectorAll('button')].find(button => button.textContent?.trim().startsWith(label)); assert(button, label); await act(async () => button.click()); };
  const titles = () => [...document.querySelectorAll('.fx-plan-overview h3')].map(el => el.childNodes[0].textContent);
  return { dom, doc: document, api, render, click, titles, opened, get reads() { return reads; }, close: async () => { await act(async () => root.unmount()); dom.window.close(); } };
}

test('the real page defaults to Active, filters locally, opens the right plan and preserves individual avatar borders', async () => {
  const t = await setup([cancelled, past, pending, next]);
  try {
    assert.equal(t.doc.querySelector('[aria-pressed=true]')?.textContent, 'Active2');
    assert.deepEqual(t.titles(), ['Next Alien', 'Choosing a film']);
    assert(t.doc.querySelector('.fx-plan-featured [data-badges="OG_USER"]'));
    assert.equal(t.doc.querySelector('h2')?.textContent, 'Next up');
    assert.equal(t.doc.querySelector('.fx-plan-featured .fx-plan-art-link')?.getAttribute('href'), '/movies/348');
    assert.equal(t.doc.querySelector('.fx-plan-featured h3 a')?.getAttribute('href'), '/movies/348');
    await t.click('View plan'); assert.equal(t.opened.at(-1)?.plan?.id, next.id);
    await t.click('Past'); assert.deepEqual(t.titles(), [past.id]); assert.match(t.doc.querySelector('.fx-plan-overview')!.textContent!, /Watched/);
    await t.click('Cancelled'); assert.deepEqual(t.titles(), [cancelled.id]);
    await t.click('Active'); assert.deepEqual(t.titles(), ['Next Alien', 'Choosing a film']);
    assert.equal(t.reads, 1, 'changing views does not reload the page or fetch plans');
    await t.click('Plan a film night'); assert.equal(t.opened.at(-1)?.type, 'picker');
    assert.deepEqual(t.opened.at(-1), { type: 'picker', planStart: true });
  } finally { await t.close(); }
});

test('an account with only cancelled plans gets a useful Active empty state until Cancelled is selected', async () => {
  const t = await setup([cancelled]);
  try {
    assert.deepEqual(t.titles(), []); assert.match(t.doc.querySelector('.fx-plans-view')!.textContent!, /Your next film night starts here/);
    assert(!t.doc.querySelector('.fx-plans-view')!.textContent!.includes(cancelled.id));
    await t.click('Find a film'); assert.equal(t.opened.at(-1)?.type, 'picker');
    assert.deepEqual(t.opened.at(-1), { type: 'picker', planStart: true });
    await t.click('Past'); assert.match(t.doc.querySelector('.fx-plans-view')!.textContent!, /No past plans yet/); assert.deepEqual(t.titles(), []);
    await t.click('Cancelled'); assert.deepEqual(t.titles(), [cancelled.id]);
  } finally { await t.close(); }
});

test('a linked plan waits for the list and fetches a single plan only if absent', async () => {
  for (const present of [true, false]) {
    let details = 0, resolveList!: (plans: Plan[]) => void;
    const t = await setup([], {
      plans: () => new Promise(resolve => { resolveList = resolve; }),
      watchPlan: async () => { details++; return cancelled; },
    });
    try {
      await t.render(viewer, cancelled.id);
      assert.equal(details, 0);
      assert.equal(t.opened.length, 0);
      await act(async () => resolveList(present ? [cancelled] : [next]));
      assert.equal(details, present ? 0 : 1);
      assert.deepEqual(t.opened.map(action => action.plan?.id), [cancelled.id]);
    } finally { await t.close(); }
  }
});

test('explicit cancelled-plan links open details while Active stays selected, and account changes reset the view', async () => {
  const t = await setup([cancelled, next]);
  try {
    await t.render(viewer, cancelled.id); assert.equal(t.opened.at(-1)?.plan?.id, cancelled.id);
    assert.equal(t.doc.querySelector('[aria-pressed=true]')?.textContent, 'Active1'); assert.deepEqual(t.titles(), [next.id]);
    await t.click('Cancelled'); await t.render('fictional-maya');
    assert.equal(t.doc.querySelector('[aria-pressed=true]')?.textContent, 'Active1'); assert.deepEqual(t.titles(), [next.id]);
  } finally { await t.close(); }
});

test('loading, retry and stale account responses retain their expected boundaries', async () => {
  let attempts = 0;
  const t = await setup([], { plans: async () => { if (++attempts === 1) throw Error('Plans could not be loaded.'); return [next]; } });
  try { assert.match(t.doc.body.textContent!, /Plans could not be loaded/); await t.click('Try again'); assert.deepEqual(t.titles(), [next.id]); } finally { await t.close(); }
  const resolvers: ((plans: Plan[]) => void)[] = [];
  const slow = await setup([], { plans: () => new Promise(resolve => resolvers.push(resolve)) });
  try {
    assert.match(slow.doc.body.textContent!, /Loading your plans/);
    await slow.render('fictional-maya'); await act(async () => resolvers[1]([next]));
    await act(async () => resolvers[0]([cancelled])); assert.deepEqual(slow.titles(), [next.id]);
  } finally { await slow.close(); }
});

test('Home features the nearest accepted date even with replies pending, excluding changes and expired plans', () => {
  const now = new Date('2026-12-05T12:00Z');
  const waiting = fixture('Waiting', {confirmed:false, schedule:{at:'2026-12-06T10:00Z'},
    people:[{response:'joined',user:{id:viewer}},{response:'pending',user:{id:'maya'}}]});
  const overdue = fixture('Late', {schedule:{at:'2026-12-04T19:00Z'}});
  assert.equal(homePlan([past,next,pending,overdue,cancelled,waiting], viewer, now),waiting);
  assert.equal(homePlan([waiting], 'maya', now),undefined);
  assert.equal(homePlan([past,pending,cancelled,overdue,{...waiting,changesProposed:true}],viewer,now),undefined);
});

test('scoped plans read Past and Cancelled only on selection and retry an older page without losing the first', async () => {
  const reads:string[]=[];
  let fail=true;
  const t=await setup([], {plans: async (_signal:AbortSignal,scope:string,cursor?:string) => {
    reads.push(scope+(cursor ?? ''));
    if(scope==='active') return {items:[next],nextCursor:null};
    if(scope==='cancelled') return {items:[cancelled],nextCursor:null};
    if(!cursor) return {items:[past],nextCursor:'-older'};
    if(fail) { fail=false; throw Error('offline'); }
    return {items:[past,fixture('Older Arrival', {people:[{response:'joined',logged:true,user:{id:viewer}}]})],nextCursor:null};
  }});
  try {
    assert.deepEqual(reads,['active']);
    await t.click('Past');
    assert.deepEqual(t.titles(),[past.id]);
    await t.click('Load more plans');
    assert.deepEqual(t.titles(),[past.id]);
    await t.click('Retry loading more');
    assert.deepEqual(t.titles(),[past.id,'Older Arrival']);
    await t.click('Cancelled');
    assert.deepEqual(t.titles(),[cancelled.id]);
    assert.deepEqual(reads,['active','past','past-older','past-older','cancelled']);
  } finally { await t.close(); }
});
