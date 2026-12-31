import {after,test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdir,writeFile,unlink} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {JSDOM} from 'jsdom';
import {act,createElement} from 'react';
import {film} from '../src/web/models';
import {catalogPath, catalogTitles} from '../src/catalog';
import {DiaryViews} from '../src/web/Diary';
import {talent} from '../src/web/personDetails';
import {renderHead} from '../src/seo';
const output=resolve(`.impeccable/review/page-presentation-${process.pid}.mjs`);
await mkdir(resolve('.impeccable/review'),{recursive:true});
const compiled=await build({stdin:{contents:`export {default as CatalogView} from './src/components/CatalogView';export {ConnectedApp} from './src/web/WebApp';export {PersonContent} from './src/web/PersonPage';export {SessionContext} from './src/web/auth';export {InitialTitle} from './src/web/PublicTitleShell';export {views} from 'posthog-js';`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,format:'esm',platform:'node',packages:'external',jsx:'automatic',loader:{'.css':'empty'},define:{'import.meta.env':'{"PROD":true}'},
 plugins:[{name:'local-analytics',setup(plugin) {
  plugin.onResolve({filter:/^posthog-js$/},()=>({path:'posthog-js',namespace:'fixture'}));
  plugin.onLoad({filter:/.*/,namespace:'fixture'},()=>({loader:'js',contents:`
   export const views = [];
   let beforeSend;
   export default {
    init(_, config) { beforeSend = config.before_send; },
    opt_in_capturing() {}, opt_out_capturing() {},
    capture(event, properties) {
     if (event === 'website_page_viewed') views.push(beforeSend({event,properties}).properties);
    }
   };`}));
 }}]});
await writeFile(output,compiled.outputFiles[0].contents);const runtime=await import(pathToFileURL(output).href);after(()=>unlink(output));
async function setup(path='/movies/348'){
 const dom=new JSDOM('<!doctype html><head></head><body><div id="root"></div></body>',{url:'https://www.flixie.co.uk'+path});
 dom.window.scrollTo=()=>{};dom.window.HTMLElement.prototype.scrollTo=()=>{};
 dom.window.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
 dom.window.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');};
 dom.window.matchMedia = () => ({matches: false, addEventListener() {}, removeEventListener() {}}) as unknown as MediaQueryList;
 Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,Element:dom.window.Element,history:dom.window.history,PopStateEvent:dom.window.PopStateEvent,ResizeObserver:class{observe(){}disconnect(){}},IS_REACT_ACT_ENVIRONMENT:true});
 const {createRoot}=await import('react-dom/client');const root=createRoot(document.getElementById('root')!);
 return {dom,doc:dom.window.document,render:async(node:React.ReactNode)=>act(async()=>root.render(node)),close:async()=>{await act(async()=>root.unmount());dom.window.close();}};
}
function session(api:Record<string,unknown>){return {user:null,identity:null,loading:false,error:'',local:false,api,signIn:async()=>{},join:async()=>{},provider:async()=>{},signOut:async()=>{},reset:async()=>{},reloadProfile:async()=>{}};}
const apiDefaults={terms:async()=>({accepted:true}),credits:async()=>({cast:[],directors:[]}),titleReviews:async()=>[],options:async()=>({stream:[],rent:[],buy:[]}),detectedCountry:async()=>'GB',cinemaStatus:async()=>({}),seasons:async()=>[],images:async()=>[]};

test('the catalogue expands 24 posters at a time and keeps every film and show in order', async () => {
  const t = await setup('/films');
  try {
    await t.render(createElement(runtime.CatalogView));
    const links = () => [...t.doc.querySelectorAll('#catalog-titles article a')];
    assert.equal(links().length, 24);
    for (let offset = 24; offset < catalogTitles.length; offset += 24) {
      const more = t.doc.querySelector<HTMLButtonElement>('button[aria-controls="catalog-titles"]')!;
      await act(async () => more.click());
      assert.equal(links().length, Math.min(offset + 24, catalogTitles.length));
      assert.equal(t.doc.activeElement, links()[offset]);
    }
    assert.deepEqual(links().map(link => link.getAttribute('href')), catalogTitles.map(item => catalogPath(item)));
    assert(!t.doc.querySelector('button[aria-controls="catalog-titles"]'));
  } finally { await t.close(); }
});

