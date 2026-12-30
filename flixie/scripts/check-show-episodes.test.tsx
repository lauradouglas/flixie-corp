import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import { act, createElement, useState } from 'react';
import { account } from '../src/web/models';
import { FlixieApi } from '../src/web/api';
import { showSeasons, type ShowSeason } from '../src/web/showSeasons';
import { episodeCatalogue, previewThrough } from '../src/web/episodeCatchUp';

const output = resolve(`.impeccable/review/show-episodes/test-${process.pid}.mjs`);
await mkdir(resolve('.impeccable/review/show-episodes'), { recursive: true });
const compiled = await build({ stdin: { contents: `export {default as ShowSeasons} from './src/web/ShowEpisodesSection';export {SessionContext} from './src/web/auth';`, resolveDir: process.cwd(), loader: 'tsx' }, bundle: true, write: false, format: 'esm', platform: 'node', packages: 'external', jsx: 'automatic', loader: { '.css': 'empty' }, define: { 'import.meta.env': '{}' } });
await writeFile(output, compiled.outputFiles[0].contents);
const runtime = await import(pathToFileURL(output).href);
after(() => unlink(output));

function deferred<T>() {
  let resolve!: (value: T) => void, reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
const fixture: ShowSeason[] = [
  { id: 1, number: 0, name: 'Specials', episodes: [{ id: 1, season: 0, number: 1, name: 'Behind the scenes', overview: 'A public special.', still: '/special.jpg', date: '2024-01-01', runtime: 20, watched: false }] },
  { id: 10, number: 1, name: 'Season 1', episodes: [
    { id: 101, season: 1, number: 1, name: 'Pilot', overview: 'A crew returns home.', still: '/pilot.jpg', date: '2024-01-01', runtime: 45, watched: true },
    { id: 102, season: 1, number: 2, name: 'A new arrival', overview: 'An unexpected visitor arrives.', still: '/arrival.jpg', date: '2024-01-08', runtime: 47, watched: false },
    { id: 103, season: 1, number: 3, name: 'Coming soon', overview: 'The next chapter.', still: '', date: '2099-01-01', runtime: null, watched: false },
    { id: 104, season: 1, number: 4, name: 'Date unknown', overview: '', still: '', date: '', runtime: null, watched: false },
  ] },
  { id: 20, number: 2, name: 'Season 2', episodes: [
    { id: 201, season: 2, number: 1, name: 'The return', overview: 'The crew reunites.', still: '/return.jpg', date: '2025-01-01', runtime: 52, watched: false },
    { id: 202, season: 2, number: 2, name: 'A long journey home', overview: 'The crew begins a journey with an unexpected destination.', still: '/journey.jpg', date: '2025-01-08', runtime: 50, watched: false },
  ] },
];
async function setup(guest = false, previewCount?: number, initial: ShowSeason[] = fixture,
  seasonEpisodes?: (id: number, season: ShowSeason, signal: AbortSignal) => Promise<ShowSeason['episodes']>) {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://127.0.0.1/tv/76331' });
  Object.assign(dom.window.HTMLDialogElement.prototype, {
    showModal() { this.open = true; },
    close() { this.open = false; },
  });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true });
  const { createRoot } = await import('react-dom/client');
  Object.assign(dom.window.HTMLDialogElement.prototype, {
    showModal(){ this.setAttribute('open',''); }, close(){ this.removeAttribute('open'); }
  });
  const root = createRoot(document.getElementById('root')!);
  let data = structuredClone(initial), id = 76331, changes = 0, signIns = 0;
  const reads: { id: number; owner?: { uid: string; id: string }; signal?: AbortSignal }[] = [];
  const writes: { uid: string; owner: string; id: number; episode: number; watched: boolean }[] = [];
  const io = {
    read: async (_id: number, _owner?: { uid: string; id: string }, _signal?: AbortSignal): Promise<ShowSeason[]> => structuredClone(data),
    write: async (_uid: string, _owner: string, _id: number, episode: number, watched: boolean) => {
      data = data.map(season => ({ ...season, episodes: season.episodes.map(item => item.id === episode ? { ...item, watched } : item) }));
      return { watched };
    },
  };
  const seasonWrites: any[] = [];
  const api = {
    seasonEpisodes,
    assertIdentity: (uid:string) => assert.equal(uid,'alex-uid'),
    request: async (path:string, options:any = {}) => {
      if (!options.method) return {showId:id,seasons:[1,2].map(seasonNumber=>({seasonNumber,canRate:true,userRating:null}))};
      const {body}=options;
      seasonWrites.push({path, ...options});
      if(options.method === 'PUT')return {seasonNumber:Number(path.split('/').at(-1)),rating:body.rating};
      const episodeIds=body.episodes.map((e:any)=>e.id);
      data=data.map(s=>({...s,episodes:s.episodes.map(e=>episodeIds.includes(e.id)?{...e, watched:body.action==='mark'}:e)}));
      return {episodeIds,revision:'confirmed-batch'};
    },
    seasons: (id: number, owner?: { uid: string; id: string }, signal?: AbortSignal) => { reads.push({ id, owner, signal }); return io.read(id, owner, signal); },
    setEpisodeProgress: (uid: string, owner: string, id: number, episode: number, watched: boolean) => { writes.push({ uid, owner, id, episode, watched }); return io.write(uid, owner, id, episode, watched); },
  };
  const session = { user: guest ? null : account({ id: 'alex', externalId: 'alex-uid', username: 'Fictional Alex' }, 'alex-uid'), api };
  function Harness() {
    const [revision, setRevision] = useState(0);
    return createElement(runtime.SessionContext.Provider, { value: session }, createElement(runtime.ShowSeasons, { id, revision, previewCount, onChange: () => { changes++; setRevision(n => n + 1); }, onSignIn: () => { signIns++; } }));
  }
  const render = async () => act(async () => root.render(createElement(Harness)));
  await render();
  return { dom, doc: dom.window.document, session, io, reads, writes, seasonWrites, render, data: () => structuredClone(data), changes: () => changes, signIns: () => signIns,
    title: (value: number) => { id = value; },
    click: async (selector: string) => act(async () => { (document.querySelector(selector) as HTMLElement).click(); }),
    season: async (value: number, selector = 'select') => act(async () => { const select = document.querySelector<HTMLSelectElement>(selector)!; select.value = String(value); select.dispatchEvent(new dom.window.Event('change', { bubbles: true })); }),
    close: async () => { await act(async () => root.unmount()); dom.window.close(); },
  };
}

