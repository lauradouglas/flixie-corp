import {after,test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdir,writeFile,unlink} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {JSDOM} from 'jsdom';
import {act,createElement} from 'react';
import {site} from '../src/site';
import {account,continued,diaryEntry,film,plan,watchlist,type Film} from '../src/web/models';
import {FlixieApi,SessionChanged} from '../src/web/api';
import {defaultWatchlistFilters,mergeWatchlistDetails,selectWatchlist,watchlistOptions,type WatchlistFilters} from '../src/web/watchlistSelection';
import type {Action} from '../src/web/actions';

const payload={detailsIncluded:true,movieWatchlistWithWatchedStatus:[
  {createdAt:'2026-11-25',watched:true,movie:{id:348,title:'Alien',genres:['Horror','Science Fiction'],runtime:117,releaseDate:'1979-05-25',tmdbVoteAverage:8.2,tmdbVoteCount:15000}},
  {createdAt:'2026-11-28',watched:false,movie:{id:912649,title:'The Odyssey',genres:['Adventure'],runtime:null,releaseDate:'2027-07-17'}},
  {createdAt:'2026-11-26',watched:false,movie:{id:557,title:'Spider-Man',genres:['Action'],runtime:121,releaseDate:'2002-05-03',tmdbVoteAverage:7.4,tmdbVoteCount:12000}},
  {createdAt:'2026-11-24',watched:false,movie:{id:4,title:'Obsession',genres:['Thriller'],runtime:90,releaseDate:'invalid'}},
],showWatchlistWithWatchedStatus:[
  {createdAt:'2026-11-27',watched:false,show:{id:203857,title:'The Diplomat',genres:['Drama'],episodeRuntime:56,firstAirDate:'2023-04-20',tmdbVoteAverage:7.6,tmdbVoteCount:550}},
]};
const titles=watchlist(payload);
const select=(extra:Partial<WatchlistFilters>)=>selectWatchlist(titles,{...defaultWatchlistFilters,...extra},new Date(2026,10,28));
test('watchlist search, media, genre, year, rating, length, release and watch state combine without changing the library',()=>{
  const before=JSON.stringify(titles);
  assert.deepEqual(select({query:'  aLIen ',media:'movie',genre:'Horror',year:'1979',minimumRating:'8',maximumRuntime:'120',release:'released',watched:'watched'}).map(item=>item.id),[348]);
  assert.deepEqual(select({media:'show',maximumRuntime:'60'}).map(item=>item.title),['The Diplomat']);
  assert.deepEqual(select({release:'upcoming'}).map(item=>item.title),['The Odyssey']);
  assert.deepEqual(select({release:'unknown'}).map(item=>item.title),['Obsession']);
  assert.deepEqual(select({query:'nothing matches'}),[]);
  assert.equal(JSON.stringify(titles),before);
});
test('sorts use saved timestamps across films and TV; missing ratings, dates and lengths stay last',()=>{
  assert.deepEqual(select({}).map(item=>item.title),['The Odyssey','The Diplomat','Spider-Man','Alien','Obsession']);
  assert.deepEqual(select({sort:'runtimeAsc'}).map(item=>item.title),['The Diplomat','Obsession','Alien','Spider-Man','The Odyssey']);
  assert.deepEqual(select({sort:'ratingDesc'}).slice(0,3).map(item=>item.title),['Alien','The Diplomat','Spider-Man']);
  assert.deepEqual(select({sort:'yearAsc'}).map(item=>item.title),['Alien','Spider-Man','The Diplomat','The Odyssey','Obsession']);
  assert.equal(select({sort:'yearDesc'}).at(-1)?.title,'Obsession');
  assert.deepEqual(select({sort:'titleAsc'}).map(item=>item.title),['Alien','Obsession','Spider-Man','The Diplomat','The Odyssey']);
  assert.equal(select({minimumRating:'5'}).length,3);assert.equal(select({maximumRuntime:'120'}).length,3);
});
test('options come from the whole collection and Rom com needs both genres',()=>{
  const romcom=film({id:20,title:'A fictional rom com',genres:['Comedy','Romance'],releaseDate:'2026-02-30'});
  const items=[...titles,romcom];
  const options=watchlistOptions(items);assert(options.genres.includes('Rom com'));assert(!options.years.includes('2026'));
  assert.deepEqual(selectWatchlist(items,{...defaultWatchlistFilters,genre:'Rom com'}).map(item=>item.id),[20]);
});
test('detail enrichment follows current membership and never confuses equal film and TV IDs',()=>{
  const library=watchlist({movieWatchlist:[{createdAt:'2026-11-28',watched:false,movie:{id:348,title:'Alien'}}],showWatchlist:[{show:{id:348,title:'Different TV title'}}]});
  const merged=mergeWatchlistDetails(library,titles);
  assert.equal(merged.length,2);assert.equal(merged[0].runtime,117);assert.equal(merged[0].raw.watched,false);
  assert.equal(merged[1].title,'Different TV title');assert.equal(merged[1].runtime,null);
  assert.deepEqual(mergeWatchlistDetails([],titles),[]);
});
test('filter metadata transport is authenticated, account-bound and rejects an unsupported response',async()=>{
  let uid='fixture-uid', raw:unknown=payload;
  const api=new FlixieApi('http://127.0.0.1:0',()=>({uid,token:async()=>'fixture-token'}),async(url,init)=>{
    assert.equal(String(url),'http://127.0.0.1:0/users/fixture-owner/watchlists?view=saved&includeDetails=true&includeRatings=true');
    assert.equal(new Headers(init?.headers).get('Authorization'),'Bearer fixture-token');
    return new Response(JSON.stringify(raw),{status:200});
  });
  assert.equal((await api.watchlistDetails(uid,'fixture-owner')).length,5);
  raw={movieWatchlist:[]};await assert.rejects(()=>api.watchlistDetails(uid,'fixture-owner'),/not available yet/);
  uid='different-account';await assert.rejects(()=>api.watchlistDetails('fixture-uid','fixture-owner'),SessionChanged);
});

const output=resolve(`.impeccable/review/watchlist-tests-${process.pid}.mjs`);
await mkdir(resolve('.impeccable/review'),{recursive:true});
const compiled=await build({stdin:{contents:`export {readPair} from './src/web/PhonePairs';export {default as WatchlistPage} from './src/web/Watchlist';export {SessionContext} from './src/web/auth';export {ConnectedApp} from './src/web/WebApp';export {ApiError} from './src/web/api';export {signupJourney} from './src/web/signupJourney';export {websiteAnalytics} from './src/websiteAnalytics';`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,format:'esm',platform:'node',packages:'external',jsx:'automatic',loader:{'.css':'empty'},define:{'import.meta.env':'{}'}});
await writeFile(output,compiled.outputFiles[0].contents);const runtime=await import(pathToFileURL(output).href);after(()=>unlink(output));
async function setup(phone=false){
  const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'http://127.0.0.1/app/watchlist'});
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,Event:dom.window.Event,IS_REACT_ACT_ENVIRONMENT:true});
  const {createRoot}=await import('react-dom/client');const root=createRoot(document.getElementById('root')!);
  let items=[...titles],revision=0;const opened:Action[]=[],removed:string[]=[];
  const user=account({id:'fixture-owner',externalId:'fixture-uid',username:'Preview',completedSetup:true},'fixture-uid');
  if(phone){
    dom.window.matchMedia=()=>({matches:true,addEventListener(){},removeEventListener(){}} as unknown as MediaQueryList);
    dom.window.HTMLDialogElement.prototype.showModal=function(){this.open=true};
    dom.window.HTMLDialogElement.prototype.close=function(){this.open=false};
  }
  const api={watchlistDetails:async()=>titles,watchSoon:async()=>titles.filter(t=>t.id===348)};
  const session={user,identity:null,api,loading:false,error:'',local:true};
  const render=async()=>act(async()=>root.render(createElement(runtime.SessionContext.Provider,{value:session},createElement(runtime.WatchlistPage,{library:{data:items,loading:false,error:'',retry(){}},revision,actions:{open:(action:Action)=>opened.push(action),save:async(item:Film,enabled:boolean)=>{assert.equal(enabled,false);removed.push(`${item.kind}:${item.id}`);items=items.filter(value=>value.kind!==item.kind||value.id!==item.id);revision++;await render();},busyIds:new Set(),saved:()=>true,refresh(){},toast(){}}}))));
  await render();
  return {dom,doc:dom.window.document,opened,removed,api,session,render,bump:()=>{revision++;},
    click:async(selector:string)=>act(async()=>{(document.querySelector(selector) as HTMLElement).click();}),
    set:async(label:string,value:string)=>act(async()=>{const control=[...document.querySelectorAll('label')].find(node=>node.firstChild?.textContent===label)!.querySelector('input,select') as HTMLInputElement|HTMLSelectElement;const prototype=control instanceof dom.window.HTMLSelectElement?dom.window.HTMLSelectElement.prototype:dom.window.HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(prototype,'value')!.set!.call(control,value);control.dispatchEvent(new dom.window.Event(control.tagName==='SELECT'?'change':'input',{bubbles:true}));}),
    close:async()=>{await act(async()=>root.unmount());dom.window.close();}};
}
test('mobile pair data respects mutual sharing and rejects a response for another friend',()=>{
  const title={id:348,type:'movie',title:'Alien'};
  const pair={friendId:'alex',sharing:true,matches:false,items:[{category:'both',title},{category:'agreed',title:{...title,id:557,title:'Spider-Man'}}],pending:[],together:[]};
  assert.deepEqual(runtime.readPair(pair,'alex').titles.map((row:{film:Film})=>row.film.id),[557]);
  assert.equal(runtime.readPair({...pair,matches:true},'alex').titles.length,2);
  assert.throws(()=>runtime.readPair(pair,'another'));
});
test('mobile library keeps films and shows separate, applies filters and picks a released match',async()=>{
  const t=await setup(true);
  try{
    assert.match(t.doc.querySelector('.fxp-rail')!.textContent||'',/Where to watch/);
    await t.click('.fxp-types button:nth-child(3)');
    assert.equal(t.doc.querySelectorAll('#watchlist-results article').length,1);
    assert.match(t.doc.querySelector('#watchlist-results')!.textContent!,/The Diplomat/);
    await t.click('.fxp-types button:first-child');
    await t.click('button[aria-label="Sort and filter"]');
    await t.set('Genre','Horror');
    await t.click('.fxp-filter button.fx-primary');
    assert.equal(t.doc.querySelectorAll('#watchlist-results article').length,1);
    await t.click('.fxp-types button.fx-primary');
    assert.equal(t.doc.querySelector('.fxp-choice h2')?.textContent,'Alien');
    assert.equal(t.doc.querySelector('.fxp-choice button'),null);
    assert.deepEqual(t.removed,[]);
  }finally{await t.close()}
});
test('hidden Watched history defers multiple updates until the viewer returns', async () => {
  const t = await setup();
  let reads = 0;
  Object.assign(globalThis, {history:t.dom.window.history, PopStateEvent:t.dom.window.PopStateEvent});
  t.dom.window.scrollTo = () => {};
  Object.assign(t.api, {watchedLibrary: async () => { reads++; return {items: [], total: 0, nextCursor: null, paged: true}; }});
  try {
    await t.click('.fx-library-switch button:last-child');
    assert.equal(reads, 1);
    await t.click('.fx-library-switch button:first-child');
    t.bump(); await t.render();
    t.bump(); await t.render();
    assert.equal(reads, 1);
    await t.click('.fx-library-switch button:last-child');
    assert.equal(reads, 2);
  } finally { await t.close(); }
});