test('Diary indexes each date once, pages within a month and searches beyond the first page without exposing spoilers', async () => {
  const t = await setup('/app/diary');
  const now = new Date(), month = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
  let dateReads = 0;
  const entries = Array.from({length: 55}, (_, i) => ({
    id: String(i), movie: film({id: i + 1, title: i === 0 ? 'Alien' : 'Film ' + i}),
    get watchedAt() { dateReads++; return i < 25 ? null : month + (i === 25 ? '-01' : '-02'); },
    notes: '', rating: null, watchedAtCinema: false,
    review: i === 0 ? {id: 'spoiler', title: 'Secret twist', body: 'Hidden', containsSpoilers: true} : null,
  }));
  const count = (scope: string) => t.doc.querySelectorAll(scope + ' .fx-diary-entry').length;
  const click = async (selector: string) => act(async () => t.doc.querySelector<HTMLButtonElement>(selector)!.click());
  const search = async (text: string) => act(async () => {
    const input = t.doc.querySelector('.fx-diary-search input')!;
    Object.getOwnPropertyDescriptor(t.dom.window.HTMLInputElement.prototype, 'value')!.set!.call(input, text);
    input.dispatchEvent(new t.dom.window.Event('input', {bubbles: true}));
  });
  try {
    await t.render(createElement(DiaryViews, {entries}));
    assert.equal(dateReads, entries.length);
    assert.equal(count('.fx-diary-list'), 24);
    assert.equal(t.doc.querySelector('.fx-diary-list time')?.getAttribute('datetime'), month + '-02');
    await click('.fx-diary-list .fx-list-more button');
    assert.equal(count('.fx-diary-list'), 48);
    assert.equal(t.doc.querySelectorAll('.fx-diary-list h2').length, 2);
    await click('.fx-calendar-day[aria-label$="29 watches"]');
    assert.equal(count('.fx-calendar-selection'), 24);
    assert.equal(count('.fx-diary-undated'), 24);
    await click('.fx-calendar-selection .fx-list-more button');
    assert.equal(count('.fx-calendar-selection'), 29);
    await click('.fx-diary-view button');
    await search('Secret twist');
    assert.equal(count('.fx-diary-list'), 0);
    await search('Alien');
    assert.equal(count('.fx-diary-list'), 1);
    assert.equal(t.doc.querySelector('.fx-diary-list h2')?.textContent, 'Undated watches');
    await search('');
    assert.equal(count('.fx-diary-list'), 24);
    assert.equal(dateReads, entries.length);
  } finally { await t.close(); }
});

for (const show of [
 {id:990012, name:'Fixture show', inCatalogue:false},
 {id:215528, name:'Neuromancer', inCatalogue:true},
]) test(`one consented view uses the matching public name, even with late navigation and session restoration (${show.name})`, async () => {
 const t = await setup('/movies/340666?secret=PRIVATE');
 runtime.views.length = 0;
 const pending = new Map<number, (item: unknown) => void>();
 const api = {
  ...apiDefaults,
  title: (id:number) => new Promise(resolve => pending.set(id,resolve)),
  person: async (id:number) => talent({id,name:'Amy Adams',biography:'PRIVATE',images:[]},id),
  personCredits: async () => ({knownFor:[],all:[]}),
 };
 const render = (loading:boolean, signedIn:boolean) => t.render(createElement(runtime.SessionContext.Provider,
  {value:{...session(api),loading,identity:signedIn ? {uid:'PRIVATE'} : null}}, createElement(runtime.ConnectedApp)));
 const go = (path:string) => act(async () => {
  t.dom.window.history.pushState(null,'',path);
  t.dom.window.dispatchEvent(new t.dom.window.PopStateEvent('popstate'));
 });
 try {
  await render(false,false);
  await act(async () => t.doc.querySelector<HTMLButtonElement>('.fx-analytics-actions button:last-child')!.click());
  assert.deepEqual(runtime.views, [], 'wait for public data when consent arrives first');
  await act(async () => pending.get(340666)!(film({id:340666,title:'Nocturnal Animals'})));
  // A catalogue title is available at navigation, before the API resolves.
  // Start restoration before the first available title in both scenarios.
  assert.equal(catalogTitles.some(t => t.kind === 'show' && t.id === show.id), show.inCatalogue);
  if (show.inCatalogue) await render(true,false);
  await go(`/shows/${show.id}`);
  if (!show.inCatalogue) await render(true,false);
  const resolveShow = () => act(async () => pending.get(show.id)!(film({id:show.id,name:show.name},'show')));
  if (!show.inCatalogue) await resolveShow();
  assert.equal(runtime.views.length, 1, 'do not infer guest status during restoration');
  await render(false,true);
  if (show.inCatalogue) await resolveShow();
  await go('/people/9273');
  await go('/movies/990011');
  await go('/movies/348');
  await act(async () => pending.get(990011)!(film({id:990011,title:'PRIVATE'})));
  await act(async () => pending.get(348)!(film({id:348,title:'Alien'})));
  assert.deepEqual(runtime.views, [
   {page:'movie_detail',content_type:'movie',$screen_name:'Movie Detail',is_authenticated:false,movie_id:340666,movie_title:'Nocturnal Animals'},
   {page:'show_detail',content_type:'show',$screen_name:'Show Detail',is_authenticated:true,show_id:show.id,show_title:show.name},
   {page:'person_detail',content_type:'person',$screen_name:'Person Detail',is_authenticated:true,person_id:9273,person_name:'Amy Adams'},
   {page:'movie_detail',content_type:'movie',$screen_name:'Movie Detail',is_authenticated:true,movie_id:990011},
   {page:'movie_detail',content_type:'movie',$screen_name:'Movie Detail',is_authenticated:true,movie_id:348,movie_title:'Alien'},
  ]);
 } finally { await t.close(); }
});