test('unwatched details are visible before watching; explicit hiding is reversible and release guards remain', async () => {
  const t = await setup();
  try {
    const rows = t.doc.querySelectorAll('li');
    assert.match(rows[1].textContent!, /A new arrival/);
    assert.match(rows[1].textContent!, /An unexpected visitor arrives/);
    assert.match(rows[1].querySelector('img')!.src, /arrival.jpg/);
    assert.equal((t.doc.querySelector('input') as HTMLInputElement).checked, true);
    assert.equal(t.doc.querySelectorAll('details').length, 0);
    assert.equal((rows[2].querySelector('button') as HTMLButtonElement).disabled, true);
    assert.equal((rows[3].querySelector('button') as HTMLButtonElement).disabled, true);
    await t.click('input');
    assert.equal(rows[1].querySelector('h3')!.textContent, 'Episode 2');
    assert.equal(rows[1].querySelector('img'), null);
    assert(rows[1].querySelector('details:not([open])'));
    assert.match(rows[0].querySelector('h3')!.textContent!, /Pilot/, 'watched details stay visible');
    await t.click('input');
    assert.match(rows[1].querySelector('h3')!.textContent!, /A new arrival/);
    await t.season(0);
    assert.equal((t.doc.querySelector('li button') as HTMLButtonElement).disabled, true);
    assert.equal(t.writes.length, 0);
  } finally { await t.close(); }
});

test('watched updates retain the same rows, images, focus and season throughout save and background refresh', async () => {
  const t = await setup();
  const save = deferred<{ watched: boolean }>(), refresh = deferred<ShowSeason[]>();
  try {
    await t.season(2);
    const list = t.doc.querySelector('ol')!, row = t.doc.querySelector('li')!, image = row.querySelector('img')!;
    const button = row.querySelector('button')!;
    button.focus();
    t.io.write = () => save.promise;
    t.io.read = () => refresh.promise;
    await act(async () => { button.click(); button.click(); });
    assert.equal(t.writes.length, 1);
    assert.equal(button.textContent, 'Saving…');
    assert.equal(t.doc.querySelector('ol'), list);
    await act(async () => save.resolve({ watched: true }));
    assert.equal(t.reads.length, 2, 'one background catalogue read per confirmed save');
    assert.equal(t.doc.querySelector('ol'), list);
    assert.equal(t.doc.querySelector('li'), row);
    assert.equal(row.querySelector('img'), image);
    assert.equal(row.querySelector('button'), button);
    assert.equal(t.doc.activeElement, button);
    assert.equal(t.doc.querySelector('select')!.value, '2');
    assert.equal(button.getAttribute('aria-pressed'), 'true');
    assert.match(t.doc.body.textContent!, /1 of 2 watched/);
    assert.equal(t.doc.querySelector('.fx-loading'), null);
    const updated = t.data(); updated[2].episodes[0].watched = true;
    await act(async () => refresh.resolve(updated));
    assert.equal(t.doc.querySelector('ol'), list);
    t.io.read = async () => t.data();
    t.io.write = async () => ({ watched: false });
    await t.click('li button');
    assert.equal(t.writes.at(-1)!.watched, false);
    assert.equal(button.getAttribute('aria-pressed'), 'false');
    assert.match(t.doc.body.textContent!, /0 of 2 watched/);
    assert.equal(t.doc.querySelector('ol'), list);
  } finally { await t.close(); }
});