test('watchlist controls search, combine filters, announce counts, clear empty results and retain picker/removal actions',async()=>{
  const t=await setup();
  try{
    assert.equal(t.doc.querySelectorAll('.fx-film').length,5);
    await t.set('Search your watchlist','alien');assert.equal(t.doc.querySelectorAll('.fx-film').length,1);
    await t.click('.fx-watchlist-filter-toggle');assert.equal(t.doc.querySelector('.fx-watchlist-filter-toggle')!.getAttribute('aria-expanded'),'true');
    await t.set('Genre','Horror');await t.set('Maximum length','120');
    assert.match(t.doc.querySelector('.fx-watchlist-results-summary')!.textContent!,/1 of 5 titles/);
    await t.set('Type','show');assert.match(t.doc.querySelector('#watchlist-results')!.textContent!,/No matching titles/);
    await t.click('.fx-watchlist-results-summary button');assert.equal(t.doc.querySelectorAll('.fx-film').length,5);
    await t.set('Search your watchlist','Alien');
    await t.click('.fx-film button');assert.deepEqual(t.removed,['movie:348']);
    assert.equal(t.doc.querySelectorAll('.fx-film').length,0,'old detail response cannot restore a removed title');
    await t.click('.fx-library-heading > button');assert.equal(t.opened.at(-1)?.type,'picker');
  }finally{await t.close();}
});
test('a failed metadata load leaves search usable and retry restores advanced filters',async()=>{
  const t=await setup();
  try{
    t.api.watchlistDetails=async()=>{throw Error('Fictional filter failure');};t.bump();await t.render();
    assert.match(t.doc.querySelector('[role="alert"]')!.textContent!,/Fictional filter failure/);
    await t.set('Search your watchlist','Spider-Man');assert.equal(t.doc.querySelectorAll('.fx-film').length,1);
    assert.equal((t.doc.querySelector('fieldset') as HTMLFieldSetElement).disabled,true);
    t.api.watchlistDetails=async()=>titles;await t.click('.fx-watchlist-details-error button');
    assert.equal((t.doc.querySelector('fieldset') as HTMLFieldSetElement).disabled,false);
    assert.equal(t.doc.querySelector('[role="alert"]'),null);
  }finally{await t.close();}
});
test('switching accounts resets private search and filter choices',async()=>{
  const t=await setup();
  try{await t.set('Search your watchlist','Alien');await t.click('.fx-watchlist-filter-toggle');await t.set('Genre','Horror');
    t.session.user={...t.session.user,id:'another-owner',externalId:'another-uid'};await t.render();
    assert.equal((t.doc.querySelector('input[type="search"]') as HTMLInputElement).value,'');
    assert.equal((t.doc.querySelector('select') as HTMLSelectElement).value,'all');
    assert.equal(t.doc.querySelector('.fx-watchlist-filter-toggle')!.getAttribute('aria-expanded'),'false');
  }finally{await t.close();}
});

async function setupConnectedWatchlist(path = '/app/watchlist', failDetails = false, savedTitles?: Film[],
  readDetails?: FlixieApi['watchlistDetails']) {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', {url: 'https://www.flixie.co.uk' + path, pretendToBeVisual: true});
  dom.window.scrollTo = () => {};
  Object.assign(globalThis, {
    history: dom.window.history, PopStateEvent: dom.window.PopStateEvent,
    window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement,
    HTMLInputElement: dom.window.HTMLInputElement, Element: dom.window.Element,
    Event: dom.window.Event, IS_REACT_ACT_ENVIRONMENT: true,
  });
  dom.window.matchMedia = () => ({matches: false, addEventListener() {}, removeEventListener() {}}) as unknown as MediaQueryList;
  const user = account({id: 'fixture-owner', externalId: 'fixture-uid', username: 'Preview', completedSetup: true}, 'fixture-uid');
  let items = savedTitles ?? [...titles, film({id: 348, title: 'The Alien show', genres: ['Drama'], firstAirDate: '2020-01-01'}, 'show')];
  const reads = {library: 0, details: 0, terms: 0};
  const pending: {film: Film; succeed: () => void; fail: () => void}[] = [];
  const api = {
    terms: async () => { reads.terms++; return {accepted: true}; },
    inbox: async () => ({items: [], unreadCount: 0, nextCursor: null}),
    watchlist: async () => { reads.library++; return [...items]; },
    watchlistDetails: async (uid:string, owner:string, signal?:AbortSignal) => {
      reads.details++;
      if (readDetails) return readDetails(uid,owner,signal);
      if (failDetails) { failDetails = false; throw Error('Details unavailable'); }
      return [...items];
    },
    diaryEpisodes:async()=>[],request:async()=>[],cinemaDiscovery:async()=>[],
    trendingMovies: async () => [], watchSoon: async () => [titles[2]],
    diary: async () => [], continued: async () => [], plans: async () => [], friends: async () => [],
    save: async (_owner: string, item: Film, enabled: boolean) => {
      assert.equal(enabled, false);
      return new Promise<void>((resolve, reject) => pending.push({
        film: item,
        succeed() { items = items.filter(value => value.id !== item.id || value.kind !== item.kind); resolve(); },
        fail() { reject(new Error('This title could not be removed. Try again.')); },
      }));
    },
  };
  const session = {user, identity: null, api, loading: false, error: '', local: true};
  const {createRoot} = await import('react-dom/client');
  const root = createRoot(document.getElementById('root')!);
  const render = () => act(async () => root.render(createElement(runtime.SessionContext.Provider, {value: session}, createElement(runtime.ConnectedApp))));
  await render();
  return {
    dom, doc: dom.window.document, reads, pending, session, render,
    setItems(next: Film[]) { items = next; },
    async navigate(path: string) {
      await act(async () => document.querySelector<HTMLAnchorElement>(`.fx-main-links a[href="${path}"]`)!.click());
    },
    async click(selector: string) { await act(async () => {
      const button = document.querySelector<HTMLButtonElement>(selector);
      assert.ok(button, `Missing control ${selector}`);
      assert.equal(button.disabled, false);
      button.click();
    }); },
    async set(label: string, value: string) { await act(async () => {
      const control = [...document.querySelectorAll('label')].find(node => node.firstChild?.textContent === label)!.querySelector('input,select') as HTMLInputElement | HTMLSelectElement;
      const prototype = control.tagName === 'SELECT' ? dom.window.HTMLSelectElement.prototype : dom.window.HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(control, value);
      control.dispatchEvent(new dom.window.Event(control.tagName === 'SELECT' ? 'change' : 'input', {bubbles: true}));
    }); },
    async close() { await act(async () => root.unmount()); dom.window.close(); },
  };
}

test('Diary requests one page, retries a failed continuation and loads just the requested month or day', async () => {
  const t = await setupConnectedWatchlist();
  const requests: URLSearchParams[] = [];
  const owner = t.session.user.id;
  const now = new Date();
  const month = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
  let fail = true;
  const viewings = Array.from({length: 25}, (_, index) => ({
    id: 'watch-' + index, userId: owner, movie: {id: 348, title: index === 24 ? 'Obsession' : 'Alien'},
    watchedAt: month + '-01T12:00:00Z', reviews: [],
  }));
  const api = new FlixieApi('https://example.invalid',
    () => ({uid: t.session.user.externalId, token: async () => 'fixture'}), async (url, init) => {
      const {pathname, searchParams: p} = new URL(String(url));
      assert.equal(pathname, '/users/' + owner + '/movie/watches');
      assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer fixture');
      assert.equal(p.get('page'), 'true');
      requests.push(p);
      const period = p.get('month');
      if (p.has('summary')) return Response.json({userId: owner, month: period, days: period !== month ? [] :
        Array.from({length: 3}, () => ({date: month + '-01', count: 25, title: 'Alien', posterPath: '/alien.jpg'}))});
      assert.equal(p.get('limit'), '24');
      if (p.has('cursor') && fail) { fail = false; return Response.json({message:'Unavailable'}, {status:400}); }
      const scope = p.has('undated') ? 'undated' : p.get('day') || period || 'list';
      if (scope === 'undated') return Response.json({userId: owner, scope, items: [{...viewings[0],watchedAt:null}], total:1, undated:1, nextCursor:null});
      const matches = p.get('q') ? viewings.slice(24) : period && period !== month ? [] : viewings;
      const items = p.has('cursor') ? matches.slice(24) : matches.slice(0,24);
      return Response.json({userId: owner, scope, items, total: matches.length, undated: scope === 'list' && !p.get('q') ? 1 : 0,
        nextCursor: !p.has('cursor') && matches.length > 24 ? 'next' : null});
    });
  Object.assign(t.session.api, {diary: api.diary.bind(api), diaryCalendar: api.diaryCalendar.bind(api)});
  try {
    await t.navigate('/app/diary');
    assert.deepEqual(requests.map(p=>p.toString()), ['page=true&limit=24']);
    assert.equal(t.doc.querySelectorAll('.fx-diary-entry').length, 24);
    await t.click('.fx-diary .fx-list-more button');
    assert.equal(t.doc.querySelectorAll('.fx-diary-entry').length, 24);
    await t.click('.fx-diary [role=alert] button');
    assert.equal(t.doc.querySelectorAll('.fx-diary-entry').length, 25);
    assert.deepEqual(requests.slice(1).map(p=>p.get('cursor')), ['next','next']);
    await t.click('.fx-diary-view button:last-child');
    assert.ok(requests.slice(3).every(p=>p.get('month')===month));
    assert.equal(requests.filter(p=>p.has('summary')).length,1);
    assert.equal(t.doc.querySelectorAll('.fx-calendar-day[aria-label$="25 watches"] .fx-poster').length,3);
    await t.click('.fx-calendar-day[aria-label$="25 watches"]');
    assert.equal(requests.at(-1)!.get('day'),month+'-01');
    await t.click('.fx-calendar-selection .fx-list-more button');
    assert.equal(t.doc.querySelectorAll('.fx-calendar-selection .fx-diary-entry').length,25);
    await t.click('button[aria-label="Previous month"]');
    assert.ok(requests.slice(-2).every(p=>p.has('month') && p.get('month')!==month && !p.has('cursor') && !p.has('day')));
    assert.equal(t.doc.querySelectorAll('.fx-calendar-selection .fx-diary-entry').length,0);
    await t.click('.fx-diary-undated');
    assert.equal(requests.at(-1)!.get('undated'),'true');
    assert.match(t.doc.querySelector('.fx-calendar-selection')!.textContent!,/Undated watches/);
    await t.click('.fx-diary-view button:first-child');
    await act(async () => {
      const input=t.doc.querySelector('.fx-diary-search input')!;
      Object.getOwnPropertyDescriptor(t.dom.window.HTMLInputElement.prototype,'value')!.set!.call(input,'Obsession');
      input.dispatchEvent(new t.dom.window.Event('input',{bubbles:true}));
    });
    await act(async()=>{await new Promise(resolve=>setTimeout(resolve,320));});
    assert.equal(requests.at(-1)!.get('q'),'Obsession');
    assert.ok(!requests.at(-1)!.has('cursor'));
    assert.match(t.doc.querySelector('.fx-diary-list')!.textContent!,/Obsession/);
  } finally { await t.close(); }
});

test('changing accounts aborts a pending diary page and cannot restore the first member’s private entries', async () => {
  const t = await setupConnectedWatchlist();
  const entry = diaryEntry({id:'private',movie:titles[0].raw,notes:'Private memory'});
  let pending!: AbortSignal, finish!: () => void;
  const first = {items:[entry],total:2,undated:2,nextCursor:'next'};
  Object.assign(t.session.api, {
    diary: async (owner:string, _preview:boolean, signal:AbortSignal, filters:{uid:string}, cursor?:string) => {
      if (owner === 'second') {
        assert.equal(filters.uid, 'second-uid');
        assert.equal(cursor, undefined);
        return {items:[],total:0,undated:0,nextCursor:null};
      }
      if (!cursor) return first;
      pending = signal;
      return new Promise(resolve => {finish = () => resolve({...first,items:[{...entry,id:'late'}],nextCursor:null});});
    },
  });
  try {
    await t.navigate('/app/diary');
    await t.click('.fx-diary .fx-list-more button');
    assert.ok(!pending.aborted);
    t.session.user = {...t.session.user,id:'second',externalId:'second-uid'};
    await t.render();
    assert.ok(pending.aborted);
    await act(async()=>finish());
    assert.equal(t.doc.querySelector('.fx-diary-entry'),null);
    assert.match(t.doc.body.textContent!,/Your first film night/);
  } finally { await t.close(); }
});

test('Diary discards late or foreign pages, including calendar artwork, and accepts complete older owner responses', async () => {
  let uid='fixture-uid';
  const filters={uid,scope:'list',query:''};
  const signal=new AbortController().signal;
  let raw:unknown;
  const api=new FlixieApi('https://example.invalid',()=>({uid,token:async()=>'fixture'}),async()=>Response.json(raw));
  const row={id:'entry',userId:'alex',movie:{id:348,title:'Alien'},watchedAt:'2026-12-01'};
  const page={userId:'alex',items:[row],total:1,undated:0,scope:'list',nextCursor:null};
  const read=()=>api.diary('alex',false,signal,filters);
  raw=[row]; assert.deepEqual(await read(),[diaryEntry(row)]);
  await assert.rejects(api.diary('alex',false,signal,filters,'old'));
  for(const bad of [[{...row,userId:'other'}],{...page,userId:'other'},{...page,items:[{...row,userId:'other'}]},
    {...page,scope:'2026-12'},{...page,nextCursor:''},{...page,items:Array(25).fill(row)}]) {
    raw=bad; await assert.rejects(read());
  }
  raw={userId:'other',month:'2026-12',days:[]};
  await assert.rejects(api.diaryCalendar(uid,'alex','2026-12','',signal));
  raw={userId:'alex',month:'2026-12',days:[{date:'2026-11-01',title:'Alien',count:1}]};
  await assert.rejects(api.diaryCalendar(uid,'alex','2026-12','',signal));
  const late=new FlixieApi('https://example.invalid',()=>({uid,token:async()=>'fixture'}),async()=>{uid='other';return Response.json(page);});
  await assert.rejects(late.diary('alex',false,signal,filters),SessionChanged);
  await assert.rejects(read(),SessionChanged);
});