test('missing or mismatched catalogue data keeps the ID only and withdrawal cancels pending views', async () => {
 const t = await setup('/movies/990012');
 runtime.views.length = 0;
 t.dom.window.localStorage.setItem('flixie_website_analytics_v3','accepted');
 let finish!: (value:unknown) => void;
 const api = {...apiDefaults, title: async (id:number) => {
  if (id === 990012) throw new Error('PRIVATE');
  if (id === 990013) return film({id:990014,title:'Wrong film'});
  if (id === 990014) return film({id});
  return new Promise(resolve => {finish = resolve;});
 }};
 const go = (path:string) => act(async () => {
  t.dom.window.history.pushState(null,'',path);
  t.dom.window.dispatchEvent(new t.dom.window.PopStateEvent('popstate'));
 });
 try {
  await t.render(createElement(runtime.SessionContext.Provider,{value:session(api)},createElement(runtime.ConnectedApp)));
  await go('/movies/990013');
  await go('/movies/990014');
  await go('/movies/990015');
  await act(async () => t.doc.querySelector<HTMLButtonElement>('.fx-analytics-settings button')!.click());
  await act(async () => t.doc.querySelector<HTMLButtonElement>('.fx-analytics-actions button:first-child')!.click());
  await act(async () => finish(film({id:990015,title:'After withdrawal'})));
  assert.deepEqual(runtime.views, [990012,990013,990014].map(movie_id => ({
   page:'movie_detail', content_type:'movie', $screen_name:'Movie Detail', is_authenticated:false, movie_id,
  })));
 } finally { await t.close(); }
});

test('cinema-only movies keep their listing in All options and follow the selected country', async () => {
 const t = await setup();
 t.dom.window.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
 t.dom.window.HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
 const api = {
  ...apiDefaults,
  title: async () => film({id:348, title:'Alien'}, 'movie'),
  cinemaStatus: async (_id:number, region:string) => ({
   region, inCinemas:region === 'GB', source:'TMDB now playing', checkedAt:new Date().toISOString(),
  }),
  options: async (_film:unknown, country:string) => country === 'CA' ? {} : ({
   stream:country === 'US' ? [{id:8, providerName:'Netflix'}] : [], rent:[], buy:[],
  }),
 };
 try {
  await t.render(createElement(runtime.SessionContext.Provider,{value:session(api)},createElement(runtime.ConnectedApp)));
  const overview = t.doc.querySelector('.fx-provider-overview')!;
  const checkCinemaOnly = (element:Element) => {
   assert.match(element.textContent!, /In cinemas/);
   assert.match(element.textContent!, /No streaming, rental or purchase options/);
   assert.doesNotMatch(element.textContent!, /No viewing options/);
  };
  checkCinemaOnly(overview);
  await act(async () => overview.querySelector('button')!.click());
  const dialog = t.doc.querySelector('dialog[open]')!;
  checkCinemaOnly(dialog);
  const select = dialog.querySelector<HTMLSelectElement>('#fx-country')!;
  const changeCountry = (code:string) => act(async () => {
   select.value = code;
   select.dispatchEvent(new t.dom.window.Event('change', {bubbles:true}));
  });
  await changeCountry('US');
  assert.match(dialog.textContent!, /Netflix/);
  assert.doesNotMatch(dialog.textContent!, /In cinemas|No streaming/);
  checkCinemaOnly(overview);
  await changeCountry('CA');
  assert.match(dialog.textContent!, /Viewing options could not be loaded/);
  assert.doesNotMatch(dialog.textContent!, /Netflix|No streaming/);
  await changeCountry('US');
  const title = t.doc.title;
  await act(async () => dialog.querySelector<HTMLButtonElement>('button[aria-label="Close"]')!.click());
  assert.match(overview.textContent!, /United States.*Netflix/s);
  assert.doesNotMatch(overview.textContent!, /United Kingdom|In cinemas/);
  assert.equal(t.doc.title, title);
  assert.equal(t.doc.querySelector('h1')?.textContent, 'Alien');
  for (const selector of ['meta[name=description]', 'meta[property="og:description"]', 'meta[name="twitter:description"]']) {
    const description = t.doc.querySelector(selector)!.getAttribute('content')!;
    assert.match(description, /Where to watch Alien in the US\. Stream on Netflix/);
    assert.doesNotMatch(description, /UK|In cinemas/);
  }
  assert.equal(t.dom.window.localStorage.getItem('flixie-cinema-country'), 'US');
 } finally { await t.close(); }
});