test('failed writes and failed refreshes retain the list and expose recovery without false success', async () => {
  const t = await setup();
  try {
    const list = t.doc.querySelector('ol')!, row = t.doc.querySelectorAll('li')[1];
    t.io.write = async () => { throw Error('This fictional save failed. Please retry.'); };
    t.io.read = async () => { throw Error('This fictional refresh failed.'); };
    await t.click('li:nth-child(2) button');
    assert.equal(t.doc.querySelector('ol'), list);
    assert.equal(row.querySelector('button')!.getAttribute('aria-pressed'), 'false');
    assert.match(t.doc.body.textContent!, /save failed/);
    assert.equal(t.changes(), 0);
    assert.equal(t.doc.querySelector('[role=status]')!.textContent, '');
    t.io.read = async () => t.data();
    await t.click('.fx-error button');
    assert.equal(t.doc.querySelector('.fx-error'), null);
    t.io.read = async () => { throw Error('Refresh unavailable.'); };
    t.io.write = async () => ({ watched: true });
    await t.click('li:nth-child(2) button');
    assert.equal(row.querySelector('button')!.getAttribute('aria-pressed'), 'true');
    assert.match(t.doc.body.textContent!, /2 of 4 watched/);
    assert.match(t.doc.querySelector('.fx-error')!.textContent!, /could not be refreshed/);
    assert.equal(t.doc.querySelector('ol'), list);
    assert.equal(t.doc.querySelector('.fx-form-error'), null);
  } finally { await t.close(); }
});

test('an older read cannot overwrite a confirmed save', async () => {
  const t = await setup(); const older = deferred<ShowSeason[]>(), latest = deferred<ShowSeason[]>();
  try {
    t.io.read = () => older.promise;
    t.io.write = async () => { throw Error('Uncertain response.'); };
    await t.click('li:nth-child(2) button');
    const signal = t.reads.at(-1)!.signal!;
    t.io.read = () => latest.promise;
    t.io.write = async () => ({ watched: true });
    await t.click('li:nth-child(2) button');
    assert.equal(signal.aborted, true);
    await act(async () => older.resolve(t.data()));
    assert.equal(t.doc.querySelector('li:nth-child(2) button')!.getAttribute('aria-pressed'), 'true');
    const updated = t.data(); updated[1].episodes[1].watched = true;
    await act(async () => latest.resolve(updated));
    assert.match(t.doc.body.textContent!, /2 of 4 watched/);
  } finally { await t.close(); }
});

test('account and show changes clear retained progress and ignore late reads and saves', async () => {
  const t = await setup(); const oldSave = deferred<{ watched: boolean }>(), oldRead = deferred<ShowSeason[]>();
  try {
    await t.click('input');
    t.io.write = () => oldSave.promise;
    await t.click('li:nth-child(2) button');
    t.io.read = () => oldRead.promise;
    t.session.user = account({ id: 'robin', externalId: 'robin-uid' }, 'robin-uid');
    await t.render();
    assert.equal(t.doc.querySelector('ol'), null);
    await act(async () => oldSave.resolve({ watched: true }));
    assert.equal(t.changes(), 0);
    t.title(999);
    t.io.read = async () => [];
    await t.render();
    await act(async () => oldRead.resolve(t.data()));
    assert.equal(t.doc.querySelector('ol'), null);
    assert.match(t.doc.body.textContent!, /Episodes aren’t available yet/);
    t.title(76331); t.io.read = async () => t.data(); await t.render();
    assert.equal((t.doc.querySelector('input') as HTMLInputElement).checked, true);
  } finally { await t.close(); }
});

test('guest episode browsing opens sign-in without a progress write', async () => {
  const t = await setup(true);
  try {
    assert.match(t.doc.querySelectorAll('li')[1].textContent!, /An unexpected visitor arrives/);
    await t.click('li:nth-child(2) button');
    assert.equal(t.signIns(), 1);
    assert.equal(t.writes.length, 0);
    assert.equal(t.reads[0].owner, undefined);
  } finally { await t.close(); }
});

test('expanded season previews keep every episode actionable and retain expansion, spoiler choice and focus after saves', async () => {
  const t = await setup(false, 1);
  try {
    await t.season(2);
    assert.equal(t.doc.querySelectorAll('li').length, 1);
    assert.match(t.doc.querySelector('.fx-all-episodes')!.textContent!, /View all 2 episodes/);
    await t.click('input');
    await t.click('.fx-all-episodes');
    assert.equal(t.doc.querySelectorAll('li').length, 2);
    assert.equal(t.doc.querySelector('.fx-all-episodes')!.getAttribute('aria-expanded'), 'true');
    const row=t.doc.querySelector('li:nth-child(2)')!, button=row.querySelector('button')!;
    assert.equal(row.querySelector('h3')!.textContent, 'Episode 2');
    button.focus();
    await t.click('li:nth-child(2) button');
    assert.equal(t.writes.length, 1);
    assert.equal(t.writes[0].episode, 202);
    assert.equal(t.writes[0].watched, true);
    assert.equal(button.getAttribute('aria-pressed'), 'true');
    assert.equal(t.doc.activeElement, button);
    assert.equal(t.doc.querySelector('li:nth-child(2)'), row);
    assert.equal(t.doc.querySelectorAll('li').length, 2);
    assert.equal((t.doc.querySelector('input') as HTMLInputElement).checked, false);
    assert.match(t.doc.body.textContent!, /1 of 2 watched/);
    await t.click('li:nth-child(2) button');
    assert.equal(t.writes.at(-1)!.watched, false);
    assert.equal(button.getAttribute('aria-pressed'), 'false');
    assert.match(t.doc.body.textContent!, /0 of 2 watched/);
    await t.season(1);
    assert.equal(t.doc.querySelectorAll('li').length, 1);
    assert.equal(t.doc.querySelector('.fx-all-episodes')!.getAttribute('aria-expanded'), 'false');
    assert.equal((t.doc.querySelector('input') as HTMLInputElement).checked, false);
    await t.click('.fx-all-episodes');
    assert.equal(t.doc.querySelectorAll('li').length, 4);
    assert.equal((t.doc.querySelector('li:nth-child(3) button') as HTMLButtonElement).disabled, true);
    assert.equal((t.doc.querySelector('li:nth-child(4) button') as HTMLButtonElement).disabled, true);
  } finally { await t.close(); }
});

