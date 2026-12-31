import {after, test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdir,writeFile,unlink,readFile,readdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {JSDOM} from 'jsdom';
import {act,createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {Loading,type LoadingLayout} from '../src/web/Loading';
import {account,film,plan} from '../src/web/models';

const output=resolve(`.impeccable/review/loading-states/test-${process.pid}.mjs`);
await mkdir(resolve('.impeccable/review/loading-states'),{recursive:true});
const compiled=await build({stdin:{contents:`export {createMemberCache,MemberCache} from './src/web/useMemberFeed';export {HomePage,SearchPage,TitlePage} from './src/web/pages';export {Poster} from './src/web/components';export {PublicHomeContent} from './src/web/PublicHome';export {InitialTitle,PublicTitleShell} from './src/web/PublicTitleShell';export {SessionContext} from './src/web/auth';`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,format:'esm',platform:'node',packages:'external',jsx:'automatic',loader:{'.css':'empty'},define:{'import.meta.env':'{}'}});
await writeFile(output,compiled.outputFiles[0].contents);
const runtime=await import(pathToFileURL(output).href);
after(()=>unlink(output));
async function setup(){
  const dom=new JSDOM('<div id="root"></div>',{url:'http://127.0.0.1/app/search?q=Alien'});
  dom.window.HTMLElement.prototype.scrollTo=()=>{};
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true});
  const {createRoot}=await import('react-dom/client');const root=createRoot(document.getElementById('root')!);
  return {dom,doc:dom.window.document,render:async(node:React.ReactNode)=>act(async()=>root.render(node)),close:async()=>{await act(async()=>root.unmount());dom.window.close();}};
}
const actions={open(){},save:async()=>{},saved:()=>false,busyIds:new Set<string>(),refresh(){},toast(){}};

test('Home renders twelve prioritised saved titles, removes in place and retries only release metadata without restoring removed films',async()=>{
  const t=await setup();
  const future=(days:number)=>{const date=new Date();date.setDate(date.getDate()+days);return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');};
  const details=Array.from({length:14},(_,index)=>film({id:index+1,title:`Saved ${index+1}`,releaseDate:index===13?future(2):index===12?future(7):'2000-01-01'}));
  let items=details.map(item=>film({id:item.id,title:item.title})),revision=0,fail=false,detailReads=0,otherReads=0;
  const user=account({id:'fictional-home',externalId:'fictional-home-uid',username:'home'},'fictional-home-uid');
  const api={trendingMovies:async()=>[],watchSoon:async()=>{otherReads++;return [details[11]];},watchlistDetails:async()=>{detailReads++;if(fail)throw Error('Fictional metadata failure');return details;},diary:async()=>{otherReads++;return [];},continued:async()=>[],friends:async()=>[],plans:async()=>[]};
  const titles=()=>[...t.doc.querySelectorAll('.fx-home-watchlist-preview .fx-film-title')].map(node=>node.textContent);
  const render=()=>t.render(createElement(runtime.SessionContext.Provider,{value:{api,user}},createElement(runtime.HomePage,{user,library:{data:items,loading:false,error:'',retry(){}},revision:0,libraryRevision:revision,actions:{...actions,saved:()=>true,save:async(item:ReturnType<typeof film>,enabled:boolean)=>{assert.equal(enabled,false);items=items.filter(saved=>saved.id!==item.id);await render();}}})));
  try{
    await render();
    assert.equal(titles().length,12);
    assert.deepEqual(titles().slice(0,4),['Saved 12','Saved 14','Saved 13','Saved 1']);
    assert.match(t.doc.querySelector('.fx-home-watchlist-preview')!.textContent!,/Watch soon/);
    assert.equal(t.doc.querySelectorAll('.fx-home-watchlist-preview time').length,2);
    const shelf=t.doc.querySelector<HTMLElement>('.fx-home-watchlist-preview .fx-film-shelf')!;
    Object.defineProperties(shelf,{clientWidth:{configurable:true,value:400},scrollWidth:{configurable:true,value:1600}});
    shelf.scrollBy=options=>{shelf.scrollLeft=Math.max(0,Math.min(1200,shelf.scrollLeft+Number((options as ScrollToOptions).left)));shelf.dispatchEvent(new t.dom.window.Event('scroll'));};
    await act(async()=>t.dom.window.dispatchEvent(new t.dom.window.Event('resize')));
    const previous=()=>t.doc.querySelector<HTMLButtonElement>('button[aria-label="Previous saved titles"]')!,next=()=>t.doc.querySelector<HTMLButtonElement>('button[aria-label="Next saved titles"]')!;
    assert(previous().disabled);assert(!next().disabled);
    await act(async()=>next().click());assert.equal(shelf.scrollLeft,400);assert(!previous().disabled);
    await act(async()=>previous().click());assert.equal(shelf.scrollLeft,0);assert(previous().disabled);
    await act(async()=>t.doc.querySelector<HTMLButtonElement>('.fx-home-watchlist-preview button[aria-label="Remove Saved 12 from watchlist"]')!.click());
    assert.equal(titles().length,12);assert(!titles().includes('Saved 12'));
    assert.deepEqual(titles().slice(0,2),['Saved 14','Saved 13']);
    fail=true;revision++;await render();
    assert.equal(titles().length,12);
    assert.match(t.doc.querySelector('.fx-home-watchlist-note')!.textContent!,/Release dates could not be loaded/);
    const before=otherReads;fail=false;
    await act(async()=>[...t.doc.querySelectorAll('button')].find(button=>button.textContent==='Try release dates again')!.click());
    assert.equal(detailReads,3);assert.equal(otherReads,before);
    assert.equal(t.doc.querySelector('.fx-home-watchlist-note'),null);
    assert.deepEqual(titles().slice(0,2),['Saved 14','Saved 13']);
    assert(!titles().includes('Saved 12'),'stale detail/Watch soon results cannot restore a removed title');
  }finally{await t.close();}
});

test('Home reveals independent sections, retries only a failed feed, and discards the previous owner’s replies',async()=>{
  const t=await setup();
  const pending=new Map<string,{resolve:(value:unknown)=>void;reject:(error:Error)=>void}>();
  const calls:Record<string,number>={};
  const request=(key:string)=>{calls[key]=(calls[key]??0)+1;return new Promise((resolve,reject)=>pending.set(key,{resolve,reject}));};
  const api={trendingMovies:()=>request('trends'),watchSoon:()=>request('soon'),watchlistDetails:()=>request('details'),diary:(id:string)=>request('diary:'+id),continued:(id:string)=>request('shows:'+id),friends:(id:string)=>request('friends:'+id),plans:()=>request('plans')};
  const library={data:[film({id:348,title:'Alien'})],loading:false,error:'',retry(){}};
  const render=(id:string)=>{
    const user=account({id,externalId:id,username:id},id);
    return t.render(createElement(runtime.SessionContext.Provider,{value:{api,user}},createElement(runtime.HomePage,{user,library,actions,revision:0})));
  };
  try{
    await render('alex');
    assert(t.doc.querySelector('a[href="/movies/348"]'),'saved films are usable before optional feeds settle');
    await act(async()=>pending.get('plans')!.resolve([]));
    assert(t.doc.body.textContent!.includes('No film nights planned yet.'));
    assert(t.doc.querySelector('.fx-loading-activity'),'unresolved friends retain their own placeholder');
    await act(async()=>pending.get('friends:alex')!.reject(Error('Unavailable')));
    const error=[...t.doc.querySelectorAll('[role=alert]')].find(e=>e.textContent?.includes('Friends’ activity'))!;
    assert(error);await act(async()=>(error.querySelector('button') as HTMLButtonElement).click());
    assert.equal(calls['friends:alex'],2);assert.equal(calls.plans,1);assert.equal(calls['shows:alex'],1);
    await act(async()=>pending.get('friends:alex')!.resolve([]));
    assert(!t.doc.body.textContent!.includes('Friends’ activity could not be loaded.'));
    await act(async()=>pending.get('diary:alex')!.reject(Error('Unavailable')));
    assert(t.doc.body.textContent!.includes('Your recent film night could not be loaded.'));
    const stale=pending.get('shows:alex')!,oldDetails=pending.get('details')!,oldTrends=pending.get('trends')!;await render('jamie');
    await act(async()=>oldTrends.resolve([film({id:3,title:'Previous country chart'})]));
    assert(!t.doc.body.textContent!.includes('Previous country chart'));
    await act(async()=>stale.resolve([{id:1,title:'Previous account show',watched:1,total:2}]));
    await act(async()=>oldDetails.resolve([film({id:348,title:'Previous account saved title',releaseDate:'2099-01-01'})]));
    assert(!t.doc.body.textContent!.includes('Previous account show'));
    assert(!t.doc.body.textContent!.includes('Previous account saved title'));
    assert(t.doc.querySelector('.fx-loading-posterRows'));
  }finally{await t.close();}
});

test('Home reserves the watchlist on refresh and reveals posters once in watch-soon and release order', async () => {
  const t = await setup();
  const user = account({id:'home',externalId:'fixture',username:'alex'}, 'fixture');
  const saved = [film({id:348,title:'Alien'}), film({id:2,title:'Upcoming'}), film({id:3,title:'Watch first'})];
  let finishDates!: (items:typeof saved) => void, finishSoon!: (items:typeof saved) => void;
  const api = {
    trendingMovies: async()=>[],
    watchlistDetails: () => new Promise(resolve => { finishDates = resolve; }),
    watchSoon: () => new Promise(resolve => { finishSoon = resolve; }),
    diary: async()=>[], continued: async()=>[], friends: async()=>[], plans: async()=>[],
  };
  const render = (loading:boolean) => t.render(createElement(runtime.SessionContext.Provider,{value:{api,user}},
    createElement(runtime.HomePage,{user,library:{loading,data:loading ? undefined : saved,error:'',retry(){}},actions,revision:0})));
  const shelf = () => t.doc.querySelector('.fx-home-watchlist-preview');
  try {
    await render(true);
    assert(shelf()?.querySelector('.fx-skeleton-poster'));
    assert(!shelf()?.querySelector('a,button'));
    assert(t.doc.querySelector('.fx-home-evening'));
    await render(false);
    assert(t.doc.querySelector('.fx-soon a[href="/movies/348"]'), 'other sections remain usable');
    assert(!shelf()?.querySelector('.fx-film-title'));
    await act(async () => finishDates([film({id:2,title:'Upcoming',releaseDate:'2099-01-01'})]));
    assert(!shelf()?.querySelector('.fx-film-title'), 'late Watch soon must not reshuffle visible posters');
    await act(async () => finishSoon([saved[2]]));
    assert.deepEqual([...shelf()!.querySelectorAll('.fx-film-title')].map(el=>el.textContent), ['Watch first','Upcoming','Alien']);
    assert.equal(t.doc.querySelector('.fx-loading-watchlistShelf'), null);
  } finally { await t.close(); }
});

test('loading layouts announce one status, hide decorative shapes and never offer pretend controls',()=>{
  const layouts:LoadingLayout[]=['collection','discovery','shows','cinema','saved','rows','posterRows','episodes','activity','diary','plans','title','person','profile','cast','photos','providers','avatars','form','status'];
  for(const layout of layouts){const {document}=new JSDOM(renderToStaticMarkup(<Loading layout={layout} label="Loading a section…"/>)).window;
    assert.equal(document.querySelectorAll('[role=status]').length,1,layout);
    assert.equal(document.querySelectorAll('button,a,input,select').length,0,layout);
    assert.equal(document.querySelector('[role=status]')?.textContent,'Loading a section…');
    for(const shape of document.querySelectorAll('.fx-skeleton'))assert(shape.closest('[aria-hidden=true]'),layout);
  }
});
test('title and person loading wrappers cannot inherit decorative text-bar dimensions',()=>{
  for(const layout of ['title','person'] as const){
    const {document}=new JSDOM(renderToStaticMarkup(<Loading layout={layout}/>)).window;
    const container=document.querySelector('.fx-skeleton-detail')!;
    assert(container.classList.contains(`fx-skeleton-detail-${layout}`));
    const blocks=[...container.querySelectorAll('.fx-skeleton')];
    assert(blocks.length>0);
    const shapeClasses=new Set(blocks.flatMap(block=>[...block.classList].filter(name=>name!=='fx-skeleton')));
    for(const name of container.classList)assert(!shapeClasses.has(name),`${layout} container must not become a fixed-height ${name} block`);
    assert.equal(document.querySelector('.fx-loading-shapes > .fx-skeleton-detail > .fx-skeleton-poster')?.getAttribute('class'),'fx-skeleton fx-skeleton-poster');
  }
});
test('Search keeps one type selected as a member switches between films, shows and collections', async () => {
  const t = await setup();
  const api = {
    searchCatalogue: async (_term:string, scope:string) => ({
      items: scope === 'tv' ? [] : [film({id:348, title:'Alien'})], page:1, totalPages:1,
    }),
    request: async () => ({results:[{id:17, name:'Alien Collection'}]}),
  };
  try {
    await t.render(createElement(runtime.SessionContext.Provider, {value:{api,user:{id:'alex'}}},
      createElement(runtime.SearchPage, {query:'Alien',actions})));
    const group = t.doc.querySelector('[aria-label="Search type"]')!;
    const select = async (label:string) => {
      const button = [...group.querySelectorAll('button')].find(item=>item.textContent===label)!;
      await act(async()=>button.click());
      assert.equal(group.querySelectorAll('[aria-pressed=true]').length, 1);
      assert.equal(button.getAttribute('aria-pressed'), 'true');
    };
    assert.equal(group.querySelector('[aria-pressed=true]')?.textContent, 'All');
    await select('Shows');
    assert(!t.doc.querySelector('a[href="/movies/348"]'));
    await select('Collections');
    assert(t.doc.querySelector('a[href="/app/collections?series=17"]'));
    await select('Films');
    assert(t.doc.querySelector('a[href="/movies/348"]'));
    assert(!t.doc.querySelector('a[href="/app/collections?series=17"]'));
  } finally { await t.close(); }
});
test('search replaces pending poster placeholders with the requested result, then exposes retry on failure',async()=>{
  const t=await setup();let finish!:(films:unknown[])=>void;
  const session={user:null,identity:null,api:{searchCatalogue:()=>new Promise(resolve=>{finish=items=>resolve({items,page:1,totalPages:1});})}};
  const render=(query:string)=>t.render(createElement(runtime.SessionContext.Provider,{value:session},createElement(runtime.SearchPage,{query,actions})));
  try{await render('Alien');assert(t.doc.querySelector('.fx-loading-posterRows'));assert.equal(t.doc.querySelectorAll('.fx-loading a').length,0);
    await act(async()=>finish([film({id:348,title:'Alien',posterPath:'/alien.jpg'},'movie')]));
    assert.equal(t.doc.querySelector('.fx-loading'),null);assert(t.doc.querySelector('a[href="/movies/348"]'));
    session.api.searchCatalogue=async()=>{throw Error('The search is unavailable.');};await render('Obsession');
    assert.equal(t.doc.querySelector('.fx-loading'),null);assert.match(t.doc.querySelector('[role=alert]')!.textContent!,/search is unavailable/);
    assert.equal(t.doc.querySelector('[role=alert] button')?.textContent,'Try again');
  }finally{await t.close();}
});
test('public title metadata stays visible while its live request is pending and after a refresh failure',async()=>{
  const t=await setup();let fail!:(reason:Error)=>void;
  const snapshot={id:348,kind:'movie',title:'Alien',overview:'A crew encounters an alien.',posterPath:'/alien.jpg',genres:[],releaseDate:'1979-05-25',runtime:117};
  const session={user:null,identity:null,api:new Proxy({},{get:(_target,key)=>key==='title'?()=>new Promise((_resolve,reject)=>{fail=reject;}):()=>new Promise(()=>{})})};
  try{await t.render(createElement(runtime.SessionContext.Provider,{value:session},createElement(runtime.InitialTitle.Provider,{value:snapshot},createElement(runtime.TitlePage,{id:348,kind:'movie',revision:0,actions}))));
    assert.equal(t.doc.querySelector('h1')?.textContent,'Alien');assert.equal(t.doc.querySelector('.fx-loading-title'),null);
    await act(async()=>fail(Error('Temporarily unavailable')));
    assert.equal(t.doc.querySelector('h1')?.textContent,'Alien');assert.match(t.doc.querySelector('[role=alert]')!.textContent!,/saved public details/);
  }finally{await t.close();}
});

test('first title HTML and the pending hydrated view keep the same hero rows and guest actions',async()=>{
 const t=await setup();const snapshot={id:348,kind:'movie',title:'Alien',overview:'A public synopsis.',posterPath:'',releaseDate:'1979-05-25',tagline:'',genres:[],runtime:117};
 const html=renderToStaticMarkup(createElement(runtime.PublicTitleShell,{title:snapshot}));
 const initial=new JSDOM(html).window.document;
 const session={user:null,identity:null,api:new Proxy({},{get:()=>()=>new Promise(()=>{})})};
 try{
  await t.render(createElement(runtime.SessionContext.Provider,{value:session},createElement(runtime.InitialTitle.Provider,{value:snapshot},createElement(runtime.TitlePage,{id:348,kind:'movie',revision:0,actions}))));
  for(const selector of ['.fx-title-about','.fx-title-rating','.fx-provider-overview','.fx-detail-actions','.fx-open-app']){
   assert(initial.querySelector(selector),`initial HTML reserves ${selector}`);assert(t.doc.querySelector(selector),`hydration retains ${selector}`);
  }
  const labels=(doc:Document)=>[...doc.querySelectorAll('.fx-detail-actions :is(a,button)')].map(e=>e.textContent?.replace(/\s+/g,' ').trim());
  assert.deepEqual(labels(initial),labels(t.doc));
  const pair = initial.querySelector('.fx-film-initial .fx-film-pair')!;
  assert.deepEqual([...pair.children].map(el => el.textContent), ['Rate & log', 'Save for later', 'Share']);
  assert(pair.querySelector('.fx-title-share')?.hasAttribute('disabled'));
  const viewing = initial.querySelector('.fx-open-app + .fx-film-availability .fx-film-viewing')!;
  assert.equal(viewing.querySelector('h2')!.textContent, 'Where to watch');
  assert.equal(viewing.getAttribute('aria-busy'), 'true');
  const continuation=new URL(initial.querySelector('.fx-title-watchlist')!.getAttribute('href')!,'https://www.flixie.co.uk');
  assert.equal(continuation.pathname,'/app/join');
  assert.equal(continuation.searchParams.get('next'),'/movies/348');
  assert.equal(continuation.searchParams.get('save'),'movie:348');
  assert.equal(initial.querySelector('.fx-rating-number'),null,'the snapshot must not invent a community score');
 }finally{await t.close();}
});
test('switching discovery country displays the new regional placeholders instead of an empty result or stale title',async()=>{
  const t=await setup();const pending={loading:true,error:'',retry(){}};
  try{await t.render(createElement(runtime.PublicHomeContent,{movies:[],shows:[],region:'IE',movieFeed:pending,showFeed:pending,cinema:pending}));
    assert(t.doc.querySelector('#public-films .fx-loading-discovery'));assert(t.doc.querySelector('#public-cinema .fx-loading-cinema'));assert(t.doc.querySelector('#public-shows .fx-loading-shows'));
    assert.equal(t.doc.querySelectorAll('.fx-loading-shapes a').length,0);assert(!t.doc.body.textContent!.includes('No shows are available'));
  }finally{await t.close();}
});
test('For you keeps the matching poster when advancing through film and TV recommendations', async () => {
  const t = await setup();
  const user = account({id:'alex', externalId:'fixture'}, 'fixture');
  const picks = [
    {id:348, title:'Alien', posterPath:'/alien.jpg'},
    {id:4935, name:'Howl’s Moving Castle', mediaType:'movie', poster:'/castle.jpg'},
    {id:348, name:'The Diplomat', mediaType:'show', poster:'/diplomat.jpg'},
    {id:4, name:'No artwork', mediaType:'movie', poster:null},
  ];
  const api = {
    request: async (path:string) => path === '/users/alex/recommendations?includeShows=true' ? picks : [],
    trendingMovies: async()=>[], watchSoon: async()=>[], diary: async()=>[],
    continued: async()=>[], friends: async()=>[], plans: async()=>[], cinemaDiscovery: async()=>[],
  };
  try {
    await t.render(createElement(runtime.SessionContext.Provider, {value:{api,user}},
      createElement(runtime.HomePage, {user, library:{data:[], loading:false, error:'', retry(){}}, actions, revision:0})));
    const carousel = t.doc.querySelector('section[aria-label="For you"]')!;
    const click = (label:string) => act(async()=>carousel.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!.click());
    const poster = (name:string, path:string) => {
      const img = carousel.querySelector('img.fx-poster');
      assert.equal(img?.getAttribute('alt'), name + ' poster');
      assert.equal(img?.getAttribute('src'), 'https://image.tmdb.org/t/p/w342/' + path);
    };
    poster('Alien', 'alien.jpg');
    await click('Next featured title');
    poster('Howl’s Moving Castle', 'castle.jpg');
    await click('Next featured title');
    poster('The Diplomat', 'diplomat.jpg');
    assert(carousel.querySelector('a[href="/shows/348"]'));
    await click('Next featured title');
    assert(carousel.querySelector('[aria-label="Poster unavailable for No artwork"]'));
    await click('Next featured title');
    poster('Alien', 'alien.jpg');
    await click('Show The Diplomat');
    await click('Previous featured title');
    poster('Howl’s Moving Castle', 'castle.jpg');
  } finally { await t.close(); }
});
test('poster reserves portrait space, resolves loading, and recovers from a failed previous artwork',async()=>{
  const t=await setup();const render=(path:string)=>t.render(createElement(runtime.Poster,{film:{title:'Alien',posterPath:path}}));
  try{await render('/one.jpg');let img=t.doc.querySelector('img')!;assert.equal(img.width/img.height,2/3);assert.equal(img.dataset.loading,'true');
    await act(async()=>img.dispatchEvent(new t.dom.window.Event('load')));assert.equal(img.dataset.loading,'false');
    await act(async()=>img.dispatchEvent(new t.dom.window.Event('error')));assert(t.doc.querySelector('[aria-label="Poster unavailable for Alien"]'));
    await render('/two.jpg');img=t.doc.querySelector('img')!;assert(img);assert.equal(img.dataset.loading,'true');
  }finally{await t.close();}
});
test('cold startup is available before JavaScript, preserves prerender insertion and offers recovery if a chunk fails',async()=>{
  const html=await readFile(resolve('index.html'),'utf8'),main=await readFile(resolve('src/main.tsx'),'utf8');
  assert(html.includes('<div id="root"></div>'));const doc=new JSDOM(html).window.document;
  assert.equal(doc.querySelector('#flixie-boot [role=status]')?.textContent,'Opening Flixie…');
  assert.equal(doc.querySelector('#flixie-boot img')?.getAttribute('src'),'/web/flixie-f.png');
  assert(html.includes('prefers-reduced-motion:reduce'));assert(main.includes("retry.textContent = 'Try again'"));
});


test('the opening screen protects reloads and returning members while first visits keep the public snapshot', async () => {
  const template = await readFile(resolve('index.html'), 'utf8');
  function opening(type:string, returning:boolean, blocked=false) {
    const dom = new JSDOM(template, {
      url:'https://www.flixie.co.uk/movies/348', runScripts:'dangerously',
      beforeParse(win) {
        Object.defineProperty(win.performance,'getEntriesByType',{value:()=>[{type}]});
        if (blocked) Object.defineProperty(win,'localStorage',{get(){throw Error('Blocked');}});
        else if (returning) win.localStorage.setItem('flixie-returning','1');
      },
    });
    const resuming = dom.window.document.documentElement.hasAttribute('data-resuming');
    const entry = dom.window.document.querySelector('script[type=module]')!;
    entry.dispatchEvent(new dom.window.Event('error'));
    assert(!dom.window.document.documentElement.hasAttribute('data-resuming'), 'entry failure reveals public HTML');
    dom.window.close();
    return resuming;
  }
  assert.equal(opening('navigate',false), false);
  assert.equal(opening('navigate',true), true);
  assert.equal(opening('navigate',false,true), false);
  assert.equal(opening('reload',false,true), true);
});

test('first-paint typography has one shared Manrope face with no late replacement',async()=>{
  async function styles(dir:string):Promise<string[]>{
    const entries=await readdir(dir,{withFileTypes:true});
    return (await Promise.all(entries.map(entry=>entry.isDirectory()?styles(resolve(dir,entry.name)):entry.name.endsWith('.css')?readFile(resolve(dir,entry.name),'utf8').then(text=>[text]):[]))).flat();
  }
  const faces=(await styles(resolve('src'))).flatMap(css=>css.match(/@font-face\s*\{[^}]+\}/g)??[]).filter(face=>/font-family:\s*["']?FlixieManrope["']?\s*;/.test(face));
  assert.equal(faces.length,1,'lazy view/footer styles must not register a conflicting face');
  assert.match(faces[0],/src:[^;]+Manrope\.woff2/);
  assert.match(faces[0],/font-display:\s*optional/);
  assert((await readFile(resolve('src/index.css'),'utf8')).includes('@import "./theme.css"'),'the shared face must be in the initial stylesheet');
});

test('without a plan the featured movie comes from trending, follows saves and keeps the picker separate', async () => {
  const t = await setup();
  const user = account({id:'alex',externalId:'local-alex',username:'alex'}, 'local-alex');
  const movies = [film({id:348,title:'Alien'}),film({id:157336,title:'Interstellar'})];
  const opened: {type:string; film?:typeof movies[number]}[] = [];
  const saves: [number,boolean][] = [];
  let reads = 0;
  const api = {
    trendingMovies: async()=>{reads++; return movies;},
    watchSoon:async()=>[], watchlistDetails:async()=>[], diary:async()=>[], continued:async()=>[],
    friends:async()=>[], plans:async()=>[], title:async(id:number)=>movies.find(item=>item.id===id),
  };
  const render = (revision:number, saved:typeof movies) => t.render(createElement(runtime.SessionContext.Provider,
    {value:{user,api}},createElement(runtime.HomePage,{user,revision,
      library:{data:saved,loading:false,error:'',retry(){}},actions:{...actions,
        open:(action:typeof opened[number])=>opened.push(action),
        saved:(movie:typeof movies[number])=>saved.some(item=>item.id===movie.id),
        save:async(movie:typeof movies[number],enabled:boolean)=>{saves.push([movie.id,enabled]);},
      }})));
  const click = (selector:string) => act(async()=>t.doc.querySelector<HTMLButtonElement>(selector)!.click());
  try {
    await render(0,[]);
    assert.equal(t.doc.querySelector('.fx-spotlight-source')?.textContent,'Trending this week');
    assert.equal(t.doc.querySelector('.fx-night-feature h2')?.textContent,'Alien');
    assert.equal(t.doc.querySelector('.fx-spotlight-save')?.getAttribute('aria-pressed'),'false');
    await click('button[aria-label="Feature Interstellar"]');
    await click('.fx-spotlight-save');
    await render(1,[movies[1]]);
    assert.equal(reads,1);
    assert.equal(t.doc.querySelector('.fx-night-feature h2 a')?.getAttribute('href'),'/movies/157336');
    assert.equal(t.doc.querySelector('.fx-spotlight-save')?.getAttribute('aria-pressed'),'true');
    await click('.fx-spotlight-save');
    assert.deepEqual(saves,[[157336,true],[157336,false]]);
    await click('.fx-night-actions button');
    await click('.fx-night-actions button + button');
    assert.deepEqual(opened.map(item=>[item.type,item.film?.id]),[['options',157336],['log',157336]]);
    assert.equal(t.doc.querySelector('.fx-welcome button'),null);
    await click('.fx-home-tonight .fx-home-pick');
    assert.equal(opened.at(-1)?.type,'picker');
  } finally { await t.close(); }
});

test('the weekly carousel advances every four seconds, wraps and honours playback and visibility controls', async context => {
  const t = await setup();
  const user = account({id:'alex',externalId:'local-alex',username:'alex'}, 'local-alex');
  const movies = ['Alien','Interstellar','Obsession','The Odyssey','Spider-Man'].map((title,i)=>film({id:i+1,title}));
  const reads: number[] = [];
  const api = {
    trendingMovies:async()=>movies, title:async(id:number)=>{reads.push(id); return movies[id-1];},
    watchSoon:async()=>[], watchlistDetails:async()=>[], diary:async()=>[],
    continued:async()=>[], friends:async()=>[], plans:async()=>[],
  };
  context.mock.timers.enable({apis:['setInterval']});
  const motion = Object.assign(new t.dom.window.EventTarget(), {matches:false});
  let intersect!: (visible:boolean)=>void;
  class Observer {
    constructor(callback:(entries:{isIntersecting:boolean}[])=>void) {
      intersect = isIntersecting => callback([{isIntersecting}]);
    }
    observe() { intersect(true); }
    disconnect() {}
  }
  const desktop = Object.assign(new t.dom.window.EventTarget(), {matches:false});
  Object.assign(t.dom.window, {setInterval,clearInterval,IntersectionObserver:Observer,
    matchMedia:(query:string)=>query.includes('prefers-reduced-motion') ? motion : desktop});
  let hidden = false;
  Object.defineProperty(t.doc, 'hidden', {get:()=>hidden});
  const tick = (ms:number) => act(async()=>context.mock.timers.tick(ms));
  const title = () => t.doc.querySelector('.fx-night-feature h2')?.textContent;
  const button = (name:string) => t.doc.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!;
  const click = (name:string) => act(async()=>button(name).click());
  const posters = () => [...t.doc.querySelectorAll('.fx-spotlight-posters button')].map(b=>b.getAttribute('aria-label'));
  try {
    await t.render(createElement(runtime.SessionContext.Provider,{value:{user,api}},createElement(runtime.HomePage,{
      user,revision:0,library:{data:[],loading:false,error:'',retry(){}},actions,
    })));
    assert.deepEqual(reads,[1,2,5], 'initial preload is bounded to the adjacent films');
    assert.deepEqual(posters(),['Feature Spider-Man','Feature Alien','Feature Interstellar']);
    await tick(3999);
    assert.equal(title(),'Alien');
    await tick(1);
    assert.equal(title(),'Interstellar');
    assert.deepEqual(posters(),['Feature Alien','Feature Interstellar','Feature Obsession']);
    await tick(3500);
    await click('Feature Obsession');
    await tick(3999);
    assert.equal(title(),'Obsession');
    await tick(1);
    assert.equal(title(),'The Odyssey');
    assert.equal(t.doc.querySelector('.fx-spotlight-playback')?.textContent,'4 / 5');
    await click('Next trending film');
    assert.equal(title(),'Spider-Man');
    await tick(4000);
    assert.equal(title(),'Alien');
    await click('Pause trending carousel');
    await click('Previous trending film');
    assert.equal(title(),'Spider-Man');
    await tick(8000);
    assert.equal(title(),'Spider-Man');
    await click('Play trending carousel');
    await act(async()=>intersect(false));
    await tick(8000);
    assert.equal(title(),'Spider-Man');
    await act(async()=>intersect(true));
    hidden = true;
    await act(async()=>{ t.doc.dispatchEvent(new t.dom.window.Event('visibilitychange')); });
    await tick(8000);
    assert.equal(title(),'Spider-Man');
    hidden = false;
    await act(async()=>{ t.doc.dispatchEvent(new t.dom.window.Event('visibilitychange')); });
    await tick(4000);
    assert.equal(title(),'Alien');
    const pointer = (type:string) => act(async()=>{
      button('Next trending film').dispatchEvent(Object.assign(new t.dom.window.Event(type,{bubbles:true}),{pointerType:'mouse'}));
    });
    await pointer('pointerover');
    await tick(4000);
    assert.equal(title(),'Alien');
    await pointer('pointerout');
    await tick(4000);
    assert.equal(title(),'Interstellar');
    await act(async()=>button('Next trending film').focus());
    await tick(4000);
    assert.equal(title(),'Interstellar');
    await act(async()=>{ button('Next trending film').dispatchEvent(new t.dom.window.KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true})); });
    assert.equal(title(),'Obsession');
    await act(async()=>button('Next trending film').blur());
    motion.matches = true;
    await act(async()=>{ motion.dispatchEvent(new t.dom.window.Event('change')); });
    assert(button('Play trending carousel'));
    await tick(8000);
    assert.equal(title(),'Obsession');
    await click('Next trending film');
    assert.equal(title(),'The Odyssey');
  } finally { await t.close(); }
});

test('rapid next clicks move past the visible posters and only the latest ready film starts a new timer', async context => {
  const t = await setup();
  const user = account({id:'alex',externalId:'local-alex',username:'alex'}, 'local-alex');
  const movies = ['Alien','Interstellar','Obsession','The Odyssey','Spider-Man'].map((title,i)=>
    film({id:i+1,title,backdropPath:`/scene-${i+1}.jpg`}));
  const api = {
    trendingMovies:async()=>movies, watchSoon:async()=>[], watchlistDetails:async()=>[],
    continued:async()=>[], friends:async()=>[], plans:async()=>[], diary:async()=>[],
  };
  context.mock.timers.enable({apis:['setInterval']});
  Object.assign(t.dom.window,{setInterval,clearInterval});
  Object.defineProperty(t.doc,'hidden',{value:false});
  const loaded = (id:number) => act(async()=>{
    t.doc.querySelector(`.fx-feature-art img[src$="/scene-${id}.jpg"]`)!.dispatchEvent(new t.dom.window.Event('load'));
  });
  const next = () => act(async()=>t.doc.querySelector<HTMLButtonElement>('[aria-label="Next trending film"]')!.click());
  const title = () => t.doc.querySelector('.fx-night-feature h2')?.textContent;
  try {
    await t.render(createElement(runtime.SessionContext.Provider,{value:{user,api}},createElement(runtime.HomePage,{
      user,revision:0,library:{data:[],loading:false,error:'',retry(){}},actions,
    })));
    await loaded(1);
    await next();
    await next();
    await loaded(2);
    await act(async()=>context.mock.timers.tick(4000));
    assert.equal(title(),'Alien');
    await loaded(3);
    assert.equal(title(),'Obsession');
    assert.equal(t.doc.querySelectorAll('.fx-feature-art').length,3);
    await loaded(4);
    await act(async()=>context.mock.timers.tick(3999));
    assert.equal(title(),'Obsession');
    await act(async()=>context.mock.timers.tick(1));
    assert.equal(title(),'The Odyssey');
  } finally { await t.close(); }
});

test('Home swipes through trending films in both directions without consuming taps, vertical scrolls or pinches', async () => {
  const t = await setup();
  const user = account({id:'alex',externalId:'local-alex',username:'alex'}, 'local-alex');
  const movies = ['Alien','Interstellar','Obsession'].map((title,i)=>film({id:i+1,title}));
  const api = {
    trendingMovies:async()=>movies, title:async(id:number)=>movies[id-1],
    watchSoon:async()=>[], watchlistDetails:async()=>[], diary:async()=>[],
    continued:async()=>[], friends:async()=>[], plans:async()=>[],
  };
  const opened: number[] = [];
  const title = () => t.doc.querySelector('.fx-night-feature h2')?.textContent;
  const swipe = async (dx:number,dy:number,mode:'normal'|'cancel'|'pinch'|'scroll'='normal') => {
    const button = t.doc.querySelector('.fx-night-actions button')!;
    const point = {identifier:1,clientX:180,clientY:320};
    const send = (type:string,touches:typeof point[],changedTouches:typeof point[]) => {
      const event = new t.dom.window.Event(type,{bubbles:true,cancelable:true});
      button.dispatchEvent(Object.assign(event,{touches,changedTouches}));
      return event.defaultPrevented;
    };
    let consumed = false;
    await act(async()=>{
      send('touchstart',[point],[point]);
      if (mode==='cancel') send('touchcancel',[],[point]);
      if (mode==='pinch') send('touchstart',[point,{...point,identifier:2}],[point]);
      if (mode==='scroll') send('touchmove',[{...point,clientY:240}],[point]);
      consumed=send('touchend',[],[{...point,clientX:180+dx,clientY:320+dy}]);
    });
    return consumed;
  };
  try {
    await t.render(createElement(runtime.SessionContext.Provider,{value:{user,api}},createElement(runtime.HomePage,{
      user,revision:0,library:{data:[],loading:false,error:'',retry(){}},
      actions:{...actions,open:(action:{film:{id:number}})=>opened.push(action.film.id)},
    })));
    assert.equal(await swipe(4,2),false);
    assert.equal(await swipe(-60,120),false);
    assert.equal(await swipe(-150,-85,'scroll'),false);
    assert.equal(await swipe(110,4,'cancel'),false);
    assert.equal(await swipe(-100,4,'pinch'),false);
    assert.equal(title(),'Alien');
    assert.equal(await swipe(-110,8),true);
    assert.equal(title(),'Interstellar');
    assert.equal(t.doc.querySelector('.fx-night-choices [aria-pressed=true]')?.getAttribute('aria-label'),'Feature Interstellar');
    assert.deepEqual(opened,[]);
    await act(async()=>t.doc.querySelector<HTMLButtonElement>('.fx-night-actions button')!.click());
    assert.deepEqual(opened,[2]);
    await swipe(110,0);
    assert.equal(title(),'Alien');
    await swipe(110,0);
    assert.equal(title(),'Obsession');
    await swipe(-110,0);
    assert.equal(title(),'Alien');
  } finally { await t.close(); }
});

test('Home loads weekly artwork directly while other feeds wait and opens the selected film without a blank detail page', async () => {
  const t = await setup();
  const user = account({id:'alex',externalId:'local-alex',username:'alex'}, 'local-alex');
  const films = ['Alien','Interstellar','Obsession','The Odyssey'].map((title,index) =>
    film({id:index+900001,title,posterPath:'/poster-'+index+'.jpg',backdropPath:'/scene-'+index+'.jpg'}));
  const reads: number[] = [];
  let finish!: (value: ReturnType<typeof film>) => void;
  const api = new Proxy({
    trendingMovies: async()=>films,
    title:(id:number)=>{reads.push(id);return new Promise(resolve=>{finish=resolve;});},
  },{get:(target,key)=>Reflect.get(target,key) ?? (()=>new Promise(()=>{}))});
  const cache = runtime.createMemberCache();
  const render = (page:React.ReactNode) => t.render(createElement(runtime.SessionContext.Provider,{value:{user,api}},
    createElement(runtime.MemberCache.Provider,{value:cache},page)));
  const loaded = (index:number) => act(async()=>{
    t.doc.querySelector('.fx-feature-art img[src$="/scene-'+index+'.jpg"]')!.dispatchEvent(new t.dom.window.Event('load'));
  });
  try {
    await render(createElement(runtime.HomePage,{user,revision:0,library:{data:[],loading:false,error:'',retry(){}},actions}));
    assert.equal(t.doc.querySelector('.fx-feature-art picture img')?.getAttribute('fetchpriority'),'high');
    assert.match(t.doc.querySelector('.fx-spotlight-posters img')!.getAttribute('src')!,/\/w154\//);
    await loaded(0);
    await act(async()=>t.doc.querySelector<HTMLButtonElement>('[aria-label="Next trending film"]')!.click());
    await loaded(1);
    assert.equal(t.doc.querySelector('.fx-spotlight-title h2')?.textContent,'Interstellar');
    assert.deepEqual(reads,[]);
    await render(createElement(runtime.TitlePage,{id:films[1].id,kind:'movie',revision:0,actions}));
    assert.deepEqual(reads,[films[1].id]);
    assert.equal(t.doc.querySelector('h1')?.textContent,'Interstellar');
    assert(t.doc.querySelector('.fx-film-detail img[src$="/scene-1.jpg"]'));
    assert.equal(t.doc.querySelector('.fx-film-detail > .fx-poster')?.getAttribute('loading'),'eager');
    await act(async()=>finish(film({...films[1].raw,overview:'Live synopsis.'})));
    assert.equal(t.doc.querySelector('.fx-synopsis')?.textContent,'Live synopsis.');
    await render(createElement(runtime.TitlePage,{id:988888,kind:'movie',revision:0,actions}));
    assert(t.doc.querySelector('.fx-loading-title .fx-skeleton-poster'));
    assert(!t.doc.querySelector('.fx-film-detail img'));
    for (const [id, key] of [[films[0].id, 'other:' + user.country], [films[2].id, user.id + ':other-country']] as const) {
      cache.trending.snapshot = {key, data: films, savedAt: Date.now()};
      await render(createElement(runtime.TitlePage,{id,kind:'movie',revision:0,actions}));
      assert(t.doc.querySelector('.fx-loading-title .fx-skeleton-poster'));
      assert(!t.doc.querySelector('.fx-film-detail img'), 'a different member or region must not supply the preview');
    }
  } finally { await t.close(); }
});

test('Home keeps the visible film and actions until the latest selection has decoded, including out-of-order loads', async () => {
  const t = await setup();
  const user = account({id:'alex',externalId:'local-alex',username:'alex'}, 'local-alex');
  const films = ['Alien','Interstellar','Obsession'].map((title,index) =>
    film({id:index+1,title,posterPath:'/' + title + '.jpg'}));
  const reads: number[] = [];
  const opened: number[] = [];
  const api = {
    trendingMovies: async()=>films, watchSoon:async()=>[], watchlistDetails:async()=>[],
    diary:async()=>[], continued:async()=>[], friends:async()=>[], plans:async()=>[],
    title:async(id:number)=>{
      reads.push(id);
      return film({...films[id-1].raw,backdropPath:'/scene-' + id + '.jpg'});
    },
  };
  const click = (selector:string) => act(async()=>t.doc.querySelector<HTMLButtonElement>(selector)!.click());
  const title = () => t.doc.querySelector('.fx-night-feature h2')?.textContent;
  const scene = (id:number) => t.doc.querySelector<HTMLImageElement>('.fx-feature-art img[src$="/scene-' + id + '.jpg"]')!;
  const loaded = (id:number) => act(async()=>{ scene(id).dispatchEvent(new t.dom.window.Event('load')); });
  try {
    await t.render(createElement(runtime.SessionContext.Provider,{value:{user,api}},createElement(runtime.HomePage,{
      user,revision:0,library:{data:[],loading:false,error:'',retry(){}},
      actions:{...actions,open:(action:{film:{id:number}})=>opened.push(action.film.id)},
    })));
    assert.deepEqual(reads,[1], 'load the leading film first');
    await loaded(1);
    assert.deepEqual(reads,[1,2,3]);
    const first = scene(1);
    await click('[aria-label="Feature Interstellar"]');
    await click('[aria-label="Feature Obsession"]');
    await loaded(2);
    assert.equal(title(),'Alien');
    assert.equal(first.closest('.fx-feature-art')?.hasAttribute('hidden'),false);
    await click('.fx-night-actions button');
    let decode!: () => void;
    scene(3).decode = () => new Promise<void>(resolve=>{ decode=resolve; });
    await loaded(3);
    assert.equal(title(),'Alien');
    await act(async()=>decode());
    assert.equal(title(),'Obsession');
    assert.equal(scene(3).closest('.fx-feature-art')?.hasAttribute('hidden'),false);
    await click('.fx-night-actions button');
    assert.deepEqual(opened,[1,3]);
    await click('[aria-label="Feature Alien"]');
    assert.equal(title(),'Alien');
    assert.equal(scene(1),first);
    assert.deepEqual(reads,[1,2,3], 'returning to a film reuses the mounted image and its metadata');
  } finally { await t.close(); }
});

test('Home switches between a scheduled ticket and saved films with working film actions when the chart fails', async () => {
  const t = await setup();
  const user = account({id:'fictional-owner', externalId:'alex-uid', username:'alex'}, 'alex-uid');
  const movies = [film({id:348,title:'Alien'}), film({id:157336,title:'Interstellar'})];
  const ticket = plan({id:'fictional-night',status:'active',selectedMovieId:348,films:[movies[0].raw],
    schedule:{at:'2099-12-23T00:00:00Z',dateOnly:true},
    people:[{user,response:'joined'}, {user:{id:'maya',username:'Maya',profileBadges:['OG_USER','FRAME:OG_USER']},response:'pending'}]});
  const opened: {type:string; film?:typeof movies[number]; plan?:typeof ticket}[] = [];
  const api = {trendingMovies:async()=>{throw Error('Chart unavailable');},
    watchSoon:async()=>[film({id:1,title:'Removed'})],watchlistDetails:async()=>movies,
    diary:async()=>[], continued:async()=>[], friends:async()=>[], title:async(id:number)=>movies.find(item=>item.id===id)};
  const render = (revision:number) => t.render(createElement(runtime.SessionContext.Provider,
    {value:{user,api:{...api,plans:async()=>revision===1?[ticket]:[]}}},
    createElement(runtime.HomePage,{user,revision,library:{data:movies,loading:false,error:'',retry(){}},
      actions:{...actions,open:(item:typeof opened[number])=>opened.push(item)}})));
  const click = (selector:string) => act(async()=>t.doc.querySelector<HTMLButtonElement>(selector)!.click());
  try {
    await render(1);
    assert(t.doc.querySelector('.fx-plan-featured [data-badges="OG_USER"]'));
    assert.match(t.doc.querySelector('.fx-night-feature')!.textContent!, /Awaiting replies/);
    assert.equal(t.doc.querySelector('.fx-ticket-date')?.getAttribute('datetime'),'2099-12-23');
    await click('.fx-night-actions button');
    assert.equal(opened.at(-1)?.plan?.id,ticket.id);
    await render(2);
    assert.equal(t.doc.querySelector('.fx-plan-featured'),null);
    assert.equal(t.doc.querySelector('.fx-spotlight-source')?.textContent,'From your watchlist');
    assert.equal(t.doc.querySelectorAll('section[aria-label="From your watchlist"]').length,1);
    assert.equal(t.doc.querySelector('.fx-spotlight-arrow, .fx-spotlight-playback'),null);
    assert.equal(t.doc.querySelector('.fx-night-feature h2')?.textContent,'Alien');
    await click('button[aria-label="Feature Interstellar"]');
    assert.equal(t.doc.querySelector('.fx-night-feature h2')?.textContent,'Interstellar');
    await click('.fx-night-actions button');
    await click('.fx-night-actions button + button');
    assert.deepEqual(opened.slice(1).map(item=>[item.type,item.film?.id]),[['options',157336],['log',157336]]);
  } finally { await t.close(); }
});