test('app navigation gives each screen a readable tab label without copying private searches into metadata',async()=>{
 const t=await setup('/app/sign-in');
 try{
  await t.render(createElement(runtime.SessionContext.Provider,{value:session({...apiDefaults,searchCatalogue:async()=>({items:[],page:1,totalPages:1})})},createElement(runtime.ConnectedApp)));
  for(const [path,title] of [['/app/sign-in','Sign In | Flixie'],['/app/watchlist','Your Watchlist | Flixie'],['/app/diary','Your Film Diary | Flixie'],['/app/plans','Your Watch Plans | Flixie'],['/app/notifications','Notifications | Flixie'],['/app/search?q=private-fixture-query','Search Films, TV & People | Flixie']]){
   await act(async()=>{t.dom.window.history.pushState(null,'',path);t.dom.window.dispatchEvent(new t.dom.window.PopStateEvent('popstate'));});
   assert.equal(t.doc.title,title);assert.equal(t.doc.querySelector('meta[property="og:title"]')?.getAttribute('content'),title);
   assert.match(t.doc.querySelector('meta[name="robots"]')?.getAttribute('content')??'',/noindex/);
  }
 }finally{await t.close();}
});

test('restoring a saved sign-in never flashes guest Home before the member Home',async()=>{
 const t=await setup('/app');
 const api={...apiDefaults,trendingMovies:async()=>[],watchlist:async()=>[],watchlistDetails:async()=>[],watchSoon:async()=>[],diary:async()=>[],continued:async()=>[],friends:async()=>[],plans:async()=>[],inbox:async()=>({items:[],unreadCount:0,nextCursor:null})};
 const base=session(api);
 const render=(extra:Record<string,unknown>)=>t.render(createElement(runtime.SessionContext.Provider,{value:{...base,...extra}},createElement(runtime.ConnectedApp)));
 try{
  await render({loading:true});assert(t.doc.querySelector('.fx-startup'));assert.notEqual(t.doc.querySelector('h1')?.textContent,'Your next good watch.');assert(!t.doc.querySelector('.fx-discovery-main'));
  await render({loading:true,identity:{uid:'fictional-slow-owner'}});assert(t.doc.querySelector('.fx-startup'));assert(!t.doc.querySelector('.fx-discovery-main'));
  await render({loading:false,identity:{uid:'fictional-slow-owner'},user:{id:'fixture-member',externalId:'fictional-slow-owner',username:'fixture_alex',firstName:'Alex',country:'GB',avatar:{},profileBadges:[],completedSetup:true}});
  assert.match(t.doc.querySelector('h1')?.textContent ?? '',/^Good (morning|afternoon|evening), Alex$/);assert.equal(t.doc.querySelector('.fx-startup'),null);assert(!t.doc.querySelector('.fx-discovery-main'));
 }finally{await t.close();}
});