test('expanded episode previews survive save failures and guest gates without false watched progress', async () => {
  const t = await setup(false, 1);
  try {
    await t.season(2);
    await t.click('.fx-all-episodes');
    t.io.write=async()=>{throw Error('Fictional save failure');};
    await t.click('li:nth-child(2) button');
    assert.equal(t.doc.querySelectorAll('li').length, 2);
    assert.equal(t.doc.querySelector('.fx-all-episodes')!.getAttribute('aria-expanded'), 'true');
    assert.equal(t.doc.querySelector('li:nth-child(2) button')!.getAttribute('aria-pressed'), 'false');
    assert.match(t.doc.querySelector('[role=alert]')!.textContent!, /Fictional save failure/);
    assert.equal(t.changes(), 0);
  } finally { await t.close(); }
  const guest=await setup(true, 1);
  try {
    await guest.season(2);
    await guest.click('.fx-all-episodes');
    await guest.click('li:nth-child(2) button');
    assert.equal(guest.signIns(), 1);
    assert.equal(guest.writes.length, 0);
    assert.equal(guest.doc.querySelectorAll('li').length, 2);
  } finally { await guest.close(); }
});

const stamp = '2026-10-01T14:30:00.000Z';
function attachBatch(t: Awaited<ReturnType<typeof setup>>, respond: (index:number) => Promise<Response>, catchUp = false) {
  const writes: unknown[] = [];
  const client = new FlixieApi('https://example.invalid', () => t.session.user && ({
    uid:t.session.user.externalId, token:async () => 'local',
  }), async (url,init) => {
    assert.equal(String(url),'https://example.invalid/users/alex/shows/76331/' + (catchUp ? 'episode-catch-up' : 'episodes/progress'));
    assert.equal(init.method,catchUp ? 'POST' : 'PATCH');
    assert.equal(new Headers(init.headers).get('authorization'),'Bearer local');
    writes.push(JSON.parse(String(init.body)));
    return respond(writes.length);
  });
  Object.assign(t.session.api,{changeSeasonProgress:client.changeSeasonProgress.bind(client),
    clearPublicReads:client.clearPublicReads.bind(client)});
  return writes;
}

test('one mark includes hidden released episodes, preserves old watches and undoes only confirmed IDs', async () => {
  const data = structuredClone(fixture);
  const season = data[1];
  season.episodes.push({...season.episodes[1], id:105, number:5});
  const t = await setup(false,1,data);
  const mark = deferred<Response>(), refresh = deferred<ShowSeason[]>();
  try {
    t.io.read = async () => structuredClone(data);
    const writes = attachBatch(t, async n => n === 1 ? mark.promise : Response.json({episodeIds:[102]}));
    await t.click('input');
    const markButton = t.doc.querySelector<HTMLButtonElement>('.fx-season-actions button')!;
    assert.match(markButton.textContent!,/Mark 2 released episodes watched/);
    assert.equal(t.doc.querySelectorAll('li').length,1);
    await act(async () => {markButton.click();markButton.click();});
    const episodes = [2,5].map(number => ({id:100+number,season:1,number,previous:null}));
    assert.deepEqual(writes,[{action:'mark',watchedAt:null,episodes}]);
    for (const item of season.episodes) if ([102,105].includes(item.id)) item.watched=true;
    await act(async () => {mark.resolve(Response.json({episodeIds:[105,102],revision:stamp}));});
    assert.equal(t.changes(),1);
    assert.match(t.doc.body.textContent!, /3 of 5 watched/);
    t.io.read = () => refresh.promise;
    await t.click('button[aria-label^="Undo"]');
    assert.deepEqual(writes[1],{action:'undo',episodes,revision:stamp,restoreWatched:false});
    assert.match(t.doc.body.textContent!, /Later edits were kept/);
    await t.click('.fx-all-episodes');
    const states = () => [...t.doc.querySelectorAll('li button')].map(b => b.getAttribute('aria-pressed'));
    assert.deepEqual(states(),['true','false','false','false','true']);
    season.episodes[1].watched=false;
    await act(async () => {refresh.resolve(data);});
    assert.deepEqual(states(),['true','false','false','false','true']);
    assert.equal(t.doc.querySelector('input')!.checked,false);
    assert.equal(t.writes.length,0);
    assert.equal(t.changes(),2);
    await t.season(0);
    assert.equal(t.doc.querySelector('.fx-season-actions button'),null);
  } finally {await t.close();}
});