test('Home and Watchlist share one detailed read across navigation, preserving watch-soon order and counts', async () => {
  const t = await setupConnectedWatchlist('/app');
  try {
    assert.equal(t.doc.querySelector('.fx-home-watchlist-preview .fx-film-title')?.textContent, 'Spider-Man');
    assert.equal(t.doc.querySelectorAll('.fx-home-watchlist-preview .fx-film').length, 6);
    assert.deepEqual(t.reads, {library: 0, details: 1, terms: 1});
    await act(async () => t.doc.querySelector<HTMLAnchorElement>('.fx-main-links a[href="/app/watchlist"]')!.click());
    assert.equal(t.doc.querySelectorAll('#watchlist-results .fx-film').length, 6);
    await t.click('.fx-watchlist-filter-toggle');
    await t.set('Genre', 'Horror');
    assert.equal(t.doc.querySelector('#watchlist-results .fx-film-title')?.textContent, 'Alien');
    await act(async () => t.doc.querySelector<HTMLAnchorElement>('.fx-main-links a[href="/app"]')!.click());
    assert.equal(t.doc.querySelector('.fx-home-watchlist-preview .fx-film-title')?.textContent, 'Spider-Man');
    assert.deepEqual(t.reads, {library: 0, details: 1, terms: 1});
  } finally { await t.close(); }
});

async function setupWatchlistReturn(savedTitles?: Film[]) {
  const t = await setupConnectedWatchlist('/app/watchlist', false, savedTitles);
  const w = t.dom.window;
  w.HTMLElement.prototype.scrollTo = () => {};
  w.scrollTo = (options?: ScrollToOptions | number, y?: number) => {
    Object.assign(w, {scrollY: typeof options === 'number' ? y ?? 0 : options?.top ?? 0});
  };
  Object.assign(t.session.api, {
    title: async (id: number, kind: Film['kind']) => film({id, title: kind === 'movie' ? 'Alien' : 'The Alien show'}, kind),
    credits: async () => ({cast: [], directors: []}), movieRating: async () => null, showRating: async () => ({rating: null}),
    savedProviders: async () => [], favouriteRanking: async () => [], titleReviews: async () => [], images: async () => [], trailers: async () => [],
    titleFriends: async () => ({friends: [], average: null, watchedCount: 0, recommendedCount: 0, ratedCount: 0}),
    options: async () => ({stream: [], rent: [], buy: []}), cinemaStatus: async () => null, seasons: async () => [],
  });
  const link = (selector: string) => {
    const node = t.doc.querySelector<HTMLAnchorElement>(selector);
    assert.ok(node, 'Missing link ' + selector);
    return node;
  };
  async function back(selector?: string) {
    await act(async () => {
      const popped = new Promise<void>(resolve => w.addEventListener('popstate', () => resolve(), {once: true}));
      if (selector) link(selector).click();
      else w.history.back();
      await popped;
    });
    await new Promise<void>(resolve => w.requestAnimationFrame(() => resolve()));
  }
  return {...t, w, link, back};
}

test('a large Watchlist restores later rows on Back and searches all titles before limiting results', async () => {
  const saved = Array.from({length: 60}, (_, i) => film({id: 1000 + i, title: i === 59 ? 'Obsession' : 'Film ' + i}));
  const t = await setupWatchlistReturn(saved);
  try {
    const count = () => t.doc.querySelectorAll('#watchlist-results .fx-film').length;
    assert.equal(count(), 24);
    await t.click('#watchlist-results .fx-list-more button');
    assert.equal(count(), 48);
    assert.equal(t.doc.activeElement?.getAttribute('href'), '/movies/1024');
    const selector = '#watchlist-results .fx-film-title[href="/movies/1047"]';
    t.link(selector).focus();
    await act(async () => t.link(selector).click());
    await t.back();
    assert.equal(count(), 48);
    assert.equal(t.doc.activeElement, t.link(selector));
    await t.set('Search your watchlist', 'Obsession');
    assert.equal(count(), 1);
    assert.equal(t.doc.querySelector('#watchlist-results .fx-film-title')?.textContent, 'Obsession');
    await t.set('Search your watchlist', '');
    assert.equal(count(), 24);
    await t.click('#watchlist-results .fx-list-more button');
    await t.click('#watchlist-results .fx-list-more button');
    assert.equal(count(), 60);
    assert.equal(t.doc.querySelector('#watchlist-results .fx-list-more'), null);
    assert.equal(t.reads.details, 1);
  } finally { await t.close(); }
});

test('Back restores the clicked movie after reflow, with search, sort, filters and keyboard focus intact', async () => {
  const t = await setupWatchlistReturn();
  try {
    const selector = '#watchlist-results .fx-film-title[href="/movies/348"]';
    await t.set('Search your watchlist', 'Alien');
    await t.set('Sort by', 'titleDesc');
    await t.click('.fx-watchlist-filter-toggle');
    await t.set('Genre', 'Horror');
    t.w.history.replaceState({unrelated: 'keep'}, '');
    let contentTop = 3520;
    t.w.HTMLAnchorElement.prototype.getBoundingClientRect = function () {
      return new t.w.DOMRect(20, contentTop - t.w.scrollY, 140, 40);
    };
    t.w.scrollTo({top: 3200});
    await act(async () => { t.link(selector).focus(); t.link(selector).click(); });
    assert.equal(t.w.location.pathname, '/movies/348');
    assert.equal(t.w.scrollY, 0);
    assert.equal(t.link('.fx-title-home').getAttribute('aria-label'), 'Back to Watchlist');
    contentTop += 130;
    await t.back();
    assert.equal(t.w.location.pathname, '/app/watchlist');
    assert.equal(t.w.scrollY, 3330);
    assert.equal(t.doc.activeElement, t.link(selector));
    assert.equal(t.doc.querySelector<HTMLInputElement>('.fx-watchlist-search input')!.value, 'Alien');
    assert.equal(t.doc.querySelector('.fx-watchlist-filter-toggle')!.getAttribute('aria-expanded'), 'true');
    assert.deepEqual([...t.doc.querySelectorAll<HTMLSelectElement>('.fx-watchlist-page select')].slice(0, 3).map(el => el.value), ['all', 'titleDesc', 'Horror']);
    assert.equal(t.doc.querySelectorAll('#watchlist-results .fx-film').length, 1);
    assert.equal(t.w.history.state.unrelated, 'keep');
    assert.doesNotMatch(JSON.stringify(t.w.history.state), /Alien|Horror/);
    assert.equal(t.reads.details, 1);
    t.w.scrollTo({top: 400});
    await t.set('Search your watchlist', '');
    assert.equal(t.w.scrollY, 400, 'later interactions must not jump back to the saved spot');
  } finally { await t.close(); }
});

test('the title arrow falls back to the old scroll offset when the movie was removed, even with a matching TV ID', async () => {
  const t = await setupWatchlistReturn();
  try {
    t.w.scrollTo({top: 1900});
    await act(async () => t.link('#watchlist-results .fx-poster-button[href="/movies/348"]').click());
    await t.click('.fx-title-watchlist');
    await act(async () => t.pending[0].succeed());
    await t.back('.fx-title-home');
    assert.equal(t.w.scrollY, 1900);
    assert.equal(t.doc.querySelector('#watchlist-results a[href="/movies/348"]'), null);
    assert.ok(t.doc.querySelector('#watchlist-results a[href="/shows/348"]'));
  } finally { await t.close(); }
});

test('returning from a show centres the poster after rotation, and a new Watchlist visit starts fresh', async () => {
  const t = await setupWatchlistReturn();
  try {
    await t.set('Type', 'show');
    t.w.scrollTo({top: 2300});
    t.w.HTMLAnchorElement.prototype.getBoundingClientRect = function () {
      return new t.w.DOMRect(0, (this.pathname === '/shows/348' ? 2600 : 500) - t.w.scrollY, 120, 180);
    };
    await act(async () => t.link('#watchlist-results .fx-poster-button[href="/shows/348"]').click());
    Object.assign(t.w, {innerWidth: 844, innerHeight: 390});
    await t.back('.fx-main-links a[href="/app/watchlist"]');
    assert.equal(t.w.scrollY, 2495);
    assert.equal(t.doc.querySelectorAll('#watchlist-results .fx-film').length, 2);
    await t.navigate('/app');
    await t.navigate('/app/watchlist');
    assert.equal(t.w.scrollY, 0);
    assert.equal(t.doc.querySelectorAll('#watchlist-results .fx-film').length, 6);
  } finally { await t.close(); }
});