test('saving a show, favouriting it and toggling an episode leave unrelated requests and the season list alone', async () => {
  const t = await setup('/shows/348');
  const show = film({id:348,name:'The Newsroom',firstAirDate:'2012-06-24'}, 'show');
  let saved = false;
  const calls: string[] = [];
  const api = {
    ...apiDefaults, title:async()=>show, showRating:async()=>({rating:8}), savedProviders:async()=>[],
    watchlist:async()=>saved ? [show] : [], save:async()=>{saved=!saved;},
    favouriteRanking:async()=>[], setFavourite:async()=>[{film:show,rank:1}],
    titleFriends:async()=>null, titleReviewCount:async()=>2,
    seasons:async()=>[{id:1,number:1,name:'Season 1',episodes:[
      {id:11,number:1,season:1,name:'Pilot',date:'2012-06-24',still:'',runtime:60,overview:'An episode.',watched:false},
    ]}],
    setEpisodeProgress:async()=>({watched:true}),
    inbox:async()=>({items:[],unreadCount:0,nextCursor:null}),
  };
  const counted = Object.fromEntries(Object.entries(api).map(([key, read]) => [key, () => {
    calls.push(key);
    return read();
  }]));
  const member = {...session(counted),identity:{uid:'fixture'},user:{id:'alex',externalId:'fixture',username:'alex',country:'GB',avatar:{},profileBadges:[],completedSetup:true}};
  const click = (selector:string) => act(async () => t.doc.querySelector<HTMLButtonElement>(selector)!.click());
  try {
    await t.render(createElement(runtime.SessionContext.Provider,{value:member},createElement(runtime.ConnectedApp)));
    const episode = t.doc.querySelector<HTMLButtonElement>('.fx-episode-list button')!;
    assert.ok(episode && calls.includes('seasons') && calls.includes('terms') && calls.includes('inbox'));
    calls.length = 0;
    await click('.fx-title-watchlist');
    assert.deepEqual(calls.splice(0), ['save','watchlist']);
    assert.equal(t.doc.querySelector('.fx-title-watchlist')?.getAttribute('aria-pressed'), 'true');
    await click('.fx-title-watchlist');
    assert.deepEqual(calls.splice(0), ['save']);
    await click('.fx-title-favourite');
    assert.equal(t.doc.querySelector('.fx-title-favourite')?.getAttribute('aria-pressed'), 'true');
    assert.deepEqual(calls.splice(0), ['setFavourite']);
    await click('.fx-episode-list button');
    assert.deepEqual(calls, ['setEpisodeProgress']);
    assert.equal(episode.getAttribute('aria-pressed'), 'true');
    assert.ok(episode === t.doc.querySelector('.fx-episode-list button'));
  } finally { await t.close(); }
});

test('a refreshed film stays neutral until watchlist membership is known and retries a failed read without saving', async () => {
  const t = await setup('/movies/348');
  const movie = film({id:348,title:'Alien',posterPath:'',overview:'Public synopsis.'});
  let resolve!: (items:unknown[])=>void, reject!: (error:Error)=>void, writes=0;
  const api = {
    ...apiDefaults, title:async()=>movie, movieRating:async()=>null, savedProviders:async()=>[],
    watchlist:()=>new Promise((ok,fail)=>{resolve=ok;reject=fail;}),
    save:async()=>{writes++;}, favouriteRanking:async()=>[], titleFriends:async()=>null,
    inbox:async()=>({items:[],unreadCount:0,nextCursor:null}),
  };
  const member = {...session(api), identity:{uid:'fixture'}, user:{id:'alex',externalId:'fixture',username:'alex',country:'GB',avatar:{},profileBadges:[],completedSetup:true}};
  const button = () => t.doc.querySelector<HTMLButtonElement>('.fx-title-watchlist')!;
  try {
    await t.render(createElement(runtime.SessionContext.Provider,{value:member},createElement(runtime.ConnectedApp)));
    assert(button().disabled);
    assert.equal(button().getAttribute('aria-pressed'), null);
    assert.equal(button().getAttribute('aria-busy'), 'true');
    assert(!button().textContent?.includes('Save to watchlist'));
    await act(async()=>reject(Error('Unavailable')));
    assert.match(button().getAttribute('aria-label')!, /Retry/);
    await act(async()=>button().click());
    assert(button().disabled);
    await act(async()=>resolve([movie]));
    assert.equal(button().getAttribute('aria-pressed'), 'true');
    assert.equal(button().getAttribute('aria-label'), 'Remove Alien from watchlist');
    assert.equal(writes,0);
  } finally { await t.close(); }
});