test('season conflict and invalid receipt require a progress refresh before a new attempt', async () => {
  for (const reply of [Response.json({message:'Selection changed'},{status:409}), Response.json({episodeIds:[999],revision:stamp})]) {
    const t = await setup();
    try {
      const writes = attachBatch(t, async () => reply);
      const refresh = deferred<ShowSeason[]>();
      t.io.read=()=>refresh.promise;
      await t.click('.fx-season-actions button');
      assert.equal(t.reads.length,2);
      assert.ok(t.doc.querySelector('[role="alert"]'));
      assert.ok(t.doc.querySelector<HTMLButtonElement>('.fx-season-actions button')!.disabled);
      await t.click('.fx-season-actions button');
      assert.equal(writes.length,1);
      assert.equal(t.changes(),0);
      const data=t.data();
      data[1].episodes[1].watched=true;
      await act(async () => {refresh.resolve(data);});
      assert.equal(t.doc.querySelector('.fx-season-actions button'),null);
      assert.match(t.doc.body.textContent!, /2 of 4 watched/);
    } finally {await t.close();}
  }
});

test('episode batches belong to the original viewer and never appear for guests', async () => {
  const t = await setup();
  const mark = deferred<Response>();
  try {
    attachBatch(t,()=>mark.promise);
    await t.click('.fx-season-actions button');
    t.session.user=account({id:'other',externalId:'next'},'next');
    await t.render();
    await act(async () => {mark.resolve(Response.json({episodeIds:[102],revision:stamp}));});
    assert.equal(t.changes(),0);
    assert.equal(t.doc.querySelector('button[aria-label^="Undo"]'),null);
    t.session.user=null;
    await t.render();
    assert.equal(t.doc.querySelector('.fx-season-actions button'),null);
    await t.click('li:nth-child(2) button');
    assert.equal(t.signIns(),1);
  } finally {await t.close();}
});

test('indexed seasons use private progress with the complete public season and refresh only the progress after saving',async()=>{
  const index = {...fixture[1],episodes:[],episodeCount:4,watchedIds:[101]};
  let details=0;
  const t=await setup(false,1,[index],async()=>{
    details++;
    return fixture[1].episodes.map(e=>({...e,watched:false}));
  });
  try {
    const writes=attachBatch(t,async()=>{
      index.watchedIds.push(102);
      return Response.json({episodeIds:[102],revision:stamp});
    });
    t.io.read=async()=>[structuredClone(index)];
    const before=t.reads.length, detailReads=details;
    assert.equal(detailReads,1);
    assert.equal(t.doc.querySelectorAll('li').length,1);
    assert.match(t.doc.body.textContent!,/Mark 1 released episode watched/);
    await t.click('.fx-season-actions button');
    assert.deepEqual(writes,[{action:'mark',watchedAt:null,episodes:[{id:102,season:1,number:2,previous:null}]}]);
    assert.equal(t.reads.length,before+1);
    assert.equal(details,detailReads);
    assert.match(t.doc.body.textContent!,/2 of 4 watched/);
  } finally {await t.close();}
});

const openPicker = '.fx-catch-up-open';
const confirmRange = 'dialog .fx-catch-up-summary button';
const episodeButton = (number: number) => `dialog button[aria-label="Episode ${number}"]`;

function catchUpIndex(count = 2) {
  return showSeasons({
    id: 76331, episodeProgressCapabilities: {catchUp: true},
    seasons: Array.from({length: count}, (_, i) => ({
      id: 10 + i, seasonNumber: i + 1, episodesPending: true, catalogueEpisodeCount: 3, episodeCount: 3,
      progress: i === 0 ? [{episodeId:101,watched:true}] : i === 1 ? [{episodeId:202,watched:true}] : [],
    })),
  }, 76331);
}
function publicEpisodes(season: number) {
  return [1,2,3].map(number => ({
    ...fixture[1].episodes[0], season, number, id:season*100+number,
    watched:true, // The private index must win even if public data includes a stray flag.
  }));
}

