import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { act } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FlixieApi, SessionChanged } from '../src/web/api';
import { SessionContext, type Session } from '../src/web/auth';
import { PickArticle } from '../src/editorial/PicksPage';
import { releaseGuideFor, reminderChoices, type ReleaseShow } from '../src/editorial/releaseSchedule';
import type { FlixiePick } from '../src/editorial/flixiePicks';

const show: ReleaseShow = {
  showId: 250307, season: 3, provider: 'HBO Max', pattern: 'Weekly', complete: true, backdrop: '/pitt.jpg',
  drops: Array.from({length: 15}, (_, i) => ({
    first: i + 1, last: i + 1, date: new Date(Date.UTC(2027, 0, 8 + i * 7)).toISOString().slice(0, 10)
  }))
};
const film = { id: 'show-250307', mediaId: 250307, mediaKind: 'show' as const,
  year: 2025, title: 'The Pitt', paragraphs: ['Back in Pittsburgh.', 'The shift ends in April.'],
  source: 'https://example.org', cue: 'Weekly', posterPath: '/poster.jpg' };
const slug = 'new-tv-shows-january-2027-uk';
const pick: FlixiePick = {
  slug, title: 'January TV', intro: ['Your next watch'], deck: 'UK releases', byline: 'Flixie',
  readMinutes: 3, spoilerFree: true, coverFilmIds: [film.id], closingTitle: 'More', closing: 'That’s it.',
  films: [film], releaseGuide: { heroShowId: 250307, heading: 'Coming in January', shows: [show] }
};

test('public dates prerender without private settings and a damaged or unrelated schedule falls back to the article', () => {
  const doc = new JSDOM(renderToStaticMarkup(<PickArticle pick={pick}/>)).window.document;
  assert.equal(doc.querySelectorAll('details ol time').length, 15);
  assert.equal(doc.querySelector('time[datetime="2027-04-16"]')?.textContent, '16 Apr');
  assert.match(doc.body.textContent!, /All 15 episodes from 16 Apr/);
  assert.equal(doc.querySelector('dialog'), null);
  for (const invalid of [{...show, showId: 123}, {...show, drops: [{date:'2027-02-30'}]},
    {...show, backdrop:'https://invalid.invalid/pitt.jpg'}]) {
    const fallback = {...pick, releaseGuide: {...pick.releaseGuide!, shows:[invalid]}};
    assert.equal(releaseGuideFor(fallback), undefined);
    const html = renderToStaticMarkup(<PickArticle pick={fallback}/>);
    assert.doesNotMatch(html, /fx-release-bell/);
    assert.match(html, /The shift ends in April/);
  }
});

test('weekly, partial, batch and box set reminders offer only remaining confirmed UK dates', () => {
  const before = '2026-12-27';
  assert.deepEqual(reminderChoices(show, before).map(c => c.title), ['Every Friday', 'Premiere only', 'When it’s all out']);
  assert.deepEqual(reminderChoices({...show, complete:false}, before).map(c => c.mode), ['every','premiere']);
  assert.match(reminderChoices({...show, pattern:'In batches', drops:show.drops.slice(0,3)}, before)[0].detail, /3 alerts/);
  assert.equal(reminderChoices({...show, pattern:'All at once', drops:[show.drops[0]]}, before).length, 1);
  assert.deepEqual(reminderChoices(show, '2027-01-08').map(c => c.mode), ['every','complete']);
  assert.deepEqual(reminderChoices(show, '2027-04-16'), []);
});

test('a reader opens the calendar, sets, edits and removes their reminder, with no implicit writes', async t => {
  t.mock.timers.enable({apis:['Date'], now:new Date('2026-12-27T12:00:00Z')});
  const { window } = new JSDOM('<div id="root"></div>', {url:'https://www.flixie.co.uk/picks/' + slug});
  const { document } = window;
  Object.assign(globalThis, { window, document, HTMLElement: window.HTMLElement, HTMLInputElement: window.HTMLInputElement,
    requestAnimationFrame: (fn: () => void) => setTimeout(fn, 0), IS_REACT_ACT_ENVIRONMENT: true });
  window.HTMLDialogElement.prototype.showModal = function () {this.open = true;};
  window.HTMLDialogElement.prototype.close = function () {this.open = false;};
  window.matchMedia = () => ({ matches:false, addEventListener(){}, removeEventListener(){} }) as unknown as MediaQueryList;
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(document.getElementById('root')!);
  t.after(async () => { await act(async () => root.unmount()); window.close(); });
  let owner = 'casey';
  const writes: unknown[] = [];
  const api = new FlixieApi('https://fixture.invalid', () => ({uid:owner,token:async ()=>'fixture'}), async (url, init) => {
    const path = '/shows/episode-reminders/' + slug;
    if (init?.method === 'PUT') {
      assert.equal(new URL(String(url)).pathname, path + '/250307');
      const body = JSON.parse(String(init.body));
      writes.push(body);
      return Response.json({slug,showId:250307,mode:body.mode,id:body.mode ? 'id' + writes.length : null});
    }
    assert.equal(new URL(String(url)).pathname, path);
    return Response.json({slug,reminders:[]});
  });
  const render = async (uid: string) => {
    owner = uid;
    const session = {api,loading:false,user:{externalId:uid}} as Session;
    await act(async () => root.render(<SessionContext.Provider value={session}><PickArticle pick={pick}/></SessionContext.Provider>));
  };
  const click = async (selector: string) => {
    const button = document.querySelector<HTMLElement>(selector);
    assert.ok(button && !button.matches(':disabled'), selector);
    await act(async () => button.click());
  };
  await render('casey');
  await click('.fx-release-grid a');
  assert.ok(document.querySelector('details[open]'));
  await click('.fx-release-bell');
  assert.deepEqual(writes, []);
  await click('input[value=complete]');
  await click('dialog .fx-primary');
  await click('.fx-release-bell[aria-pressed=true]');
  assert.ok(document.querySelector('input[value=complete]:checked'));
  await click('input[value=premiere]');
  await click('dialog .fx-primary');
  await click('.fx-release-bell');
  await click('.fx-release-editor .fx-text-button');
  assert.ok(document.querySelector('.fx-release-bell[aria-pressed=false]'));
  assert.deepEqual(writes, [{mode:'complete', previousId:null}, {mode:'premiere',previousId:'id1'}, {mode:null, previousId:'id2'}]);
  await click('.fx-release-bell');
  await render('robin');
  assert.equal(document.querySelector('dialog'), null);
  await assert.rejects(api.setGuideReminder('casey',slug,250307,'every',null), SessionChanged);
  assert.equal(writes.length, 3);
});