test('the actual route shell retains a resolved film title and replaces it with a show title on navigation',async()=>{
 const t=await setup();let finish!:(value:unknown)=>void;
 const movie=film({id:348,title:'Alien',posterPath:'',overview:'A public synopsis.'},'movie');
 const api={...apiDefaults,title:(id:number)=>id===348?Promise.resolve(movie):new Promise(resolve=>{finish=resolve;})};
 try{
  await t.render(createElement(runtime.SessionContext.Provider,{value:session(api)},createElement(runtime.InitialTitle.Provider,{value:{id:348,kind:'movie',title:'Alien',posterPath:'',overview:'A public synopsis.',genres:[]}},createElement(runtime.ConnectedApp))));
  assert.equal(t.doc.title,'Alien | Flixie');
  assert.equal(t.doc.querySelector('meta[property="og:title"]')?.getAttribute('content'),'Alien | Flixie');
  await act(async()=>{t.dom.window.history.pushState(null,'','/shows/1413');t.dom.window.dispatchEvent(new t.dom.window.PopStateEvent('popstate'));});
  assert.equal(t.doc.title,'Films & TV | Flixie');
  await act(async()=>finish(film({id:1413,title:'American Horror Story',posterPath:''},'show')));
  assert.equal(t.doc.title,'American Horror Story: Watchlist & Where to Watch | Flixie');
  assert.equal(t.doc.querySelector('meta[name="twitter:title"]')?.getAttribute('content'),t.doc.title);
  assert.match(t.doc.querySelector('meta[name="robots"]')?.getAttribute('content')??'',/noindex/);
 }finally{await t.close();}
});
test('late replies from an earlier title cannot rename the current browser tab',async()=>{
 const t=await setup('/shows/1413');const pending=new Map<number,(value:unknown)=>void>();
 const api={...apiDefaults,title:(id:number)=>new Promise(resolve=>pending.set(id,resolve))};
 try{await t.render(createElement(runtime.SessionContext.Provider,{value:session(api)},createElement(runtime.ConnectedApp)));
  await act(async()=>{t.dom.window.history.pushState(null,'','/movies/348');t.dom.window.dispatchEvent(new t.dom.window.PopStateEvent('popstate'));});
  await act(async()=>pending.get(348)!(film({id:348,title:'Alien',posterPath:''},'movie')));
  await act(async()=>pending.get(1413)!(film({id:1413,title:'American Horror Story',posterPath:''},'show')));
  assert.equal(t.doc.title,'Alien | Flixie');assert.equal(t.doc.querySelector('h1')?.textContent,'Alien');
 }finally{await t.close();}
});

test('page switches show saved film and person details immediately while slow live requests remain pending',async()=>{
 const t=await setup('/app/search?q=Alien');let failPerson!:(reason:Error)=>void;
 const api={...apiDefaults,searchCatalogue:async()=>({items:[],page:1,totalPages:1}),title:()=>new Promise(()=>{}),person:()=>new Promise((_resolve,reject)=>{failPerson=reject;}),personCredits:()=>new Promise(()=>{})};
 const move=async(path:string)=>act(async()=>{t.dom.window.history.pushState(null,'',path);t.dom.window.dispatchEvent(new t.dom.window.PopStateEvent('popstate'));});
 try{
  await t.render(createElement(runtime.SessionContext.Provider,{value:session(api)},createElement(runtime.ConnectedApp)));
  await move('/movies/348');
  assert.equal(t.doc.querySelector('h1')?.textContent,'Alien');assert.equal(t.doc.querySelector('.fx-loading-title'),null);
  assert(t.doc.querySelector('.fx-rating-pending'));assert(t.doc.querySelector('.fx-open-app'),'the app-link row is present on the first render');
  await move('/people/525');
  assert.equal(t.doc.querySelector('h1')?.textContent,'Christopher Nolan');assert.equal(t.doc.querySelector('.fx-loading-person'),null);
  assert(t.doc.querySelector('#person-credits a'),'saved filmography remains usable during its refresh');
  await act(async()=>failPerson(Error('Temporarily unavailable')));
  assert.equal(t.doc.querySelector('h1')?.textContent,'Christopher Nolan');assert.match(t.doc.querySelector('[role=alert]')?.textContent??'',/saved public details/);
 }finally{await t.close();}
});
test('expanding and collapsing a biography keeps one complete flowing passage and the control after it',async()=>{
 const t=await setup('/people/525');const biography=('Christopher Nolan makes films. '+ 'A sentence about his work. '.repeat(30))+'The final biography sentence.';
 const person=talent({id:525,name:'Christopher Nolan',biography,images:[]},525);
 try{await t.render(createElement(runtime.PersonContent,{person}));const body=t.doc.querySelector('.fx-person-biography')!,paragraph=body.querySelector('p')!,button=body.querySelector('button')!;
  assert.equal(body.querySelectorAll('p').length,1);assert.equal(paragraph.textContent,biography);assert(paragraph.classList.contains('fx-person-bio-preview'));
  assert.equal(button.getAttribute('aria-expanded'),'false');assert.equal(body.lastElementChild,button);
  await act(async()=>button.click());
  assert.equal(button.textContent,'Read less');assert.equal(button.getAttribute('aria-expanded'),'true');assert(!paragraph.classList.contains('fx-person-bio-preview'));
  assert.equal(body.querySelectorAll('p').length,1);assert.equal(paragraph.textContent,biography);assert.equal(body.lastElementChild,button);
  await act(async()=>button.click());assert.equal(button.textContent,'Read full biography');assert(paragraph.classList.contains('fx-person-bio-preview'));
 }finally{await t.close();}
});
test('short biographies need no disclosure and the generic title fallback is a neutral product label',async()=>{
 const t=await setup('/people/525');
 try{await t.render(createElement(runtime.PersonContent,{person:talent({id:525,name:'Christopher Nolan',biography:'A short biography.',images:[]},525)}));assert.equal(t.doc.querySelector('.fx-person-biography button'),null);assert.equal(t.doc.querySelector('.fx-person-biography p')?.textContent,'A short biography.');
  assert(renderHead('mediaShare').includes('<title>Films &amp; TV | Flixie</title>'));
 }finally{await t.close();}
});