test('the picker reviews earlier seasons, saves one exact range and undoes only new watches still at that revision', async () => {
  const index = catchUpIndex();
  const requests: number[] = [];
  const t = await setup(false, 1, index, async (_, s) => {
    requests.push(s.number);
    return publicEpisodes(s.number);
  });
  try {
    const mark = deferred<Response>();
    const writes = attachBatch(t, async n => n === 1 ? mark.promise : Response.json({episodeIds:[201, 103]}), true);
    assert.deepEqual(requests, [1]);
    await t.click('input');
    await t.click(openPicker);
    assert.equal(t.doc.querySelector<HTMLSelectElement>('dialog select')!.value, '1');
    assert.ok(t.doc.querySelector<HTMLButtonElement>(confirmRange)!.disabled);
    await t.click(episodeButton(1));
    assert.match(t.doc.querySelector(confirmRange)!.textContent!, /Already watched/);
    await t.season(2, 'dialog select');
    assert.deepEqual(requests, [1,2]);
    assert.ok(t.doc.querySelector<HTMLButtonElement>(confirmRange)!.disabled);
    await t.click(episodeButton(2));
    const copy = t.doc.querySelector('dialog')!.textContent!;
    assert.match(copy, /Season 1 and episodes 1–2 of season 2/);
    assert.match(copy, /Up next · S2 E3/);
    assert.match(copy, /2 episodes are already marked/);
    assert.match(copy, /New watches will be undated/);
    assert.match(copy, /Mark 3 episodes watched/);
    assert.doesNotMatch(copy, /Pilot|crew returns/);
    assert.equal(writes.length, 0);
    const button = t.doc.querySelector<HTMLButtonElement>(confirmRange)!;
    await act(async () => {button.click(); button.click();});
    assert.deepEqual(writes, [{action:'mark', seasonNumber:2, episodeNumber:2, episodeId:202, episodeIds:[102,103,201]}]);
    assert.equal(t.doc.querySelector('dialog'), null);
    assert.ok(t.doc.querySelector<HTMLButtonElement>(openPicker)!.disabled);
    const refresh = deferred<ShowSeason[]>();
    t.io.read = () => refresh.promise;
    await act(async () => mark.resolve(Response.json({episodeIds:[201,102,103], revision:stamp})));
    assert.equal(t.changes(), 1);
    assert.equal(t.doc.querySelector('select')!.value, '2');
    assert.match(t.doc.body.textContent!, /2 of 3 watched/);
    assert.match(t.doc.querySelector('.fx-current-episode')!.textContent!, /season 2, episode 3/);
    assert.equal(t.doc.querySelector('input')!.checked, false);
    index[0].watchedIds = [101,102,103];
    index[1].watchedIds = [201,202];
    await act(async () => refresh.resolve(structuredClone(index)));
    index[0].watchedIds = [101,102]; // A later edit to 102 must survive Undo.
    index[1].watchedIds = [202];
    t.io.read = async () => structuredClone(index);
    await t.click('button[aria-label^="Undo"]');
    assert.deepEqual(writes[1], {action:'undo', revision:stamp, episodeIds:[102,103,201]});
    assert.match(t.doc.body.textContent!, /Restored 2 episodes. Later edits were kept/);
    assert.match(t.doc.querySelector('.fx-current-episode')!.textContent!, /season 1, episode 3/);
    assert.match(t.doc.body.textContent!, /1 of 3 watched/);
    await t.season(1);
    assert.match(t.doc.body.textContent!, /2 of 3 watched/);
    assert.equal(t.changes(), 2);
    assert.equal(t.writes.length, 0);
  } finally { await t.close(); }
});

test('the episode shortcut preselects even a watched episode and cancel leaves the one-tap action unchanged', async () => {
  const data = structuredClone(fixture);
  data[1].episodes.splice(2);
  data[2].episodes[0].watched = true;
  data.forEach(s => s.supportsCatchUp = true);
  const t = await setup(false, 2, data);
  try {
    await t.season(0);
    assert.equal(t.doc.querySelector(openPicker), null);
    await t.season(2);
    await t.click('li button[aria-haspopup="dialog"]');
    assert.equal(t.doc.querySelector<HTMLSelectElement>('dialog select')!.value, '2');
    assert.equal(t.doc.querySelectorAll('dialog option').length, 2);
    assert.equal(t.doc.querySelector(episodeButton(1))!.getAttribute('aria-pressed'), 'true');
    assert.match(t.doc.querySelector(confirmRange)!.textContent!, /Mark 1 episode watched/);
    await t.click('dialog button[aria-label="Close"]');
    assert.equal(t.changes(), 0);
    await t.click('li:nth-child(2) button');
    assert.equal(t.writes.length, 1);
    assert.equal(t.writes[0].episode, 202);
    assert.equal(t.doc.querySelector('dialog'), null);
  } finally { await t.close(); }
  const guest = await setup(true, 1, data);
  try { assert.equal(guest.doc.querySelector('[aria-haspopup="dialog"]'), null); }
  finally { await guest.close(); }
  const legacy = await setup();
  try { assert.equal(legacy.doc.querySelector('[aria-haspopup="dialog"]'), null); }
  finally { await legacy.close(); }
});

test('a long show checks only requested seasons, retries just the missing one and drops the picker on account change', async () => {
  const requests: number[] = [];
  let fail = true;
  const t = await setup(false, 1, catchUpIndex(23), async (_, s) => {
    requests.push(s.number);
    if (s.number === 22 && fail) throw Error('Season offline');
    return publicEpisodes(s.number);
  });
  try {
    await t.click(openPicker);
    assert.equal(t.doc.querySelectorAll('dialog option').length, 23);
    await t.season(22, 'dialog select');
    assert.equal(t.doc.querySelector(confirmRange), null);
    assert.ok(t.doc.querySelector('dialog [role="alert"]'));
    assert.equal(requests.length, 22);
    fail = false;
    await t.click('dialog .fx-error button');
    assert.equal(requests.length, 23);
    assert.equal(requests.at(-1), 22);
    assert.ok(!requests.includes(23));
    await t.click(episodeButton(1));
    assert.match(t.doc.querySelector('dialog')!.textContent!, /Seasons 1–21 and episode 1 of season 22/);
    assert.match(t.doc.querySelector(confirmRange)!.textContent!, /Mark 62 episodes watched/);
    t.session.user = account({id:'other',externalId:'other-uid'},'other-uid');
    await t.render();
    assert.equal(t.doc.querySelector('dialog'), null);
    assert.equal(t.changes(), 0);
  } finally { await t.close(); }
});