test('a different account cannot restore the previous member’s Watchlist search or position', async () => {
  const t = await setupWatchlistReturn();
  try {
    await t.set('Search your watchlist', 'Alien');
    t.w.scrollTo({top: 780});
    await act(async () => t.link('#watchlist-results .fx-poster-button[href="/movies/348"]').click());
    t.session.user = {...t.session.user, id: 'second-owner', externalId: 'second-uid'};
    await t.render();
    assert.equal(t.link('.fx-title-home').getAttribute('aria-label'), 'Home');
    await t.back();
    assert.equal(t.doc.querySelector<HTMLInputElement>('.fx-watchlist-search input')!.value, '');
    assert.equal(t.w.scrollY, 0);
  } finally { await t.close(); }
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return {promise, resolve};
}

test('returning Home keeps the selected film and every loaded section while personal feeds refresh independently', async () => {
  const t = await setupConnectedWatchlist();
  const refresh = deferred<void>();
  const soon = deferred<Film[]>();
  const reads = {chart: 0, titles: 0, diary: 0, plans: 0, friends: 0, shows: 0, progress: 0};
  const entry = (movie: Film) => diaryEntry({id: 'night', movie: movie.raw, watchedAt: '2026-11-21'});
  Object.assign(t.session.api, {
    trendingMovies: async () => { reads.chart++; return titles.slice(0, 2); },
    title: async (id: number) => { reads.titles++; return titles.find(item => item.id === id); },
    diary: async () => {
      if (++reads.diary === 1) return [entry(titles[0])];
      await refresh.promise;
      return [entry(titles[3])];
    },
    continued: async () => {
      if (++reads.shows > 1) await refresh.promise;
      return [{showId: 203857, title: 'The Diplomat', watched: 1, total: 8,
        next: {id: 2, seasonNumber: 1, episodeNumber: 2, airDate: '2024-01-01'}}];
    },
    showProgress: async () => {
      if (++reads.progress > 1) await refresh.promise;
      return {seasons: [{episodes: [{id: 2, seasonNumber: 1, episodeNumber: 2, airDate: '2024-01-01'}]}]};
    },
    plans: async () => { if (++reads.plans > 1) await refresh.promise; return []; },
    friends: async () => { if (++reads.friends > 1) await refresh.promise; return []; },
  });
  const firstSaved = () => t.doc.querySelector('.fx-home-watchlist-preview .fx-film-title')?.textContent;
  const diary = () => t.doc.querySelector('.fx-diary-entry')?.textContent;
  try {
    await t.navigate('/app');
    await t.click('button[aria-label="Feature The Odyssey"]');
    assert.equal(t.doc.querySelector('.fx-night-feature h2')?.textContent, 'The Odyssey');
    await t.navigate('/app/watchlist');
    t.session.api.watchSoon = () => soon.promise;
    await t.navigate('/app');
    assert.equal(t.doc.querySelector('main .fx-loading'), null);
    assert.equal(t.doc.querySelector('.fx-night-feature h2')?.textContent, 'The Odyssey');
    assert.equal(firstSaved(), 'Spider-Man');
    assert.match(diary()!, /Alien/);
    assert.match(t.doc.querySelector('.fx-show-row')!.textContent!, /Next: S1 · E2/);
    assert.equal(t.doc.querySelector('.fx-show-position')?.textContent, 'You’re on season 1, episode 2');
    assert.deepEqual(reads, {chart: 1, titles: 2, diary: 2, plans: 2, friends: 2, shows: 2, progress: 0});
    await act(async () => soon.resolve([titles[0]]));
    assert.equal(firstSaved(), 'Alien');
    assert.match(diary()!, /Alien/);
    await act(async () => refresh.resolve());
    assert.match(diary()!, /Obsession/);
    assert.equal(t.doc.querySelector('main .fx-loading'), null);
  } finally { await t.close(); }
});

test('marking the next Home episode only refreshes Continue Watching and never fetches a show catalogue', async () => {
  const t = await setupConnectedWatchlist();
  let episode = 1;
  const calls: string[] = [];
  Object.assign(t.session.api, {
    trendingMovies: async () => [film({id:348,title:'Alien',backdropPath:'/art.jpg'})],
    continued: async () => {
      calls.push('continued');
      return [{showId:203857, title:'The Diplomat', watched:episode, total:8,
        next: {id:episode, seasonNumber:2, episodeNumber:episode, airDate:episode === 3 ? '2099-01-01' : '2024-01-01'}}];
    },
    markEpisode: async (owner: string, id: number, next: number) => {
      assert.deepEqual([owner,id,next], ['fixture-owner',203857,episode]);
      calls.push('mark');
      episode++;
    },
    friends: async (_id: string, limit: number) => { calls.push('friends:' + limit); return []; },
    plans: async () => { calls.push('plans'); return []; },
    diary: async () => { calls.push('diary'); return []; },
    watchSoon: async () => { calls.push('soon'); return []; },
    inbox: async () => { calls.push('inbox'); return {items:[], unreadCount:0, nextCursor:null}; },
    showProgress: async () => { calls.push('full show'); },
  });
  try {
    await t.navigate('/app');
    assert.ok(calls.includes('friends:3'));
    assert.ok(!calls.includes('full show'));
    assert.equal(t.doc.querySelector('.fx-show-position')?.textContent, 'You’re on season 2, episode 1');
    calls.length = 0;
    await t.click('.fx-show-row button');
    assert.match(t.doc.querySelector('.fx-show-row')!.textContent!, /Next: S2 · E2/);
    assert.equal(t.doc.querySelector('.fx-show-position')?.textContent, 'You’re on season 2, episode 2');
    assert.match(t.doc.querySelector('.fx-show-row')!.textContent!, /2 of 8 episodes watched/);
    assert.deepEqual(calls.splice(0), ['mark','continued']);
    await t.click('.fx-show-row button');
    assert.equal(t.doc.querySelector('.fx-show-row button'), null);
    assert.equal(t.doc.querySelector('.fx-show-position'), null);
    assert.match(t.doc.querySelector('.fx-show-row')!.textContent!, /3 of 8 episodes watched/);
    assert.deepEqual(calls, ['mark','continued']);
    assert.deepEqual(t.reads, {library:0, details:1, terms:1});
  } finally { await t.close(); }
});

test('Continue watching follows the confirmed episode gap, keeps it after failure and clears it on completion', async () => {
  const t = await setupConnectedWatchlist();
  const saved: number[] = [];
  let complete = false;
  Object.assign(t.session.api, {
    continued: async () => complete ? [] : [continued({
      showId: 15621, name: 'The Newsroom', watchedEpisodes: 9, totalEpisodes: 10,
      lastWatchedEpisode: {seasonNumber: 1, episodeNumber: 10, title: 'Spoiler finale'},
      quickProgress: {nextEpisode: {id: 107, seasonNumber: 1, episodeNumber: 7, airDate: '2024-01-01'}},
    })],
    markEpisode: async (_owner: string, _id: number, episode: number) => {
      saved.push(episode);
      if (saved.length === 1) throw Error('Please try again.');
      complete = true;
    },
  });
  try {
    await t.navigate('/app');
    const position = () => t.doc.querySelector('.fx-show-position')?.textContent;
    assert.equal(position(), 'You’re on season 1, episode 7');
    assert.doesNotMatch(t.doc.querySelector('.fx-show-row')!.textContent!, /Spoiler finale/);
    const progress = t.doc.querySelector<HTMLProgressElement>('.fx-show-row progress')!;
    assert.deepEqual([progress.value, progress.max], [9,10]);
    await t.click('.fx-show-row button');
    assert.equal(position(), 'You’re on season 1, episode 7');
    await t.click('.fx-show-row button');
    assert.deepEqual(saved, [107,107]);
    assert.equal(t.doc.querySelector('.fx-show-row'), null);
  } finally { await t.close(); }
});

test('Home retains a plan through a failed refresh, ignores late replies and accepts a newer empty result', async () => {
  const t = await setupConnectedWatchlist();
  const ticket = plan({id: 'night', status: 'active', confirmed: true, selectedMovieId: 348,
    films: [titles[0].raw], schedule: {at: '2099-12-23T00:00:00Z', dateOnly: true},
    people: [{user: t.session.user, response: 'joined'}]});
  const late = deferred<typeof ticket[]>();
  let visits = 0;
  Object.assign(t.session.api, {
    plans: async () => {
      visits++;
      if (visits === 1) return [ticket];
      if (visits === 2) return late.promise;
      if (visits === 4) return [];
      throw Error('Temporary outage');
    },
    title: async (id: number) => titles.find(item => item.id === id),
    trendingMovies: async () => [titles[1]],
  });
  const home = async () => { await t.navigate('/app/watchlist'); await t.navigate('/app'); };
  const heading = () => t.doc.querySelector('.fx-night-feature h2')?.textContent;
  const planButton = () => t.doc.querySelector('.fxd-intro .fxp-greeting button');
  try {
    await t.navigate('/app');
    assert.match(planButton()!.textContent!, /Alien/);
    assert.equal(heading(), 'The Odyssey');
    await home();
    assert.match(planButton()!.textContent!, /Alien/);
    assert.equal(heading(), 'The Odyssey');
    await home();
    assert.match(planButton()!.textContent!, /Alien/);
    assert.equal(heading(), 'The Odyssey');
    await home();
    assert.equal(planButton(), null);
    assert.equal(heading(), 'The Odyssey');
    await act(async () => late.resolve([ticket]));
    await home();
    assert.equal(planButton(), null);
    assert.equal(heading(), 'The Odyssey');
    assert.equal(visits, 5);
  } finally { await t.close(); }
});

test('Home skips quick chart reads, refreshes in place after 15 minutes and isolates country and account changes', async context => {
  const t = await setupConnectedWatchlist();
  let now = Date.now();
  context.mock.method(Date, 'now', () => now);
  const updatedChart = deferred<Film[]>();
  let charts = 0;
  Object.assign(t.session.api, {
    trendingMovies: async () => {
      charts++;
      if (charts === 1) return [titles[0]];
      if (charts === 2) return updatedChart.promise;
      return new Promise(() => {});
    },
    title: async (id: number) => titles.find(item => item.id === id),
    diary: async () => [diaryEntry({id: 'private', movie: titles[3].raw})],
  });
  const heading = () => t.doc.querySelector('.fx-night-feature h2')?.textContent;
  try {
    await t.navigate('/app');
    await t.navigate('/app/watchlist');
    now += 15 * 60 * 1000 - 1;
    await t.navigate('/app');
    assert.equal(charts, 1);
    assert.equal(heading(), 'Alien');
    await t.navigate('/app/watchlist');
    now += 1;
    await t.navigate('/app');
    assert.equal(charts, 2);
    assert.equal(heading(), 'Alien');
    assert.equal(t.doc.querySelector('main .fx-loading'), null);
    await act(async () => updatedChart.resolve([titles[1]]));
    assert.equal(heading(), 'The Odyssey');
    t.session.user = {...t.session.user, country: 'IE'};
    await t.render();
    assert.equal(charts, 3);
    assert.equal(heading(), undefined);
    assert.match(t.doc.querySelector('.fx-diary-entry')!.textContent!, /Obsession/);
    await t.navigate('/app/watchlist');
    t.session.user = {...t.session.user, id: 'new-owner', externalId: 'new-uid'};
    t.session.api.diary = () => new Promise(() => {});
    await t.render();
    await t.navigate('/app');
    assert.equal(charts, 4);
    assert.equal(t.doc.querySelector('.fx-diary-entry'), null);
    assert.ok(t.doc.querySelector('.fx-loading-diary'));
  } finally { await t.close(); }
});

test('phone Home keeps the weekly carousel under the greeting when there is a Watch Plan', async () => {
  const t = await setupConnectedWatchlist();
  t.dom.window.matchMedia = query => ({
    matches: query.includes('max-width'), addEventListener() {}, removeEventListener() {},
  }) as unknown as MediaQueryList;
  const ticket = plan({id: 'night', status: 'active', confirmed: true, selectedMovieId: 348,
    films: [titles[0].raw], schedule: {at: '2099-12-23T00:00:00Z', dateOnly: true},
    people: [{user: t.session.user, response: 'joined'}]});
  const arrival = film({id: 329865, title: 'Arrival', genres: ['Science Fiction']});
  const chart = [{...titles[0], posterPath:'/alien.jpg', overview:'A crew answers a distress signal.'}, titles[1], arrival];
  const activity: number[] = [];
  Object.assign(t.session.api, {
    plans: async () => [ticket],
    request: async (path:string) => path.includes('/recommendations?') ? [arrival.raw] : [],
    trendingMovies: async () => chart,
    titleFriends: async (id: number) => {
      activity.push(id);
      return {friends: id === 348 ? [{person:{id:'maya',username:'Maya',avatar:{},profileBadges:['FOUNDER']},
        onWatchlist:true, favourite:true, rating:9}] : []};
    },
    title: async (id: number) => chart.find(item => item.id === id),
    cinemaDiscovery: async () => [],
  });
  try {
    await t.navigate('/app');
    const greeting = t.doc.querySelector('.fxp-greeting')!;
    assert.match(greeting.querySelector('button')!.textContent!, /Alien/);
    const spotlight = greeting.parentElement!.nextElementSibling!;
    assert.equal(spotlight.getAttribute('aria-label'), 'Trending this week');
    assert.equal(spotlight.querySelector('h2')?.textContent, 'Alien');
    assert.equal(spotlight.querySelector('.fxp-spotlight-info img')?.getAttribute('alt'), 'Alien poster');
    assert.deepEqual([...spotlight.querySelectorAll('.fxp-spotlight-meta > span')].map(el=>el.textContent),
      ['8.2', '1979', '1h 57m', 'Horror']);
    assert.equal(spotlight.querySelector('.fxp-spotlight-link')?.getAttribute('href'), '/movies/348');
    assert.equal(spotlight.querySelector('.fxp-spotlight-link > p')?.textContent, chart[0].overview);
    assert.deepEqual(activity, [348]);
    assert.match(spotlight.querySelector('.fxp-chart-friends')!.textContent!, /1 on watchlist.*1 favourited/);
    assert.equal(spotlight.querySelector('.fxp-spotlight-actions .fx-primary')?.textContent, 'Saved');
    await t.click('button[aria-label="Next trending film"]');
    assert.equal(spotlight.querySelector('h2')?.textContent, 'The Odyssey');
    assert.match(spotlight.querySelector('.fxp-chart-top')!.textContent!, /No. 2 this week/);
    assert.equal(spotlight.querySelector('.fxp-spotlight-link > p'), null);
    assert.equal(spotlight.querySelector('.fxp-score'), null);
    assert.match(spotlight.querySelector('.fxp-chart-friends')!.textContent!, /No friends/);
    await t.click('button[aria-label="Previous trending film"]');
    assert.deepEqual(activity, [348, 912649], 'returning to a film reuses its activity');
    assert.equal(spotlight.querySelector('h2')?.textContent, 'Alien');
    assert.equal(t.doc.querySelector('.fxp-feature h2')?.textContent, 'For you');
    assert.match(t.doc.querySelector('.fxp-feature')!.textContent!, /Arrival/);
  } finally { await t.close(); }
});

test('a refreshed chart keeps the selected film if it is still trending', async context => {
  const t = await setupConnectedWatchlist();
  let now = Date.now();
  context.mock.method(Date, 'now', () => now);
  let chart = titles.slice(0, 2);
  Object.assign(t.session.api, {
    trendingMovies: async () => chart,
    title: async (id: number) => titles.find(item => item.id === id),
  });
  try {
    await t.navigate('/app');
    await t.click('button[aria-label="Feature The Odyssey"]');
    await t.navigate('/app/watchlist');
    chart = [titles[3], titles[2], titles[1]];
    now += 16 * 60 * 1000;
    await t.navigate('/app');
    assert.ok(t.doc.querySelector('button[aria-label="Feature Obsession"]'));
    assert.equal(t.doc.querySelector('.fx-night-feature h2')?.textContent, 'The Odyssey');
    assert.equal(t.doc.querySelector('button[aria-label="Feature The Odyssey"]')?.getAttribute('aria-pressed'), 'true');
  } finally { await t.close(); }
});

test('Home retries an empty chart and drops a private section if access is refused', async () => {
  const t = await setupConnectedWatchlist();
  let charts = 0;
  Object.assign(t.session.api, {
    trendingMovies: async () => ++charts === 1 ? [] : [titles[0]],
    title: async (id: number) => titles.find(item => item.id === id),
    diary: async () => [diaryEntry({id: 'private', movie: titles[3].raw})],
  });
  try {
    await t.navigate('/app');
    assert.match(t.doc.querySelector('.fx-diary-entry')!.textContent!, /Obsession/);
    assert.equal(t.doc.querySelector('.fx-spotlight-source')?.textContent, 'From your watchlist');
    await t.navigate('/app/watchlist');
    t.session.api.diary = async () => { throw new runtime.ApiError('Unavailable', 403); };
    await t.navigate('/app');
    assert.equal(t.doc.querySelector('.fx-spotlight-source')?.textContent, 'Trending this week');
    assert.equal(t.doc.querySelector('.fx-diary-entry'), null);
    assert.ok(t.doc.querySelector('.fx-home-evening [role="alert"]'));
    await t.navigate('/app/watchlist');
    t.session.api.diary = () => new Promise(() => {});
    await t.navigate('/app');
    assert.ok(t.doc.querySelector('.fx-loading-diary'));
    assert.equal(t.doc.querySelector('.fx-diary-entry'), null);
  } finally { await t.close(); }
});

test('a membership-only visit upgrades the library once when Home needs release dates', async () => {
  const t = await setupConnectedWatchlist('/app/diary');
  try {
    assert.deepEqual(t.reads, {library: 1, details: 0, terms: 1});
    await act(async () => t.doc.querySelector<HTMLAnchorElement>('.fx-main-links a[href="/app"]')!.click());
    assert.equal(t.doc.querySelectorAll('.fx-home-watchlist-preview .fx-film').length, 6);
    await act(async () => t.doc.querySelector<HTMLAnchorElement>('.fx-main-links a[href="/app/watchlist"]')!.click());
    assert.equal(t.doc.querySelectorAll('#watchlist-results .fx-film').length, 6);
    assert.deepEqual(t.reads, {library: 1, details: 1, terms: 1});
  } finally { await t.close(); }
});

test('a failed detail read falls back to membership and retries without another basic request', async () => {
  const t = await setupConnectedWatchlist('/app/watchlist', true);
  try {
    assert.deepEqual(t.reads, {library: 1, details: 1, terms: 1});
    assert.equal(t.doc.querySelectorAll('#watchlist-results .fx-film').length, 6);
    assert(t.doc.querySelector<HTMLFieldSetElement>('.fx-watchlist-filter-panel fieldset')!.disabled);
    await t.click('.fx-watchlist-details-error button');
    assert.equal(t.doc.querySelector('.fx-watchlist-details-error'), null);
    assert.equal(t.doc.querySelector<HTMLFieldSetElement>('.fx-watchlist-filter-panel fieldset')!.disabled, false);
    assert.deepEqual(t.reads, {library: 1, details: 2, terms: 1});
  } finally { await t.close(); }
});

test('removing a saved show updates the connected grid and counts without reloading or replacing the remaining posters', async () => {
  const t = await setupConnectedWatchlist();
  try {
    await t.set('Type', 'show');
    await t.set('Sort by', 'titleDesc');
    await t.set('Search your watchlist', 'The');
    await t.click('.fx-watchlist-filter-toggle');
    await t.set('Genre', 'Drama');
    const survivor = t.doc.querySelector('a[href="/shows/348"]')!.closest('.fx-film');
    const grid = t.doc.querySelector('#watchlist-results .fx-collection');
    const search = t.doc.querySelector('.fx-watchlist-search input');
    await t.click('[aria-label="Remove The Diplomat from watchlist"]');
    assert.equal(t.pending.length, 1);
    assert.equal(t.doc.querySelector<HTMLButtonElement>('[aria-label="Remove The Diplomat from watchlist"]')!.disabled, true);
    assert.equal(t.doc.querySelectorAll('#watchlist-results .fx-film').length, 2);
    await act(async () => t.pending[0].succeed());
    assert.equal(t.doc.querySelector('[aria-label="Remove The Diplomat from watchlist"]'), null);
    assert.ok(t.doc.querySelector('#watchlist-results .fx-collection') === grid, 'keep the existing grid mounted');
    assert.ok(t.doc.querySelector('a[href="/shows/348"]')!.closest('.fx-film') === survivor, 'keep the remaining show card mounted');
    assert.ok(t.doc.querySelector('.fx-watchlist-search input') === search, 'keep the search control mounted');
    assert.equal((search as HTMLInputElement).value, 'The');
    assert.match(t.doc.querySelector('.fx-watchlist-results-summary')!.textContent!, /1 of 5 titles/);
    assert.equal(t.doc.querySelector('.fx-main-links a[href="/app/watchlist"] .fx-count')!.textContent, '5');
    assert.equal(t.doc.querySelector('.fx-watchlist-filter-toggle')!.getAttribute('aria-expanded'), 'true');
    assert.equal(t.doc.querySelector<HTMLFieldSetElement>('.fx-watchlist-filter-panel fieldset')!.disabled, false);
    assert.deepEqual(t.reads, {library: 0, details: 1, terms: 1}, 'removal must not refetch the whole library, filter metadata or account terms');
    await t.click('.fx-watchlist-results-summary button');
    assert.ok(t.doc.querySelector('a[href="/movies/348"]'), 'removing TV must not remove a film with the same ID');
  } finally { await t.close(); }
});

test('a failed removal leaves the title and filters usable and can be retried in place', async () => {
  const t = await setupConnectedWatchlist();
  try {
    await t.set('Type', 'show');
    const survivor = t.doc.querySelector('a[href="/shows/348"]')!.closest('.fx-film');
    await t.click('[aria-label="Remove The Diplomat from watchlist"]');
    await act(async () => t.pending[0].fail());
    assert.equal(t.doc.querySelector<HTMLButtonElement>('[aria-label="Remove The Diplomat from watchlist"]')!.disabled, false);
    assert.match(t.doc.body.textContent!, /This title could not be removed. Try again./);
    assert.match(t.doc.querySelector('.fx-watchlist-results-summary')!.textContent!, /2 of 6 titles/);
    await t.click('[aria-label="Remove The Diplomat from watchlist"]');
    await act(async () => t.pending[1].succeed());
    assert.ok(t.doc.querySelector('a[href="/shows/348"]')!.closest('.fx-film') === survivor, 'keep the remaining show card mounted');
    assert.match(t.doc.querySelector('.fx-watchlist-results-summary')!.textContent!, /1 of 5 titles/);
    assert.deepEqual(t.reads, {library: 0, details: 1, terms: 1});
  } finally { await t.close(); }
});

test('two removals finishing out of order both stay removed without replacing other cards', async () => {
  const t = await setupConnectedWatchlist();
  try {
    const survivor = t.doc.querySelector('a[href="/movies/348"]')!.closest('.fx-film');
    await t.click('[aria-label="Remove The Diplomat from watchlist"]');
    await t.click('[aria-label="Remove The Alien show from watchlist"]');
    await act(async () => t.pending[1].succeed());
    await act(async () => t.pending[0].succeed());
    assert.equal(t.doc.querySelectorAll('#watchlist-results .fx-film').length, 4);
    assert.ok(t.doc.querySelector('a[href="/movies/348"]')!.closest('.fx-film') === survivor, 'keep the remaining film card mounted');
    assert.equal(t.doc.querySelector('#watchlist-results a[href^="/shows/"]'), null);
    assert.deepEqual(t.reads, {library: 0, details: 1, terms: 1});
  } finally { await t.close(); }
});

test('a late removal from the previous account cannot change the new account’s watchlist', async () => {
  const t = await setupConnectedWatchlist();
  try {
    await t.click('[aria-label="Remove The Diplomat from watchlist"]');
    t.setItems(titles.filter(item => item.kind === 'show'));
    t.session.user = {...t.session.user, id: 'another-owner', externalId: 'another-uid'};
    await t.render();
    const nextAccountCard = t.doc.querySelector('a[href="/shows/203857"]')!.closest('.fx-film');
    await act(async () => t.pending[0].succeed());
    assert.ok(t.doc.querySelector('a[href="/shows/203857"]')!.closest('.fx-film') === nextAccountCard, 'keep the new account card mounted');
    assert.equal(t.doc.querySelectorAll('#watchlist-results .fx-film').length, 1);
    assert.deepEqual(t.reads, {library: 0, details: 2, terms: 2});
    assert.doesNotMatch(t.doc.body.textContent!, /Removed from your watchlist/);
  } finally { await t.close(); }
});

test('mobile tabs paint full results on return, then replace them without confusing Home previews or the next account', async () => {
  const t = await setupConnectedWatchlist();
  const next = deferred<void>();
  let phase = 'initial';
  const member = {id: 'maya', username: 'maya_film', firstName: 'Maya', avatar: {}, profileBadges: []};
  const ticket = plan({id: 'plan', status: 'active', confirmed: true, selectedMovieId: 348,
    films: [titles[0].raw], schedule: {at: '2099-12-23T00:00:00Z', dateOnly: true},
    people: [{user: t.session.user, response: 'joined'}]});
  const entry = diaryEntry({id: 'night', movie: titles[3].raw, watchedAt: '2026-11-21'});
  const show = {film: titles[1], watchCount: 1, reviewed: false, rating: null, date: null};
  const calls: string[] = [];
  async function load<T>(key: string, items: T[]) {
    calls.push(key);
    if (phase === 'initial') return items;
    if (phase === 'return') await next.promise;
    if (phase === 'other') return new Promise<T[]>(() => {});
    return [];
  }
  Object.assign(t.session.api, {
    diary: (_id: string, preview: boolean) => preview ? [] : load('diary', [entry]),
    friends: (_id: string, limit: number) => limit === 3 ? [] : load('activity', [
      {id:'watched', person:member, kind:'movie', film:titles[2], rating:9, createdAt:'2026-11-21'},
    ]),
    profileFriends: () => load('people', [member]),
    friendRequests: () => load('requests', [{id:'req', from:member, to:t.session.user, status:'PENDING'}]),
    plans: () => load('plans', [ticket]),
    watchedLibrary: async () => {
      const items = await load('history', [show]);
      return {items, total: items.length, nextCursor: null, paged: true};
    },
    title: async () => titles[0],
  });
  const visit = async (tab: string) => {
    await t.navigate('/app/' + tab);
    assert.equal(t.doc.querySelector('main .fx-loading'), null, tab);
  };
  try {
    await visit('diary');
    await visit('friends');
    await visit('plans');
    await visit('watchlist');
    await t.click('.fx-library-switch button:last-child');
    await t.navigate('/app');
    phase = 'return';
    calls.length = 0;
    await visit('diary');
    assert.match(t.doc.querySelector('.fx-diary-entry')!.textContent!, /Obsession/);
    await visit('friends');
    assert.match(t.doc.querySelector('.fx-friends-feed')!.textContent!, /Spider-Man/);
    assert.match(t.doc.querySelector('.fx-social')!.textContent!, /maya_film/);
    assert.match(t.doc.querySelector('.fx-friend-requests')!.textContent!, /Incoming · 1/);
    await visit('plans');
    assert.match(t.doc.querySelector('.fx-plan-featured')!.textContent!, /Alien/);
    await visit('watchlist');
    await t.click('.fx-library-switch button:last-child');
    assert.match(t.doc.querySelector('.fx-watched-list')!.textContent!, /The Odyssey/);
    assert.deepEqual(calls.sort(), ['activity','diary','history','people','plans','requests']);
    await act(async () => next.resolve());
    assert.match(t.doc.querySelector('.fx-watched-page')!.textContent!, /No watch history yet/);
    await visit('diary');
    assert.match(t.doc.body.textContent!, /Your first film night/);
    await visit('friends');
    assert.match(t.doc.body.textContent!, /Find your film people/);
    assert.doesNotMatch(t.doc.body.textContent!, /maya_film/);
    await visit('plans');
    assert.match(t.doc.body.textContent!, /Your next film night starts here/);
    phase = 'initial';
    await visit('friends');
    phase = 'other';
    t.session.user = {...t.session.user, id: 'other', externalId: 'other-uid'};
    await t.render();
    assert.doesNotMatch(t.doc.body.textContent!, /maya_film/);
    assert.ok(t.doc.querySelector('.fx-friends-feed .fx-loading'));
    assert.ok(t.doc.querySelector('.fx-social .fx-loading'));
  } finally { await t.close(); }
});

test('Watchlist quietly rechecks older saves on return without undoing a removal made during the read', async context => {
  let now = Date.now();
  context.mock.method(Date, 'now', () => now);
  const t = await setupConnectedWatchlist();
  const older = deferred<Film[]>();
  const newer = deferred<Film[]>();
  let count = 0;
  t.session.api.watchlistDetails = () => ++count === 1 ? older.promise : newer.promise;
  const visit = async () => { await t.navigate('/app/diary'); await t.navigate('/app/watchlist'); };
  try {
    await visit();
    assert.equal(count, 0);
    now += 60_000;
    await visit();
    assert.equal(count, 1);
    assert.equal(t.doc.querySelector('main .fx-loading'), null);
    await t.click('[aria-label="Remove Alien from watchlist"]');
    await act(async () => t.pending[0].succeed());
    await act(async () => older.resolve(titles));
    assert.equal(t.doc.querySelector('[aria-label="Remove Alien from watchlist"]'), null);
    await visit();
    assert.equal(t.doc.querySelector('main .fx-loading'), null);
    assert.equal(t.doc.querySelector('[aria-label="Remove Alien from watchlist"]'), null);
    await act(async () => newer.resolve([titles[1]]));
    assert.equal(t.doc.querySelectorAll('#watchlist-results .fx-film').length, 1);
    assert.match(t.doc.querySelector('#watchlist-results')!.textContent!, /The Odyssey/);
  } finally { await t.close(); }
});

test('a plan link waits for the latest invitation while the cached ticket stays visible', async () => {
  const t = await setupConnectedWatchlist();
  const invitation = (film:Film) => plan({id:'invite', status:'active', confirmed:true,
    selectedMovieId:film.id, films:[film.raw], schedule:{at:'2099-12-23T00:00:00Z', dateOnly:true},
    people:[{user:t.session.user, response:'joined'}]});
  const fresh = deferred<ReturnType<typeof invitation>[]>();
  let reads = 0, lookups = 0;
  Object.assign(t.session.api, {
    title: async (id:number) => titles.find(item => item.id === id),
    plans: async () => ++reads === 1 ? [invitation(titles[0])] : fresh.promise,
    watchPlan: async () => { lookups++; return invitation(titles[2]); },
  });
  t.dom.window.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open',''); };
  t.dom.window.HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
  try {
    await t.navigate('/app');
    await act(async () => {
      t.dom.window.history.pushState({}, '', '/app/plans?plan=invite');
      t.dom.window.dispatchEvent(new t.dom.window.PopStateEvent('popstate'));
    });
    assert.match(t.doc.querySelector('.fx-plan-featured')!.textContent!, /Alien/);
    assert.equal(t.doc.querySelector('dialog,main .fx-loading'), null);
    await act(async () => fresh.resolve([invitation(titles[1])]));
    assert.match(t.doc.querySelector('dialog .fx-plan-hero')!.textContent!, /The Odyssey/);
    assert.equal(lookups, 0);
  } finally { await t.close(); }
});

test('Diary retains data through a temporary failure and drops it on access loss', async () => {
  const t = await setupConnectedWatchlist();
  try {
    Object.assign(t.session.api, {diary:async () => [diaryEntry({id:'private',movie:titles[0].raw,watchedAt:'2026-11-21'})]});
    await t.navigate('/app/diary');
    const revisit = async () => { await t.navigate('/app/watchlist'); await t.navigate('/app/diary'); };
    t.session.api.diary = async () => { throw Error('Offline'); };
    await revisit();
    assert.match(t.doc.querySelector('.fx-diary-entry')!.textContent!, /Alien/);
    t.session.api.diary = async () => { throw new runtime.ApiError('Not available', 403); };
    await revisit();
    assert.equal(t.doc.querySelector('.fx-diary-entry'), null);
    assert.ok(t.doc.querySelector('main [role=alert]'));
    t.session.api.diary = () => new Promise(() => {});
    await revisit();
    assert.ok(t.doc.querySelector('main .fx-loading-diary'));
  } finally { await t.close(); }
});

const moodToggle = '.fx-watchlist-toolbar button:last-child';
const findMood = '.fx-mood-actions .fx-primary';
const moodResult = {tier:'possible',eligible:true,unknownAvoids:[],reasons:['A warm story.']};

test('Watchlist mood batches start at 25, adapt only to the advertised size and keep movie and TV IDs separate',async()=>{
  const titles = Array.from({length:125},(_,i) => film({id:i || 1,title:'Saved '+i},i ? 'movie' : 'show'));
  for (const maxTitles of [undefined,100]) {
    const sizes:number[]=[];
    const api = new FlixieApi('https://example.invalid',()=>({uid:'owner',token:async()=>'local'}),async(url,init)=>{
      assert.equal(String(url),'https://example.invalid/recommendations/watchlist-fit');
      assert.equal(init.method,'POST');
      assert.equal(new Headers(init.headers).get('Authorization'),'Bearer local');
      assert.equal(init.cache,'no-store');
      const body=JSON.parse(String(init.body));
      const offset = sizes.reduce((sum,n)=>sum+n,0);
      sizes.push(body.titles.length);
      assert.deepEqual(body,{titles:titles.slice(offset,offset+body.titles.length).map(({id,kind})=>({id,mediaType:kind})),
        mood:'feel_good',avoid:['horror'],batch:true,includePossible:true,includeUnknownContent:false});
      const results=body.titles.map(({id,mediaType}:{id:number;mediaType:string})=>({
        ...moodResult,id,mediaType,eligible:id!==2,unknownAvoids:id===3?['horror']:[],tier:id===4?'excluded':id===5?'unknown':mediaType==='movie'?'match':'possible',
      }));
      return Response.json({results:[...results,{...moodResult,id:999,mediaType:'show'}],maxTitles});
    });
    const result=await api.watchlistMatches('owner',titles,'feel_good',['horror'],new AbortController().signal);
    assert.deepEqual(sizes,maxTitles?[25,100]:[25,25,25,25,25]);
    assert.equal(result.size,121);
    assert.equal(result.get('movie:1')?.tier,'match');
    assert.equal(result.get('show:1')?.tier,'possible');
    assert.deepEqual(result.get('movie:124')?.reasons,['A warm story.']);
  }
});

test('mood matching uses current filters, shows reasons and confidence and restores the original position and sort',async()=>{
  const t=await setup();
  try {
    const queries:unknown[]=[];
    let position=0;
    Object.defineProperty(t.dom.window,'scrollY',{value:214});
    t.dom.window.scrollTo = (options: ScrollToOptions | number, y?: number) => {
      position = typeof options === 'number' ? y : options.top;
    };
    const client = new FlixieApi('https://example.invalid',()=>({uid:'fixture-uid',token:async()=>'local'}),async(_url,init)=>{
      queries.push(JSON.parse(String(init.body)));
      return Response.json({results:[
        {...moodResult,id:912649,mediaType:'movie'},
        {...moodResult,id:557,mediaType:'movie',tier:'match',reasons:['Reviewed for this mood.']},
        {...moodResult,id:348,mediaType:'movie',eligible:false},
        {...moodResult,id:4,mediaType:'movie',unknownAvoids:['horror']},
      ]});
    });
    Object.assign(t.api,{watchlistMatches:client.watchlistMatches.bind(client)});
    const names = () => [...t.doc.querySelectorAll('.fx-film-title')].map(n=>n.textContent);
    await t.set('Type','movie');
    await t.set('Sort by','titleDesc');
    const before=names();
    await t.click(moodToggle);
    await t.set('Mood','feel_good');
    await t.click('.fx-watchlist-mood input');
    assert.equal(queries.length,0);
    await t.click(findMood);
    assert.deepEqual(queries,[{titles:select({media:'movie',sort:'titleDesc'}).map(f=>({id:f.id,mediaType:f.kind})),
      mood:'feel_good',avoid:['horror'],includePossible:true,includeUnknownContent:false,batch:true}]);
    assert.deepEqual(names(),['Spider-Man','The Odyssey']);
    assert.match(t.doc.querySelector('#watchlist-results')!.textContent!,/Mood matchReviewed for this mood.*Possible matchA warm story/);
    await t.click('.fx-mood-actions .fx-text-button');
    assert.equal(position,214);
    assert.deepEqual(names(),before);
    assert.equal(t.doc.activeElement,t.doc.querySelector(moodToggle));
    assert.equal(queries.length,1);
  } finally {await t.close();}
});

test('mood errors keep browsing available, retry supports empty results and stale searches are discarded',async()=>{
  const t=await setup();
  try {
    let attempts=0, stopped:AbortSignal, finish:(value:Map<string,unknown>)=>void;
    Object.assign(t.api,{watchlistMatches:async (_uid:string,_titles:Film[],_mood:string,_avoid:string[],signal:AbortSignal)=>{
      attempts++;
      if (attempts===1) throw Error('Try again later');
      if (attempts===2) return new Map();
      stopped=signal;
      return new Promise(resolve=>{finish=resolve;});
    }});
    await t.click(moodToggle);
    await t.set('Mood','laugh');
    await t.click(findMood);
    assert.equal(t.doc.querySelectorAll('.fx-film').length,5);
    await t.click('.fx-watchlist-mood .fx-error button');
    assert.match(t.doc.body.textContent!,/No matches for this mood/);
    await t.set('Mood','hooked');
    assert.equal(t.doc.querySelectorAll('.fx-film').length,5);
    await t.click(findMood);
    await t.set('Search your watchlist','Alien');
    assert.ok(stopped!.aborted);
    await act(async()=>{finish(new Map([['movie:4',moodResult]]));});
    assert.equal(t.doc.querySelector('.fx-film-title')?.textContent,'Alien');
    assert.equal(t.doc.querySelector('.fx-match-reason'),null);
    await t.click(findMood);
    t.session.user=account({id:'other',externalId:'other-uid'},'other-uid');
    await t.render();
    assert.ok(stopped!.aborted);
    await act(async()=>{finish(new Map([['movie:348',moodResult]]));});
    assert.equal(t.doc.querySelector('.fx-match-reason'),null);
    assert.equal(attempts,4);
  } finally {await t.close();}
});

test('an interrupted second mood batch never returns a partial list or starts another read',async()=>{
  const candidates=Array.from({length:75},(_,i)=>film({id:i+1,title:'Film'}));
  const controller=new AbortController();
  let calls=0;
  const api=new FlixieApi('https://example.invalid',()=>({uid:'fixture',token:async()=>'local'}),async()=>{
    if (++calls===2) controller.abort();
    return Response.json({results:[{...moodResult,id:1,mediaType:'movie'}]});
  });
  await assert.rejects(api.watchlistMatches('fixture',candidates,'feel_good',[],controller.signal),{name:'AbortError'});
  assert.equal(calls,2);
});

const savedPath = '/users/fixture-owner/watchlists?view=saved&includeDetails=true&includeRatings=true';
const secondPath = savedPath + '&cursor=show%3A348';
function watchlistPages() {
  const movies = Array.from({length:399}, (_,index) => {
    const id = index+1;
    return {movieId:id,createdAt:new Date(Date.UTC(2025,0,id)).toISOString(),watched:id===348,
      movie:{id,title:id===348?'Alien':'Movie '+id,genres:id===348?['Horror','Science Fiction']:['Drama'],
        releaseDate:'1979-05-25',runtime:117,posterPath:'/movie.jpg',voteCount:id===348?20:19,voteAverage:'8.4',
        tmdbVoteAverage:id===3?null:'7.2',tmdbVoteCount:id===3?null:56}};
  });
  const shows = [348,402].map(id=>({showId:id,createdAt:'2026-05-'+(id===348?'10':'12')+'T00:00:00Z',watched:id===402,
    show:{id,title:id===348?'Severance':'The Diplomat',genres:['Drama'],firstAirDate:'2022-02-18',episodeRuntime:48,
      voteCount:id===348?41:null,voteAverage:'8.6',tmdbVoteCount:id===348?41:null,tmdbVoteAverage:'8.6'}}));
  const first = {ownerId:'fixture-owner',ratingsIncluded:true,nextCursor:'show:348',
    movieWatchlistWithWatchedStatus:movies,showWatchlistWithWatchedStatus:shows.slice(0,1)};
  const last = {...first,nextCursor:null,movieWatchlistWithWatchedStatus:[],showWatchlistWithWatchedStatus:shows.slice(1)};
  const legacy = {detailsIncluded:true,
    movieWatchlistWithWatchedStatus:movies.map(row=>({...row,userId:'fixture-owner',
      movie:{...row.movie,genres:row.movie.genres.map(name=>({name}))}})),
    showWatchlistWithWatchedStatus:shows.map(row=>({...row,userId:'fixture-owner',
      show:{...row.show,genres:row.show.genres.map(name=>({name}))}})),
  };
  return {first,last,legacy};
}

function savedClient(read: (path:string, index:number)=>Response|Promise<Response>) {
  const identity = {uid:'fixture-uid',token:async()=>'private-token'};
  const requests:string[]=[];
  const api = new FlixieApi('https://example.invalid',()=>identity,async(url,init)=>{
    const path = String(url).slice('https://example.invalid'.length);
    requests.push(path);
    assert.equal(new Headers(init.headers).get('Authorization'),'Bearer private-token');
    assert.equal(init.cache,'no-store');
    return read(path,requests.length);
  });
  return {identity,requests,api,load:()=>api.watchlistDetails('fixture-uid','fixture-owner')};
}

test('searching the Watchlist finds a title after 500 saves without loading more cards first', async () => {
  const {first} = watchlistPages();
  const movies = first.movieWatchlistWithWatchedStatus;
  const client = savedClient(path => Response.json({
    ...first,
    nextCursor: path === savedPath ? 'movie:399' : null,
    movieWatchlistWithWatchedStatus: path === savedPath ? movies : movies.slice(0,102).map((row,i) => ({
      ...row, movieId: i+400, movie: {...row.movie, id: i+400, title: i===101 ? 'Obsession' : 'Film '+(i+400)}
    })),
    showWatchlistWithWatchedStatus: [],
  }));
  const t = await setupConnectedWatchlist('/app/watchlist',false,undefined,client.api.watchlistDetails.bind(client.api));
  try {
    assert.deepEqual(client.requests, [savedPath, savedPath+'&cursor=movie%3A399']);
    assert.equal(t.doc.querySelectorAll('#watchlist-results .fx-film').length,24);
    await t.set('Search your watchlist','Obsession');
    const result = t.doc.querySelector('#watchlist-results .fx-film-title');
    assert.equal(result?.textContent,'Obsession');
    assert.equal(result?.getAttribute('href'),'/movies/501');
  } finally { await t.close(); }
});

test('400 and 401 mixed saves preserve legacy scores, sources, watched state, genres, searches and recent order', async()=>{
  const {first,last,legacy}=watchlistPages();
  for (const paged of [false,true]) {
    const client=savedClient(path=>Response.json(path===savedPath ? {...first,nextCursor:paged?first.nextCursor:null} : last));
    const items=await client.load();
    assert.deepEqual(client.requests,paged?[savedPath,secondPath]:[savedPath]);
    const original=watchlist({...legacy,showWatchlistWithWatchedStatus:legacy.showWatchlistWithWatchedStatus.slice(0,paged?2:1)});
    const details=({raw,...item}:Film)=>({...item,watched:raw.watched,added:raw.watchlistAddedAt});
    assert.deepEqual(items.map(details),original.map(details));
    const score=(item:Film)=>[item.score,item.scoreCount,item.scoreSource];
    assert.deepEqual(score(items[0]),[7.2,56,'TMDB']);
    assert.deepEqual(score(items[2]),[null,0,null]);
    assert.deepEqual(score(items.find(f=>f.kind==='movie' && f.id===348)!),[8.4,20,'Flixie']);
    assert.deepEqual(score(items.find(f=>f.kind==='show' && f.id===348)!),[8.6,41,'TMDB']);
    for (const filters of [{},{minimumRating:'8',sort:'ratingDesc'},{watched:'watched'},
      {genre:'Horror',query:'alien'},{media:'show',maximumRuntime:'60'},{query:'Diplomat'}] as Partial<WatchlistFilters>[]) {
      const keys=(items:Film[])=>selectWatchlist(items,{...defaultWatchlistFilters,...filters}).map(f=>f.kind+':'+f.id);
      assert.deepEqual(keys(items),keys(original));
    }
    assert.equal(selectWatchlist(items,defaultWatchlistFilters)[0].title,paged?'The Diplomat':'Severance');
  }
});

test('an older compact server gets one complete detail fallback, only for the correct first page',async()=>{
  const {first,legacy}=watchlistPages();
  const compact={...first,ratingsIncluded:undefined};
  const client=savedClient((_path,i)=>Response.json(i===1?compact:legacy));
  assert.equal((await client.load()).length,401);
  assert.deepEqual(client.requests,[savedPath,'/users/fixture-owner/watchlists?includeDetails=true']);
  for(const wrong of [{...compact,ownerId:'another'},{...legacy,ownerId:'another'},
    {...legacy,showWatchlistWithWatchedStatus:[{userId:'another'}]}]){
    const rejected=savedClient(()=>Response.json(wrong));
    await assert.rejects(rejected.load());
    assert.deepEqual(rejected.requests,[savedPath]);
  }
});

test('reject failed, cross-account, incomplete and repeated pages without exposing any titles',async()=>{
  const {first,last,legacy}=watchlistPages();
  for (const invalid of [null,{...last,ownerId:'other'},{...last,ownerId:undefined},
    {...last,nextCursor:first.nextCursor},{...last,nextCursor:undefined},{...last,nextCursor:''},legacy,
    {...last,ratingsIncluded:undefined},{...last,showWatchlistWithWatchedStatus:undefined},
    {...last,showWatchlistWithWatchedStatus:last.showWatchlistWithWatchedStatus.map(row=>{
      const {tmdbVoteCount,...show}=row.show;
      return {...row,show};
    })},
    {...last,showWatchlistWithWatchedStatus:first.showWatchlistWithWatchedStatus}]){
    const client=savedClient((_path,i)=>i===1?Response.json(first):invalid?Response.json(invalid):new Response(null,{status:503}));
    await assert.rejects(client.load());
    assert.deepEqual(client.requests,[savedPath,secondPath]);
  }
  const client=savedClient((_path,i)=>{
    if (i===2) client.identity.uid='different-account';
    return Response.json(i===1?first:last);
  });
  await assert.rejects(client.load(),SessionChanged);
  assert.deepEqual(client.requests,[savedPath,secondPath]);
});

test('Home and Watchlist share a single private list and never show a count from page one',async()=>{
  const {first,last}=watchlistPages();
  const pending=deferred<Response>();
  const client=savedClient((_path,i)=>i===1?Response.json(first):pending.promise);
  const t=await setupConnectedWatchlist('/app',false,undefined,client.api.watchlistDetails.bind(client.api));
  try{
    const count=()=>t.doc.querySelector('.fx-main-links a[href="/app/watchlist"] .fx-count')?.textContent;
    assert.deepEqual(client.requests,[savedPath,secondPath]);
    assert.equal(count(),undefined);
    assert.equal(t.doc.querySelector('.fx-home-watchlist-preview .fx-film'),null);
    await act(async()=>{pending.resolve(Response.json(last));});
    assert.equal(count(),'401');
    await t.navigate('/app/watchlist');
    await t.set('Search your watchlist','Diplomat');
    assert.equal(t.doc.querySelector('#watchlist-results .fx-film-title')?.textContent,'The Diplomat');
    await t.navigate('/app');
    assert.deepEqual(t.reads,{library:0,details:1,terms:1});
    assert.deepEqual(client.requests,[savedPath,secondPath]);
  }finally{await t.close();}
});

test('a failed continuation keeps the last complete snapshot and a late refresh cannot undo a removal',async context=>{
  let now=Date.now();
  context.mock.method(Date,'now',()=>now);
  const {first,last}=watchlistPages();
  const pending=deferred<Response>();
  const client=savedClient((path,i)=>path===savedPath?Response.json(first):i===2?new Response(null,{status:503}):pending.promise);
  const t=await setupConnectedWatchlist();
  t.session.api.watchlistDetails=client.api.watchlistDetails.bind(client.api);
  const visit=async()=>{await t.navigate('/app/diary');await t.navigate('/app/watchlist');};
  const count=()=>t.doc.querySelector('.fx-main-links a[href="/app/watchlist"] .fx-count')?.textContent;
  try{
    now+=61_000;
    await visit();
    assert.equal(count(),'6');
    assert.equal(t.reads.library,0);
    await visit();
    assert.deepEqual(client.requests,[savedPath,secondPath,savedPath,secondPath]);
    await t.click('[aria-label="Remove Alien from watchlist"]');
    await act(async()=>t.pending[0].succeed());
    await act(async()=>{pending.resolve(Response.json(last));});
    assert.equal(count(),'5');
    assert.equal(t.doc.querySelector('[aria-label="Remove Alien from watchlist"]'),null);
    assert.ok(t.doc.querySelector('a[href="/shows/348"]'));
    assert.equal(t.doc.querySelector('a[href="/shows/402"]'),null);
    assert.ok(t.doc.querySelector('a[href="/shows/203857"]'));
  }finally{await t.close();}
});

test('an abandoned Watchlist read stops before the next cursor, even if the transport ignores abort',async()=>{
  const {first}=watchlistPages();
  const controller=new AbortController();
  const client=savedClient(()=>{ controller.abort(); return Response.json(first); });
  await assert.rejects(client.api.watchlistDetails('fixture-uid','fixture-owner',controller.signal),{name:'AbortError'});
  assert.deepEqual(client.requests,[savedPath]);
});

test('switching feeds shares a reaction and keeps episode progress and spoilers private', async () => {
  const t = await setupConnectedWatchlist('/app/watchlist');
  const {reactionKey} = await import('../src/web/reactionState');
  const author = {id:'maya', username:'Maya', firstName:'Maya', avatar:{}, profileBadges:[]};
  const review = {id:'review', person:author, film:titles[2], kind:'movie-review', rating:9, createdAt:'2026-11-21',
    review:{body:'Secret ending',spoiler:true}};
  const started = {id:'episode', person:author, film:film({id:15621,title:'The Newsroom'},'show'),kind:'show_progress',
    progress:{season:1,episode:1},rating:null,createdAt:'2026-11-21'};
  let mine: string | null = null;
  const writes: boolean[] = [];
  let sharing = false;
  const summary = () => ({mine, counts:mine ? {[mine]:1} : {}});
  type Target = Parameters<typeof reactionKey>[0];
  Object.assign(t.session.api, {
    friends: async () => [started,review], profileFriends: async()=>[author], friendRequests:async()=>[],
    communitySharing: async () => sharing,
    setCommunitySharing: async (value:boolean) => sharing = value,
    aroundFlixie: async () => [review],
    activityReactions: async (targets:Target[]) => new Map(targets.map(target=>[reactionKey(target),summary()])),
    reactToActivity: async (target:Target, value:string|null) => {
      writes.push(target.community);
      mine=value;
      return summary();
    },
  });
  try {
    await t.navigate('/app/friends');
    const feed = t.doc.querySelector('.fx-friends-feed')!;
    assert.match(feed.textContent!,/started watching The Newsroom/);
    await t.click('.fx-activity:last-child .fx-feed-reactions button');
    await t.click('.fx-feed-reactions button[aria-label="Fire"]');
    await t.click('.fx-feed-tabs button:last-child');
    assert.doesNotMatch(feed.textContent!,/started watching/);
    assert.equal(feed.querySelector<HTMLDetailsElement>('details.fx-feed-review')?.open,false);
    await act(async () => feed.querySelector<HTMLElement>('.fx-feed-sharing summary')!.click());
    assert.equal(feed.querySelector<HTMLInputElement>('.fx-feed-sharing input')!.checked,false);
    await t.click('.fx-feed-sharing input');
    assert.equal(sharing,true);
    await t.click('.fx-feed-reactions button[aria-label="Fire, 1"][aria-pressed="true"]');
    await t.click('.fx-feed-tabs button:first-child');
    assert.equal(feed.querySelector('.fx-feed-reactions [aria-pressed=true]'),null);
    assert.deepEqual(writes,[false,true]);
  } finally { await t.close(); }
});

async function firstSaveFixture({mobile = true, returning = false, duplicate = false} = {}) {
  const alien = film({id:348, title:'Alien', posterPath:'/alien.jpg'});
  const saved = duplicate ? [alien] : [];
  const t = await setupConnectedWatchlist('/app/watchlist', false, saved);
  const {window} = t.dom;
  const media = window.matchMedia;
  window.matchMedia = query => ({...media(query), matches:mobile && query.includes('max-width: 680px')});
  window.HTMLDialogElement.prototype.showModal = function() { this.open = true; };
  window.HTMLDialogElement.prototype.close = function() { this.open = false; };
  const writes: number[] = [];
  let fail = false;
  t.session.api.save = async (owner, item, enabled) => {
    assert.equal(owner, t.session.user.id);
    assert.equal(enabled, true);
    writes.push(item.id);
    if (fail) throw Error('Fictional save failed');
    saved.push(item);
    t.setItems([...saved]);
  };
  const journey = runtime.signupJourney();
  const join = () => {
    journey.beginAuth('google','signup');
    if (!returning) journey.profileCreated(t.session.user.externalId);
    journey.profileReady(t.session.user.externalId, t.session.user.id);
  };
  return {...t, alien, writes, saved, join, fail: (value:boolean) => { fail = value; },
    resume: () => act(async () => {
      journey.select(alien,'movie_detail','/movies/348');
      join();
    }),
  };
}

test('guest film signup resumes Log & rate without writing an abandoned Watchlist selection', async () => {
  const t = await firstSaveFixture();
  const {window} = t.dom;
  const user = t.session.user;
  const events:{name:string; intent?:string; is_authenticated?:boolean}[]=[];
  const analytics = runtime.websiteAnalytics();
  await analytics.choose('accepted');
  analytics.capture = (name:string, props:object) => events.push({name,...props});
  Object.assign(t.session, {user:null,local:false});
  Object.assign(t.session.api, {
    title:async()=>t.alien, credits:async()=>({cast:[], directors:[]}), images:async()=>[],
    titleReviews:async()=>[], titleFriends:async()=>({friends:[]}),
    movieRating:async()=>null, movieWatchHistory:async()=>[], favouriteRanking:async()=>[], savedProviders:async()=>[],
    detectedCountry:async()=>'GB', cinemaStatus:async()=>null, options:async()=>({stream:[],buy:[],rent:[]}),
    signupCountries:async()=>[{id:1,name:'Canada',region:'CA'}],
  });
  try {
    await act(async () => {
      window.history.pushState(null,'','/movies/348');
      window.dispatchEvent(new window.PopStateEvent('popstate'));
    });
    await t.click('.fx-film-country');
    await act(async () => [...t.doc.querySelectorAll<HTMLButtonElement>('.fx-country-list button')]
      .find(button => button.textContent === 'Canada')!.click());
    await t.click('.fx-film-pair .fx-title-watchlist');
    assert.equal(runtime.signupJourney().getSnapshot().pending.film.id, 348);
    assert.equal(t.doc.querySelector('.fx-film-signup strong')!.textContent, 'Alien');
    await t.click('dialog [aria-label="Close"]');
    await t.click('.fx-film-pair .fx-title-rate');
    assert.equal(runtime.signupJourney().getSnapshot().pending, null);
    assert.deepEqual(events.filter(e=>e.name==='website_signup_viewed').map(e=>e.intent), ['save','log']);
    assert.deepEqual(events.filter(e=>e.name.endsWith('_clicked') && e.name!=='website_join_cta_clicked'), [
      {name:'website_watchlist_clicked',is_authenticated:false},
      {name:'website_log_and_rate_clicked',is_authenticated:false},
    ]);
    assert.equal(t.doc.querySelector<HTMLSelectElement>('.fx-signup-watching select')!.value, '1');
    assert.equal(t.doc.querySelector('.fx-film-signup strong')!.textContent, 'Alien');
    assert.equal(t.doc.querySelector('#fx-first-name'), null);
    await t.click('.fx-film-email');
    assert(t.doc.querySelector('#fx-first-name'));
    assert(t.doc.querySelector('dialog input[type="checkbox"][required]'));
    assert.equal(t.doc.querySelector<HTMLSelectElement>('.fx-signup-watching select')!.value, '1');
    Object.assign(t.session,{user,identity:{uid:user.externalId}});
    await t.render();
    assert.match(t.doc.querySelector('.fx-watch-editor h2')!.textContent!, /Your take on Alien/);
    assert.deepEqual(t.writes, []);
    await t.click('.fx-watch-editor [aria-label="Close"]');
    assert.equal(t.doc.querySelector('dialog[open]'), null);
    assert(!events.some(e=>e.name==='website_first_film_logged'));
  } finally { await t.close(); }
});

test('mobile film analytics separate real taps, country changes and the first confirmed diary save', async () => {
  const t = await firstSaveFixture();
  const {window}=t.dom;
  const events:{name:string;is_authenticated?:boolean}[]=[];
  const analytics=runtime.websiteAnalytics();
  await analytics.choose('accepted');
  analytics.capture=(name:string,props:object)=>events.push({name,...props});
  let attempts=0;
  Object.assign(t.session.api,{
    title:async()=>t.alien, credits:async()=>({cast:[],directors:[]}), images:async()=>[],
    titleReviews:async()=>[], titleFriends:async()=>({friends:[]}), cinemaStatus:async()=>null,
    movieRating:async()=>null, movieWatchHistory:async()=>[], favouriteRanking:async()=>[], savedProviders:async()=>[],
    options:async()=>({stream:[{id:8,providerName:'Netflix'}],rent:[],buy:[]}),
    assertIdentity(){},
    async log() {
      if (++attempts===1) throw Error('Fictional failure');
      return {id:'fixture-watch'};
    },
  });
  try {
    await act(async () => {
      t.join();
      window.history.pushState(null,'','/movies/348');
      window.dispatchEvent(new window.PopStateEvent('popstate'));
    });
    events.length=0;
    await t.click('.fx-film-country');
    await t.click('.fx-country-list [aria-pressed=true]');
    assert.deepEqual(events,[]);
    await t.click('.fx-film-offer');
    const changeCountry = (value:string) => act(async()=>{
      const country=t.doc.querySelector<HTMLSelectElement>('#fx-country')!;
      country.value=value;
      country.dispatchEvent(new window.Event('change',{bubbles:true}));
    });
    await changeCountry('CA');
    await changeCountry('CA');
    await t.click('dialog [aria-label="Close"]');
    await t.click('.fx-film-source button');
    await t.click('dialog [aria-label="Close"]');
    await t.click('.fx-film-country');
    await act(async () => [...t.doc.querySelectorAll<HTMLButtonElement>('.fx-country-list button')]
      .find(button => button.textContent === 'United Kingdom')!.click());
    await t.click('.fx-film-pair .fx-title-rate');
    assert.deepEqual(events, [
      'website_where_to_watch_opened','website_viewing_country_changed','website_where_to_watch_opened',
      'website_viewing_country_changed','website_log_and_rate_clicked',
    ].map(name=>({name,is_authenticated:true})));
    await t.click('.fx-watch-editor button[type=submit]');
    assert(t.doc.querySelector('.fx-watch-error'));
    assert(!events.some(e=>e.name==='website_first_film_logged'));
    await t.click('.fx-watch-editor button[type=submit]');
    assert.equal(attempts,2);
    assert.deepEqual(events.filter(e=>e.name==='website_first_film_logged'),[{name:'website_first_film_logged'}]);
    assert(!events.some(e=>e.name==='website_first_action_completed'));
    assert.deepEqual(t.writes,[]);
  } finally { await t.close(); }
});

test('the first film save links to the device store, including Safari, or offers both stores on unknown devices', async () => {
  for (const [userAgent, platform, maxTouchPoints, destination] of [
    ['Mozilla/5.0 (Linux; Android 15) Chrome/130 Mobile Safari/537.36', 'Linux armv8l', 5, site.androidUrl],
    ['Mozilla/5.0 (iPhone) Version/18.0 Mobile Safari/604.1', 'iPhone', 5, site.iosUrl],
    ['Mozilla/5.0 (Macintosh) Safari/605.1', 'MacIntel', 5, site.iosUrl],
    ['Unknown mobile browser', '', 0, '/download'],
  ] as const) {
    const t = await firstSaveFixture();
    try {
      Object.defineProperties(t.dom.window.navigator, {
        userAgent: {value:userAgent}, platform: {value:platform}, maxTouchPoints: {value:maxTouchPoints},
      });
      await t.resume();
      const link = t.doc.querySelector<HTMLAnchorElement>('.fx-first-confirmation a');
      assert.equal(link?.textContent?.trim(), 'Get the app');
      assert.equal(link?.getAttribute('href'), destination);
      assert.deepEqual(t.writes, [348]);
    } finally { await t.close(); }
  }
});

test('mobile signup with analytics off confirms a real first save and retries an optional second film', async () => {
  const t = await firstSaveFixture();
  try {
    t.fail(true);
    await t.resume();
    assert.equal(t.doc.querySelector('.fx-first-save'), null);
    t.fail(false);
    await t.click('.fx-pending-controls .fx-primary');
    const screen = t.doc.querySelector('dialog.fx-first-save[open]')!;
    assert.match(screen.textContent!, /Saved to your watchlistAlien/);
    assert.equal(screen.querySelectorAll('li').length, 3);
    assert(!screen.querySelector('button[aria-label="Save Alien to watchlist"]'));
    assert.deepEqual(t.writes, [348, 348]);
    assert.equal(runtime.signupJourney().getSnapshot().firstSave, null);
    t.fail(true);
    await t.click('.fx-first-save li button');
    assert.match(screen.querySelector('[role=alert]')!.textContent!, /Try again/);
    assert.equal(t.saved.length, 1);
    t.fail(false);
    await t.click('.fx-first-save li button');
    assert.equal(t.doc.querySelector('.fx-first-save'), null);
    assert.equal(t.writes[2], t.writes[3]);
    assert.notEqual(t.writes[3], 348);
    assert.equal(t.doc.querySelectorAll('#watchlist-results article').length, 2);
    for (const item of t.saved) assert(t.doc.querySelector('#watchlist-results')!.textContent!.includes(item.title));
  } finally { await t.close(); }
});

test('joining before choosing a film offers suggestions just once and allows searching instead', async () => {
  const t = await firstSaveFixture();
  try {
    const other = film({id:157336,title:'Interstellar'});
    Object.assign(t.session.api, {searchCatalogue:async () => ({items:[t.alien,other], page:1, totalPages:1})});
    await act(async () => {
      t.join();
      history.pushState(null,'','/app/search?q=alien');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await t.click('.fx-search-results button[aria-label="Save Alien to watchlist"]');
    await t.click('.fx-first-save .fx-watch-content > .fx-text-button');
    assert.equal(t.dom.window.location.pathname, '/app/search');
    assert.equal(t.doc.querySelector('.fx-first-save'), null);
    assert.deepEqual(t.writes, [348]);
    await act(async () => {
      history.pushState(null,'','/app/search?q=interstellar');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await t.click('.fx-search-results button[aria-label="Save Interstellar to watchlist"]');
    assert.deepEqual(t.writes, [348,157336]);
    assert.equal(t.doc.querySelector('.fx-first-save'), null);
  } finally { await t.close(); }
});

test('desktop, returning accounts and already saved films retain the usual confirmation', async () => {
  for (const options of [{mobile:false},{returning:true},{duplicate:true}]) {
    const t = await firstSaveFixture(options);
    try {
      await t.resume();
      assert.equal(t.doc.querySelector('.fx-first-save'), null);
      assert.match(t.doc.querySelector('.fx-toast')!.textContent!, /Alien.*Watchlist/);
      assert.equal(t.writes.length, options.duplicate ? 0 : 1);
    } finally { await t.close(); }
  }
});

test('mobile visitors can leave consent undecided through signup without covering the form or starter films', async () => {
  const t = await firstSaveFixture();
  try {
    const {window} = t.dom;
    const member = t.session.user;
    Object.assign(t.session.api, {signupCountries:async () => [], discovery:async () => [t.alien]});
    async function visit(path: string) {
      await act(async () => {
        window.history.pushState(null, '', path);
        window.dispatchEvent(new window.PopStateEvent('popstate'));
      });
    }
    Object.assign(t.session, {user:null});
    await visit('/app/join');
    assert(t.doc.querySelector('#fx-first-name'));
    assert(t.doc.querySelector('main > .fx-analytics-space .fx-analytics-panel'));
    t.session.user = member;
    await visit('/app/watchlist');
    assert(t.doc.querySelector('.fx-starter-films + .fx-analytics-space .fx-analytics-panel'));
    await t.click('.fx-analytics-actions button:first-child');
    assert(!t.doc.querySelector('.fx-analytics-panel'));
    assert.equal(t.doc.querySelectorAll('.fx-starter-films button').length, 3);
    assert.deepEqual(t.writes, []);
  } finally { await t.close(); }
});

test('mobile empty Watchlist can save a popular film, retry a suggestion and count each outcome once', async () => {
  const t = await firstSaveFixture();
  try {
    const events:string[] = [];
    const analytics = runtime.websiteAnalytics();
    await analytics.choose('accepted');
    analytics.capture = (name:string) => events.push(name);
    Object.assign(t.session.api, {discovery: async () => [
      t.alien,film({id:77,title:'Memento',posterPath:'/memento.jpg'}),
      film({id:157336,title:'Interstellar',posterPath:'/space.jpg'}),
    ]});
    await act(async () => t.join());
    assert(t.doc.querySelector('.fx-starter-list input[type=search]'));
    assert.equal(t.doc.querySelectorAll('.fx-starter-films article').length,3);
    assert.deepEqual(t.writes,[]);
    t.fail(true);
    await t.click('.fx-starter-films button');
    assert(!t.doc.querySelector('.fx-first-save'));
    assert(!events.includes('website_first_save_suggestions_shown'));
    t.fail(false);
    await t.click('.fx-starter-films button');
    assert.equal(t.doc.querySelector('.fx-starter-films'),null);
    await t.render();
    t.fail(true);
    await t.click('.fx-first-save li button');
    assert(!events.includes('website_suggested_film_saved'));
    t.fail(false);
    await t.click('.fx-first-save li button');
    assert.deepEqual(events.filter(name => /first_action|suggest|second_distinct/.test(name)), [
      'website_first_action_completed','website_first_save_suggestions_shown',
      'website_suggested_film_saved','website_second_distinct_film_saved',
    ]);
    assert.equal(t.doc.querySelectorAll('#watchlist-results article').length,2);
  } finally { await t.close(); }
});

test('empty Watchlist search is separate from homepage search and skipping suggestions counts once', async () => {
  const t = await firstSaveFixture();
  try {
    const events:string[] = [];
    const analytics = runtime.websiteAnalytics();
    await analytics.choose('accepted');
    analytics.capture = (name:string) => events.push(name);
    Object.assign(t.session.api, {discovery:async () => [t.alien],searchCatalogue:async () => ({items:[t.alien],page:1,totalPages:1})});
    await act(async () => t.join());
    const films = Array.from(t.doc.querySelectorAll<HTMLAnchorElement>('.fx-starter-films article a'));
    assert.equal(new Set(films.map(link => link.href)).size, 3);
    assert.equal(films[0].pathname, '/movies/348');
    assert.equal(t.doc.querySelector('.fx-starter-list h3')?.textContent, 'Films to try');
    const input = t.doc.querySelector('.fx-starter-list input')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(t.dom.window.HTMLInputElement.prototype,'value')!.set!.call(input,'Alien');
      input.dispatchEvent(new t.dom.window.Event('input',{bubbles:true}));
    });
    await act(async () => {await new Promise(resolve => setTimeout(resolve,350));});
    assert(t.doc.querySelector('.fx-home-matches a[href="/movies/348"]'));
    await t.click('.fx-starter-list button[type=submit]');
    await t.click('.fx-search-results button[aria-label="Save Alien to watchlist"]');
    await t.click('.fx-first-save .fx-primary');
    assert.deepEqual(events.filter(name => /home_search|suggest|second_distinct/.test(name)),[
      'website_first_save_suggestions_shown','website_first_save_suggestions_skipped',
    ]);
    assert.deepEqual(t.writes,[348]);
  } finally { await t.close(); }
});