async function enterSearch(t: Awaited<ReturnType<typeof setup>>, selector: string, value: string) {
  const input = t.doc.querySelector<HTMLInputElement>(selector)!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(t.dom.window.HTMLInputElement.prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new t.dom.window.Event('input', {bubbles: true}));
  });
  await act(async () => input.form!.querySelector<HTMLButtonElement>('button[type=submit]')!.click());
}

test('in-page search keeps the selected filter when submitting a new title and resets pagination', async () => {
  const t = await setup('/app/search');
  const reads: unknown[][] = [];
  const api = {...apiDefaults, searchCatalogue: async (term: string, scope: string, page: number) => {
    reads.push([term, scope, page]);
    return {items: [film({id: 348, title: term})], page, totalPages: 2};
  }};
  try {
    await t.render(createElement(runtime.SessionContext.Provider, {value: session(api)}, createElement(runtime.ConnectedApp)));
    assert.equal(t.doc.querySelectorAll('main a[href="/app/search?advanced=1"]').length, 1);
    const filters = [...t.doc.querySelectorAll<HTMLButtonElement>('[aria-label="Search type"] button')];
    const films = filters.find(button => button.textContent === 'Films')!;
    await act(async () => films.click());
    assert.deepEqual(reads, []);
    await enterSearch(t, 'main input[type=search]', ' Alien ');
    assert.equal(t.dom.window.location.search, '?q=Alien');
    assert.equal(films.getAttribute('aria-pressed'), 'true');
    assert.ok(t.doc.querySelector('main a[href="/movies/348"]'));
    await act(async () => t.doc.querySelector<HTMLButtonElement>('.fx-search-pagination button:last-child')!.click());
    await enterSearch(t, 'main input[type=search]', 'A & B');
    assert.equal(t.dom.window.location.search, '?q=A%20%26%20B');
    assert.deepEqual(reads, [['Alien','movie',1], ['Alien','movie',2], ['A & B','movie',1]]);
  } finally { await t.close(); }
});

test('Log a watch opens a focused film picker in place and saves only the selected film to the diary', async () => {
  const t = await setup('/app/watchlist');
  const alien = film({id: 348, title: 'Alien', releaseDate: '1979-05-25'});
  const show = film({id: 123, title: 'Alien show'}, 'show');
  const saved = [show, film({id: 123, title: 'The Odyssey'})];
  const searches: unknown[][] = [], writes: unknown[][] = [];
  const api = {...apiDefaults, watchlistDetails: async () => saved, watchlist: async () => saved,
    inbox: async () => ({items: [], unreadCount: 0, nextCursor: null}),
    searchCatalogue: async (term: string, scope: string, page: number) => {
      searches.push([term, scope, page]);
      return {items: [show, alien], page, totalPages: 1};
    },
    assertIdentity: (uid: string) => assert.equal(uid, 'fictional-alex-uid'),
    log: async (owner: string, input: {movieId: number}) => {
      writes.push([owner, input.movieId]);
      return {id: 'fictional-entry'};
    },
    diary: async () => writes.map(() => ({id: 'fictional-entry', movie: alien, watchedAt: new Date().toISOString(),
      notes: '', rating: null, watchedAtCinema: false, review: null})),
  };
  const member = {...session(api), user: {id:'fictional-alex',externalId:'fictional-alex-uid',username:'fictional_alex',
    firstName:'Alex',country:'GB',avatar:{},profileBadges:[],completedSetup:true}, identity:{uid:'fictional-alex-uid'}};
  const click = async (selector: string) => act(async () => t.doc.querySelector<HTMLButtonElement>(selector)!.click());
  try {
    await t.render(createElement(runtime.SessionContext.Provider, {value: member}, createElement(runtime.ConnectedApp)));
    await click('.fx-header-log');
    assert.equal(t.dom.window.location.pathname, '/app/watchlist');
    assert.equal(t.doc.activeElement, t.doc.querySelector('dialog[open] input[type=search]'));
    assert.equal(t.doc.querySelectorAll('.fx-watch-choices button').length, 1);
    assert.equal(t.doc.querySelector('.fx-watch-choices strong')?.textContent, 'The Odyssey');
    assert.deepEqual(searches, []);
    await click('.fx-watch-choices button');
    assert.equal(t.doc.querySelector('dialog h2')?.textContent, 'Your take on The Odyssey');
    await click('.fx-watch-footer .fx-text-button');
    assert.equal(t.doc.querySelector('dialog'), null);
    assert.equal(t.dom.window.location.pathname, '/app/watchlist');
    await click('.fx-header-log');
    await enterSearch(t, 'dialog input[type=search]', 'Alien');
    assert.deepEqual(searches, [['Alien', 'movie', 1]]);
    assert.equal(t.doc.querySelectorAll('.fx-watch-choices button').length, 1);
    assert.equal(t.doc.querySelector('.fx-watch-choices small')?.textContent, '1979');
    await click('.fx-watch-choices button');
    assert.equal(t.doc.querySelector('dialog h2')?.textContent, 'Your take on Alien');
    assert.deepEqual(writes, []);
    await click('.fx-watch-footer button[type=submit]');
    assert.deepEqual(writes, [['fictional-alex', 348]]);
    assert.equal(t.dom.window.location.pathname, '/app/diary');
    assert.match(t.doc.querySelector('.fx-diary-list')?.textContent ?? '', /Alien/);
    await click('.fx-diary-log');
    assert.equal(t.doc.querySelector('dialog h2')?.textContent, 'Log a watch');
  } finally { await t.close(); }
});