test('cross-season conflicts and mismatched receipts refresh once without replaying the write', async () => {
  for (const response of [Response.json({message:'Selection changed'},{status:409}),
    Response.json({episodeIds:[101],revision:stamp}), Response.json({episodeIds:[102],revision:'bad'})]) {
    const t = await setup(false, 1, catchUpIndex(), async (_, s) => publicEpisodes(s.number));
    try {
      const writes = attachBatch(t, async () => response, true);
      await t.click(openPicker);
      await t.click(episodeButton(2));
      await t.click(confirmRange);
      assert.equal(writes.length, 1);
      assert.equal(t.reads.length, 2);
      assert.equal(t.changes(), 0);
      assert.ok(t.doc.querySelector('[role="alert"]'));
      assert.equal(t.doc.querySelector('button[aria-label^="Undo"]'), null);
      assert.match(t.doc.body.textContent!, /1 of 3 watched/);
    } finally { await t.close(); }
  }
});

test('only a confirmed full season can skip broadcast numbers, and missing dates, seasons or future releases stop catch-up', () => {
  const first = {...fixture[1], episodes:publicEpisodes(1)};
  first.episodes[2].number = 4;
  const later = {...fixture[2],episodes:publicEpisodes(2)};
  const ids = (seasons: ShowSeason[]) => episodeCatalogue(seasons, new Map()).ordered.map(e => e.id);
  assert.deepEqual(ids([first,later]), [101,102]);
  const verified = {...first, catalogueEpisodeCount:3};
  assert.deepEqual(ids([fixture[0],verified,later]), [101,102,103,201,202,203]);
  assert.deepEqual(ids([{...verified, catalogueEpisodeCount:4},later]), []);
  assert.deepEqual(ids([later]), []);
  for (const date of ['', '2025-02-30', '2099-01-01']) {
    const episodes = publicEpisodes(1);
    episodes[1].date = date;
    assert.deepEqual(ids([{...first,episodes},later]), [101]);
  }
  later.episodes[0].id = 102;
  assert.equal(previewThrough(episodeCatalogue([verified,later], new Map()), 202), undefined);
});

test('a member on episode ten can find it in the collapsed list, hide spoilers and complete the show', async () => {
  const episodes = Array.from({length:10}, (_,i) => ({
    ...fixture[1].episodes[1], id:101+i, number:1+i, watched:i<9, name:i===9 ? 'Finale' : 'Earlier episode',
  }));
  const t = await setup(false, 2, [{...fixture[1], episodes}]);
  try {
    const panel = () => t.doc.querySelector('.fx-current-episode')!;
    assert.equal(t.doc.querySelectorAll('li').length, 2);
    assert.match(panel().textContent!, /You’re on season 1, episode 10/);
    assert.match(panel().textContent!, /Finale · 47 min/);
    assert.match(panel().querySelector('img')!.src, /arrival.jpg/);
    await t.click('input');
    assert.doesNotMatch(panel().textContent!, /Finale/);
    assert.equal(panel().querySelector('img'), null);
    await t.click('.fx-current-actions .fx-text-button');
    assert.equal(t.doc.querySelectorAll('li').length, 10);
    assert.equal(t.doc.activeElement, t.doc.querySelector('li:nth-child(10)'));
    assert.equal(t.doc.querySelector('li:nth-child(10) h3')!.textContent, 'Episode 10');
    assert.equal(t.writes.length, 0);
    await t.click('.fx-current-actions .fx-primary');
    assert.deepEqual(t.writes.map(w => [w.episode,w.watched]), [[110,true]]);
    assert.match(panel().textContent!, /all caught up/);
    assert.equal(panel().querySelector('button'), null);
    assert.match(t.doc.body.textContent!, /10 of 10 watched/);
    await t.click('li:nth-child(7) button');
    assert.match(panel().textContent!, /season 1, episode 7/);
    assert.equal(panel().querySelector('img'), null);
  } finally { await t.close(); }
});

test('opening a later season uses the actual first gap, respects combined broadcasts and keeps the position while browsing', async () => {
  const index = catchUpIndex(23);
  for (let i=0; i<21; i++) index[i].watchedIds = publicEpisodes(i+1).map(e => e.id);
  index[21].watchedIds = [2201,2202];
  const requests: number[] = [];
  const t = await setup(false, 2, index, async (_, season) => {
    requests.push(season.number);
    const list = publicEpisodes(season.number);
    list[2].number = 4;
    return list;
  });
  try {
    const position = () => t.doc.querySelector('.fx-current-episode h3')!.textContent!;
    assert.deepEqual(requests,[22]);
    assert.equal(t.doc.querySelector('select')!.value,'22');
    assert.match(position(), /season 22, episode 4/);
    await t.season(1);
    assert.match(position(), /season 22, episode 4/);
    await t.click('.fx-current-actions .fx-text-button');
    assert.equal(t.doc.querySelector('select')!.value,'22');
    assert.equal(t.doc.activeElement,t.doc.querySelector('li:nth-child(3)'));
    assert.equal(t.writes.length,0);
    assert.ok(requests.every(n=>n===22 || n===1));
    saveIndexedWatches(t, index);
    await t.click('.fx-current-actions .fx-primary');
    assert.equal(t.writes[0].episode, 2203);
    assert.match(position(), /season 23, episode 1/);
    assert.equal(t.doc.querySelector('select')!.value,'22');
    assert.equal(requests.at(-1),23);
  } finally { await t.close(); }
});

test('current episode survives failed saves, follows confirmed season changes and never offers future watches', async () => {
  const season = structuredClone(fixture[1]);
  const t = await setup(false, 1, [season]);
  try {
    const panel = () => t.doc.querySelector('.fx-current-episode')!;
    const write = t.io.write;
    t.io.write = async () => { throw Error('Could not save.'); };
    await t.click('.fx-current-actions .fx-primary');
    assert.match(panel().textContent!,/season 1, episode 2/);
    assert.match(t.doc.querySelector('[role="alert"]')!.textContent!, /Could not save/);
    t.io.write = write;
    attachBatch(t,async () => {
      season.episodes[1].watched = true;
      return Response.json({episodeIds:[102],revision:stamp});
    });
    t.io.read = async () => [structuredClone(season)];
    await t.click('.fx-season-actions button');
    assert.match(panel().textContent!, /all caught up/);
    assert.match(panel().textContent!, /episode 3 · Airs .*2099/);
    assert.equal(panel().querySelector('button'), null);
    t.session.user = null;
    await t.render();
    assert.equal(t.doc.querySelector('.fx-current-episode'), null);
  } finally { await t.close(); }
});

test('specials and unstarted shows do not create a personal position', async () => {
  const data = structuredClone(fixture);
  data[0].episodes[0].watched = true;
  data[1].episodes[0].watched = false;
  const t = await setup(false, 2, data);
  try {
    assert.equal(t.doc.querySelector('.fx-current-place'), null);
    await t.click('li:nth-child(2) button');
    assert.match(t.doc.querySelector('.fx-current-episode')!.textContent!, /season 1, episode 1/);
  } finally { await t.close(); }
});

function saveIndexedWatches(t: Awaited<ReturnType<typeof setup>>, index: ShowSeason[]) {
  t.io.write = async (_uid,_owner,_id,episode,watched) => {
    const season = index.find(s => publicEpisodes(s.number).some(e => e.id === episode))!;
    season.watchedIds = season.watchedIds!.filter(id => id !== episode);
    if (watched) season.watchedIds.push(episode);
    return {watched};
  };
  t.io.read = async () => structuredClone(index);
}

test('an earlier undated episode does not hide released episodes in a later season', async () => {
  const index = catchUpIndex(3);
  index[0].watchedIds = [101,102];
  const requests: number[] = [];
  const t = await setup(false, 2, index, async (_, season) => {
    requests.push(season.number);
    const episodes = publicEpisodes(season.number);
    if (season.number === 1) episodes[2].date = '';
    return episodes;
  });
  try {
    const position = () => t.doc.querySelector('.fx-current-episode h3')!.textContent!;
    assert.match(position(), /season 2, episode 1/);
    assert.deepEqual(requests, [1,2]);
    saveIndexedWatches(t, index);
    await t.click('.fx-current-actions .fx-primary');
    assert.deepEqual(t.writes.map(w => w.episode), [201]);
    assert.match(position(), /season 2, episode 3/);
    assert.deepEqual(requests, [1,2]);
  } finally { await t.close(); }
});

test('catch-up ignores existing and unreleased episodes, undoes only this batch and rates a separate season', async () => {
  const t = await setup();
  const click = async (label: string) => act(async () => {
    const button = [...t.doc.querySelectorAll('button')].find(b => b.textContent === label);
    assert.ok(button, label);
    button.click();
  });
  try {
    await click('Catch up');
    await click('Mark 1 watched');
    const [mark] = t.seasonWrites;
    assert.equal(mark.path, '/users/alex/shows/76331/episodes/progress');
    assert.deepEqual(mark.body.episodes, [{id:102, season:1, number:2, previous:null}]);
    assert.equal(t.doc.querySelector('li:nth-child(2) button')!.getAttribute('aria-pressed'), 'true');
    await click('Undo catch-up');
    const undo = t.seasonWrites[1].body;
    assert.equal(undo.action, 'undo');
    assert.equal(undo.revision, 'confirmed-batch');
    assert.deepEqual(undo.episodes, mark.body.episodes);
    assert.equal(t.doc.querySelector('li:nth-child(2) button')!.getAttribute('aria-pressed'), 'false');
    await t.season(2);
    await click('Catch up');
    await click('Mark 2 watched');
    assert.match(t.doc.body.textContent!, /Finished season 2/);
    await click('Rate season');
    await act(async () => {
      const select = t.doc.querySelector('dialog select') as HTMLSelectElement;
      select.value='8.5';
      select.dispatchEvent(new t.dom.window.Event('change', {bubbles:true}));
    });
    await click('Save rating');
    assert.deepEqual(t.seasonWrites.at(-1), {path:'/shows/76331/season-ratings/2',method:'PUT',body:{rating:8.5}});
    assert.match(t.doc.body.textContent!, /Season rating saved/);
  } finally { await t.close(); }
});