test('member navigation keeps the header and one complete footer available while changing the main page',async()=>{
 const t=await setup('/app/search?q=Alien');
 const member={...session({...apiDefaults,searchCatalogue:async()=>({items:[],page:1,totalPages:1}),watchlist:async()=>[],inbox:async()=>({items:[],unreadCount:0,nextCursor:null})}),user:{id:'fictional-alex',externalId:'fictional-alex-uid',username:'fictional_alex',firstName:'Alex',country:'GB',avatar:{},profileBadges:[],completedSetup:true},identity:{uid:'fictional-alex-uid'}};
 try{
  await t.render(createElement(runtime.SessionContext.Provider,{value:member},createElement(runtime.ConnectedApp)));
  const navigation=t.doc.querySelector('nav[aria-label="Main navigation"]')!,header=t.doc.querySelector('.fx-member-top')!;
  const analytics = t.doc.querySelector<HTMLButtonElement>('.fx-page-column .fx-analytics-settings button');
  assert.ok(analytics, 'Analytics remains accessible alongside the footer');
  assert.ok(t.doc.querySelector('.fx-page-column .fx-analytics-panel'));
  await act(async () => t.doc.querySelector<HTMLButtonElement>('.fx-analytics-actions button')!.click());
  assert.equal(t.doc.querySelector('.fx-analytics-panel'), null);
  await act(async () => analytics.click());
  assert.ok(t.doc.querySelector('.fx-page-column .fx-analytics-panel'));
  assert.equal(t.doc.querySelectorAll('footer').length,1);
  assert.equal(t.doc.querySelector('.fx-sidebar'),null);
  for(const path of ['/app','/app/search','/app/watchlist','/app/diary','/app/friends','/app/plans'])assert(header.querySelector(`nav a[href="${path}"]`));
  for(const path of ['/download','/about'])assert(t.doc.querySelector(`footer a[href="${path}"]`));
  const log=[...t.doc.querySelectorAll('button')].find(button=>button.textContent?.trim()==='Log a watch')!;
  await act(async()=>log.click());
  assert.equal(t.dom.window.location.pathname,'/app/search');
  assert.equal(t.dom.window.location.search,'?q=Alien');
  assert.equal(t.doc.querySelector('dialog[open] h2')?.textContent,'Log a watch');
  assert.equal(t.doc.querySelector('.fx-watch-choices'),null);
  await enterSearch(t, 'dialog input[type=search]', 'Missing film');
  assert.match(t.doc.querySelector('dialog')?.textContent??'', /No films found/);
  await act(async()=>t.doc.querySelector<HTMLButtonElement>('dialog button[aria-label="Close"]')!.click());
  assert.equal(t.doc.querySelector<HTMLInputElement>('main input[type=search]')?.value, 'Alien');
  assert.match(t.doc.querySelector('main h1')?.textContent??'',/Search films, shows & people/);
  assert.equal(t.doc.querySelector('nav[aria-label="Main navigation"]'),navigation);
  assert.equal(t.doc.querySelector('.fx-member-top'),header);
  assert.equal(t.doc.querySelector('.fx-page-column .fx-analytics-settings button'), analytics);
  assert.equal(t.doc.querySelectorAll('footer').length,1);
  assert(t.doc.querySelector('footer a[href="/privacy"]'));
 }finally{await t.close();}
});
