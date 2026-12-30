import {liveDiscoveryFilms,stableDiscoverySelection} from '../src/web/publicDiscovery';
import {account,film} from '../src/web/models';
import {websiteAnalytics} from '../src/websiteAnalytics';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {act} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {FlixieApi} from '../src/web/api';
import {SessionContext,type Session} from '../src/web/auth';
import PublicHomePage,{PublicHomeContent,PublicHomeShell} from '../src/web/PublicHome';
import {PicksHomeSection} from '../src/editorial/PicksPage';
import {flixiePicks,pickPath} from '../src/editorial/flixiePicks';
import {discoveryFilms,discoveryYear,discoveryCountry,discoverySnapshot} from '../src/web/publicDiscovery';
import {safeNext} from '../src/web/routing';
import type {PageActions} from '../src/web/pages';

const row=(id:number,title=`Film ${id}`)=>({id,title,poster:'/poster.jpg',releaseDate:'13 Nov 2026'});

test('fresh weekly TV replaces the saved first row in source order and See all reveals the rest',async()=>{
  let finish!:(response:Response)=>void;
  const fresh=Array.from({length:6},(_,index)=>row(90001+index,`Current series ${index+1}`));
  await countryPage(async url=>{
    if(url.endsWith('/trending/show/week'))return new Promise(resolve=>{finish=resolve;});
    return url.endsWith('/guest/country')?countryResponse('GB'):countryTitles(url);
  },async({dom,render})=>{
    await render({});
    const section=()=>dom.window.document.querySelector('#public-shows')!;
    assert.equal(section().querySelector('h2')?.textContent,'Popular TV this week');
    assert.equal(section().querySelectorAll('.fxp-row').length,Math.min(2,discoverySnapshot.shows.length));
    const films=dom.window.document.querySelector('#public-films')!.innerHTML;
    await act(async()=>finish(Response.json(fresh)));
    assert.deepEqual([...section().querySelectorAll('.fxp-row h3')].map(heading=>heading.textContent),fresh.slice(0,2).map(show=>show.title));
    assert.equal(section().querySelector('.fxp-row a')?.getAttribute('href'),'/shows/90001');
    assert.equal(dom.window.document.querySelector('#public-films')!.innerHTML,films,'TV refresh must not reorder the film shelf');
    await act(async()=>section().querySelector<HTMLButtonElement>('.fxd-heading button')!.click());
    assert.equal(section().querySelectorAll('.fxp-row').length,6);
  });
});

test('weekly TV has a dated saved fallback on failure, retries, and accepts an authoritative empty chart',async()=>{
  let attempt=0;
  await countryPage(async url=>{
    if(url.endsWith('/trending/show/week'))return ++attempt===1?new Response('{}',{status:503}):Response.json([]);
    return url.endsWith('/guest/country')?countryResponse('GB'):countryTitles(url);
  },async({dom,render})=>{
    await render({});
    const section=dom.window.document.querySelector('#public-shows')!;
    assert(section.textContent?.includes('Showing saved selections from'));
    assert.equal(section.querySelectorAll('.fxp-row').length,Math.min(2,discoverySnapshot.shows.length));
    await act(async()=>section.querySelector<HTMLButtonElement>('.fx-discovery-refresh button')!.click());
    assert.equal(section.querySelectorAll('.fxp-row').length,0);
    assert(section.textContent?.includes('No shows are available right now.'));
    assert.equal(section.querySelector('.fx-discovery-refresh'),null);
  });
});

test('signed-out Home shows the latest five published posts with article links and complete poster sets',async()=>{
  const dom=new JSDOM('<div id="picks-home-test"></div>',{url:'https://www.flixie.co.uk/'});
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true});
  const originalFetch=globalThis.fetch;
  const posts=Array.from({length:6},(_,index)=>({...flixiePicks[0],slug:`fictional-published-pick-${index}`,title:`Published film guide ${index}`}));
  let available=posts, requests=0;
  const queries: string[] = [];
  globalThis.fetch=async(input,init)=>{
    requests++;
    queries.push(new URL(String(input)).search);
    assert.equal(new URL(String(input)).pathname,'/picks');
    assert.equal(init?.credentials,'omit');
    assert.equal(new Headers(init?.headers).has('Authorization'),false);
    return Response.json({items:available,hasMore:false});
  };
  const {createRoot}=await import('react-dom/client');
  const root=createRoot(dom.window.document.getElementById('picks-home-test')!);
  try{
    await act(async()=>root.render(<PublicHomeShell/>));
    assert.equal(requests,0,'The transient shell uses the prerendered list only');
    assert.equal(dom.window.document.querySelectorAll('.fx-pick-card').length, Math.min(5,flixiePicks.length));
    for(const count of [6,5,2,1,0]){
      available=posts.slice(0,count);
      await act(async()=>root.render(<PublicHomeContent key={count}/>));
      if(count===6) assert.equal(requests,1,'The interactive home owns a single refresh');
      const section=dom.window.document.querySelector('.fx-picks-home');
      const cards=[...dom.window.document.querySelectorAll('.fx-picks-home .fx-pick-card')];
      assert.equal(cards.length,Math.min(count,5));
      assert.deepEqual(cards.map(card=>card.querySelector('h3')?.textContent),available.slice(0,5).map(post=>post.title));
      for(const [index,card] of cards.entries()){
        assert.equal(card.querySelectorAll('a').length, 1);
        const guide = card.querySelector('a')!;
        assert.equal(guide.getAttribute('href'),pickPath(posts[index]));
        assert(guide.querySelector('h3') && guide.querySelector('.fx-pick-meta'));
        assert.equal(guide.querySelectorAll('.fx-pick-card-art img').length, 4);
        const posters=[...card.querySelectorAll<HTMLImageElement>('img')];
        assert.equal(posters.length,4);
        assert.equal(new Set(posters.map(image=>image.src)).size,4);
        assert(posters.every(image=>image.width===500&&image.height===750));
      }
      if(count){
        assert(section?.querySelector('a[href="/picks"]'),'All picks keeps the complete archive available');
        assert(section?.querySelector('.fx-picks-carousel'));
        assert.equal(section?.querySelector('a[href="/picks"]')?.textContent?.trim(),'See more');
        assert.equal(Boolean(section?.querySelector('.fx-picks-carousel-controls')),count>1);
      }else assert.equal(section,null);
    }
    available=posts;
    await act(async()=>root.render(<PicksHomeSection/>));
    assert.equal(dom.window.document.querySelectorAll('.fx-pick-card').length,5,'Signed-in Home shares the five-post carousel cap');
    assert.deepEqual(queries, Array(6).fill('?page=1&summary=true&limit=5'));
    await act(async()=>root.render(<PublicHomeContent member/>));
    assert.equal(queries.at(-1), '?page=1&summary=true&limit=1');
    assert.equal(dom.window.document.querySelector('.fx-explore-guide h2')?.textContent, posts[0].title);
  }finally{
    await act(async()=>root.unmount());
    globalThis.fetch=originalFetch;
    dom.window.close();
  }
});
test('public discovery retains source ordering and safe artwork/year, drops private data and duplicate or malformed rows',()=>{
  const result=discoveryFilms([{...row(2),reviews:['PRIVATE'],userId:'PRIVATE',voteAverage:10},row(2),row(1),{...row(3),poster:'https://other.invalid/private.jpg'},{...row(4),id:-1},{id:5}],'show');
  assert.deepEqual(result.map(f=>f.id),[2,1,3]);
  assert.equal(result[0].kind,'show');assert.equal(discoveryYear(result[0].releaseDate),'2026');
  assert.equal(result[2].posterPath,'');assert.equal(result[0].score,null);
  assert(!JSON.stringify(result).includes('PRIVATE'));
  for(const value of [null,{},'bad'])assert.throws(()=>discoveryFilms(value,'movie'));
  assert.equal(discoveryYear('Mon Sep 20 1999'),'1999');assert.equal(discoveryYear(''),'');
  assert.equal(discoveryCountry('uk'),'GB');assert.equal(discoveryCountry('XI'),'GB');assert.equal(discoveryCountry('ES'),'ES');assert.equal(discoveryCountry('invalid'),'GB');
});
test('public film, TV and selected-country cinema feeds never read identity, send bearer or send cookies',async()=>{
  const calls:{url:string;init?:RequestInit}[]=[];
  const api=new FlixieApi('https://example.invalid',()=>{throw Error('Identity must not be accessed');},async(url,init)=>{calls.push({url:String(url),init});return new Response(JSON.stringify([row(1)]),{status:200});});
  await api.discovery('movie');await api.discovery('show');await api.cinemaDiscovery('IE');
  assert.deepEqual(calls.map(c=>new URL(c.url).pathname+new URL(c.url).search),['/movies/popular?region=GB','/trending/show/week','/movies/now_playing?region=IE']);
  for(const c of calls){assert.equal(c.init?.credentials,'omit');assert.equal((c.init?.headers as Record<string,string>).Authorization,undefined);}
  await assert.rejects(api.cinemaDiscovery('XX'));assert.equal(calls.length,3);
});
test('server homepage has crawlable films/shows and working account/company/legal links, without a stale cinema claim',()=>{
  const {document}=new JSDOM(renderToStaticMarkup(<PublicHomeShell/>)).window;
  assert.equal(document.querySelectorAll('h1').length,1);
  assert.equal(document.querySelector('h1')?.textContent,'Find your next watch');
  assert.equal(document.querySelectorAll('#public-films .fx-discovery-film, #public-shows .fxp-row').length,10);
  assert(document.querySelector('.fx-discovery-film a[href^="/movies/"]'));
  assert(document.querySelector('#public-shows a[href^="/shows/"]'));
  assert.equal(document.querySelectorAll('.fx-discovery-cinema-card').length,0);
  assert(document.querySelector('#public-cinema')?.textContent?.includes('Checking cinema releases'));
  for(const href of ['/features','/about','/welcome','/privacy','/terms','/contact#account-deletion'])assert(document.querySelector(`a[href="${href}"]`),href);
  assert.equal(document.querySelector('form[role=search]')?.getAttribute('action'),'/app/search');
  assert.equal(safeNext('/'),'/');assert.equal(safeNext('/welcome'),'/app');
  for(const anchor of document.querySelectorAll<HTMLAnchorElement>('.fx-discovery-moods a')){
    const next=new URL(anchor.href,'https://www.flixie.co.uk').searchParams.get('next');
    assert(next==='/app?pick=laugh'||next==='/app?pick=hooked');
  }
});
test('changing cinema country clears old results, ignores a late earlier country, and visible cards retain save/detail actions',async()=>{
  const dom=new JSDOM('<div id="test"></div>',{url:'https://www.flixie.co.uk/'});
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,Event:dom.window.Event,localStorage:dom.window.localStorage,IS_REACT_ACT_ENVIRONMENT:true});
  const pending=new Map<string,(response:Response)=>void>();
  const api=new FlixieApi('https://example.invalid',()=>null,async(url)=>{
    const target=new URL(String(url));
    if(target.pathname==='/movies/now_playing'){
      const region=target.searchParams.get('region')!;
      if(region==='GB')return new Response(JSON.stringify([row(348,'GB Alien')]),{status:200});
      return new Promise<Response>(resolve=>pending.set(region,resolve));
    }
    return new Response(JSON.stringify([row(1,'Popular fixture')]),{status:200});
  });
  const session={api,user:null,identity:null,loading:false,error:'',local:false} as Session;
  const saves:number[]=[];
  const actions:PageActions={open:()=>{},save:async f=>{saves.push(f.id);},saved:()=>false,busyIds:new Set(),toast:()=>{}};
  const {createRoot}=await import('react-dom/client');const root=createRoot(dom.window.document.getElementById('test')!);
  try{
    await act(async()=>{root.render(<SessionContext.Provider value={session}><PublicHomePage actions={actions}/></SessionContext.Provider>);});
    assert(dom.window.document.querySelector('#public-cinema')?.textContent?.includes('GB Alien'));
    const select=dom.window.document.querySelector<HTMLSelectElement>('select[aria-label="Browsing country"]')!;
    await act(async()=>{select.value='US';select.dispatchEvent(new dom.window.Event('change',{bubbles:true}));});
    assert(!dom.window.document.querySelector('#public-cinema')?.textContent?.includes('GB Alien'));
    assert(dom.window.document.querySelector('#public-cinema')?.textContent?.includes('Checking cinema releases for United States'));
    await act(async()=>{select.value='IE';select.dispatchEvent(new dom.window.Event('change',{bubbles:true}));});
    await act(async()=>{pending.get('US')!(new Response(JSON.stringify([row(2,'Late US film')]),{status:200}));});
    assert(!dom.window.document.querySelector('#public-cinema')?.textContent?.includes('Late US film'));
    await act(async()=>{pending.get('IE')!(new Response(JSON.stringify([row(3,'Irish film')]),{status:200}));});
    assert.equal(dom.window.document.querySelector('#public-cinema .fxd-posters a')?.getAttribute('href'),'/movies/3');
    assert.equal(dom.window.localStorage.getItem('flixie-cinema-country'),'IE');
    const visibleId=Number(dom.window.document.querySelector('.fx-discovery-film a')!.getAttribute('href')!.split('/').pop());
    await act(async()=>{dom.window.document.querySelector<HTMLButtonElement>('.fx-discovery-save')!.click();});
    assert.deepEqual(saves,[visibleId]);
  }finally{await act(async()=>root.unmount());dom.window.close();}
});

async function countryPage(transport:(url:string)=>Promise<Response>,run:(page:{dom:JSDOM;render:(value:Partial<Session>)=>Promise<void>})=>Promise<void>,stored?:string) {
  const dom=new JSDOM('<div id="country-test"></div>',{url:'https://www.flixie.co.uk/'});
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,Event:dom.window.Event,localStorage:dom.window.localStorage,sessionStorage:dom.window.sessionStorage,IS_REACT_ACT_ENVIRONMENT:true});
  if(stored)dom.window.localStorage.setItem('flixie-cinema-country',stored);
  const api=new FlixieApi('https://example.invalid',()=>{throw Error('Discovery must not read identity');},url=>transport(String(url)));
  const actions:PageActions={open:()=>{},save:async()=>{},saved:()=>false,busyIds:new Set(),toast:()=>{}};
  const {createRoot}=await import('react-dom/client');const root=createRoot(dom.window.document.getElementById('country-test')!);
  const base={api,user:null,identity:null,loading:false,error:'',local:false} as Session;
  const render=async(value:Partial<Session>)=>{await act(async()=>root.render(<SessionContext.Provider value={{...base,...value}}><PublicHomePage actions={actions}/></SessionContext.Provider>));};
  try{await run({dom,render});}finally{await act(async()=>root.unmount());dom.window.close();}
}
const countryResponse=(country:string)=>new Response(JSON.stringify({country,source:'ip'}));
const countryTitles=(url:string)=>new Response(JSON.stringify([row(348,`${new URL(url).searchParams.get('region')??'TV'} Alien`)]));

test('guest detection supplies the same country to popular movies and cinemas, then a manual choice updates both',async()=>{
  const calls:string[]=[];
  await countryPage(async url=>{calls.push(url);return url.endsWith('/guest/country')?countryResponse('IE'):countryTitles(url);},async({dom,render})=>{
    await render({});
    const country=dom.window.document.querySelector<HTMLSelectElement>('[aria-label="Browsing country"]')!;
    assert.equal(country.value,'IE');
    assert(dom.window.document.querySelector('#public-films')?.textContent?.includes('IE Alien'));
    assert(dom.window.document.querySelector('#public-cinema')?.textContent?.includes('IE Alien'));
    assert(calls.some(url=>url.endsWith('/movies/popular?region=IE')));
    assert(calls.some(url=>url.endsWith('/movies/now_playing?region=IE')));
    await act(async()=>{country.value='AU';country.dispatchEvent(new dom.window.Event('change',{bubbles:true}));});
    assert(dom.window.document.querySelector('#public-films')?.textContent?.includes('AU Alien'));
    assert(dom.window.document.querySelector('#public-cinema')?.textContent?.includes('AU Alien'));
    assert.equal(dom.window.localStorage.getItem('flixie-cinema-country'),'AU');
  });
});

test('slow country detection and GB refresh retain visible selections and place new films after them',async()=>{
  let detect!:(response:Response)=>void, finish!:(response:Response)=>void;
  await countryPage(url=>{
    if(url.endsWith('/guest/country'))return new Promise(resolve=>{detect=resolve;});
    if(url.endsWith('/movies/popular?region=GB'))return new Promise(resolve=>{finish=resolve;});
    return Promise.resolve(new Response('[]'));
  },async({dom,render})=>{
    await render({});
    const section=()=>dom.window.document.querySelector('#public-films')!;
    const first=section().querySelector('.fx-discovery-film')!;
    assert(first,'country lookup must not erase prerendered public cards');
    assert.equal(section().querySelectorAll('.fx-discovery-film').length,6);
    assert.equal(section().querySelector('.fx-loading-discovery'),null);
    assert(dom.window.document.querySelector('.fx-discovery-country-status'));
    await act(async()=>detect(countryResponse('GB')));
    assert.equal(section().querySelector('.fx-discovery-film'),first,'pending refresh preserves the existing artwork node');
    await act(async()=>finish(new Response(JSON.stringify([row(348,'Fresh GB Alien')]))));
    assert.equal(section().querySelector('.fx-discovery-film'),first,'resolved refresh must not swap the first visible film');
    assert(!section().textContent?.includes('Fresh GB Alien'),'a new selection must not displace the visible row');
    await act(async()=>section().querySelector<HTMLButtonElement>('.fx-discovery-heading button')!.click());
    assert(section().textContent?.includes('Fresh GB Alien'),'new selections remain accessible through Explore films');
    assert.equal(section().querySelector('.fx-loading-discovery'),null);
  });
});
test('saved account country wins over guest preference, profile changes and account switches replace it, and sign-out restores the guest choice',async()=>{
  let detections=0;
  const member=(id:string,country:string)=>({id,country,username:'fictional_member',firstName:'Alex',externalId:id,avatar:{},profileBadges:[],completedSetup:true});
  await countryPage(async url=>{if(url.endsWith('/guest/country')){detections++;return countryResponse('DE');}return countryTitles(url);},async({dom,render})=>{
    await render({user:member('fixture-a','ES')});
    assert.equal(dom.window.document.querySelector<HTMLSelectElement>('select')?.value,'ES');
    assert(dom.window.document.querySelector('#public-films')?.textContent?.includes('ES Alien'));
    assert(dom.window.document.querySelector('#public-cinema')?.textContent?.includes('ES Alien'));
    assert(dom.window.document.body.textContent?.includes('Using your saved country.'));
    assert.equal(detections,0);
    await render({user:member('fixture-a','IE')});
    assert(dom.window.document.querySelector('#public-films')?.textContent?.includes('IE Alien'));
    assert(!dom.window.document.querySelector('#public-films')?.textContent?.includes('ES Alien'));
    await render({user:member('fixture-b','XX')});
    assert.equal(dom.window.document.querySelector<HTMLSelectElement>('select')?.value,'GB');
    assert(dom.window.document.body.textContent?.includes('Your saved country is unavailable'));
    await render({user:member('fixture-b','CA')});
    assert.equal(dom.window.document.querySelector<HTMLSelectElement>('select')?.value,'CA');
    await render({user:null,identity:null});
    assert.equal(dom.window.document.querySelector<HTMLSelectElement>('select')?.value,'US');
    assert.equal(detections,0);
    assert.equal(dom.window.localStorage.getItem('flixie-cinema-country'),'US');
  },'US');
});
test('a manual guest country wins over late detection and another-country errors never borrow the GB snapshot',async()=>{
  let finishDetection!:(response:Response)=>void;
  await countryPage(async url=>{
    if(url.endsWith('/guest/country'))return new Promise<Response>(resolve=>{finishDetection=resolve;});
    if(url.includes('/movies/popular?region=IE'))return new Response('{}',{status:503});
    return countryTitles(url);
  },async({dom,render})=>{
    await render({});
    const country=dom.window.document.querySelector<HTMLSelectElement>('select')!;
    await act(async()=>{country.value='IE';country.dispatchEvent(new dom.window.Event('change',{bubbles:true}));});
    await act(async()=>{finishDetection(countryResponse('US'));});
    assert.equal(country.value,'IE');
    assert.equal(dom.window.document.querySelectorAll('#public-films article').length,0);
    assert(!dom.window.document.querySelector('#public-films')?.textContent?.includes('Showing saved selections'));
    assert(dom.window.document.querySelector('#public-films')?.textContent?.includes('could not be loaded'));
    assert(dom.window.document.querySelector('#public-cinema')?.textContent?.includes('IE Alien'));
  });
});
test('failed guest detection falls back visibly to GB and manual country selection remains available',async()=>{
  await countryPage(async url=>url.endsWith('/guest/country')?new Response('{}',{status:503}):countryTitles(url),async({dom,render})=>{
    await render({});
    assert.equal(dom.window.document.querySelector<HTMLSelectElement>('select')?.value,'GB');
    assert(dom.window.document.body.textContent?.includes('Country detection is unavailable'));
    assert(dom.window.document.querySelector('.fx-discovery-country-status[data-unavailable=true]'));
    await act(async()=>dom.window.document.querySelector<HTMLButtonElement>('#public-films .fx-discovery-heading button')!.click());
    assert(dom.window.document.querySelector('#public-films')?.textContent?.includes('GB Alien'));
    assert(dom.window.document.querySelector('#public-cinema')?.textContent?.includes('GB Alien'));
  });
});


test('matching-country refresh updates the same films without following a reversed feed order',()=>{
  const initial=[row(1,'Alien'),row(2,'The Odyssey'),row(3,'Obsession')].map(value=>film(value,'movie'));
  const fresh=[row(2,'The Odyssey updated'),row(1,'Alien updated'),row(4,'Spider-Man')].map(value=>film(value,'movie'));
  const result=stableDiscoverySelection(initial,fresh,2);
  assert.deepEqual(result.map(item=>item.id),[1,2,4]);
  assert.deepEqual(result.map(item=>item.title),['Alien updated','The Odyssey updated','Spider-Man']);
  assert.equal(stableDiscoverySelection(initial,undefined,2),initial);
});

test('mobile guest search previews matching films and shows, links to the full query and keeps the join destination', async () => {
  const queries:string[] = [];
  await countryPage(async url => {
    const target = new URL(url);
    if (target.pathname === '/search') {
      queries.push(target.searchParams.get('value')!);
      return Response.json({results:[
        {...row(348,'Alien'),media_type:'movie'}, {...row(348,'Alien Earth'),media_type:'tv'},
        {id:1, name:'Private person', media_type:'person'},
      ]});
    }
    return url.endsWith('/guest/country') ? countryResponse('GB') : countryTitles(url);
  }, async ({dom, render}) => {
    await render({});
    const doc = dom.window.document;
    const used:string[] = [];
    websiteAnalytics().capture = name => { used.push(name); };
    const field = doc.querySelector<HTMLInputElement>('.fx-home-mobile input[type=search]')!;
    assert.equal(field.form?.getAttribute('action'),'/app/search');
    assert.equal(doc.querySelector('.fx-home-join a')?.getAttribute('href'),'/app/join?next=%2Fapp%2Fwatchlist');
    const type = (value:string) => act(async () => {
      Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype,'value')!.set!.call(field, value);
      field.dispatchEvent(new dom.window.Event('input',{bubbles:true}));
    });
    await type('Al');
    await type('  Alien & Earth ');
    await act(async () => {await new Promise(resolve => setTimeout(resolve, 350));});
    assert.deepEqual(queries,['Alien & Earth']);
    assert.deepEqual(used,['website_home_search_used']);
    await type('Alien & Earth 2');
    await act(async () => {await new Promise(resolve => setTimeout(resolve, 350));});
    await type('Alien & Earth');
    await act(async () => {await new Promise(resolve => setTimeout(resolve, 350));});
    assert.deepEqual(used,['website_home_search_used'],'editing a query is one search interaction');
    assert.deepEqual([...doc.querySelectorAll('.fx-home-matches a')].map(link=>link.getAttribute('href')),
      ['/movies/348','/shows/348','/app/search?q=Alien%20%26%20Earth']);
    await type('');
    assert.equal(doc.querySelector('.fx-home-matches'), null);
    await render({user:account({id:'fixture',externalId:'fixture',country:'GB'},'fixture')});
    assert.equal(doc.querySelector('.fx-home-mobile'),null);
  });
});

test('guest phone spotlight follows the selected film without looking up friends', async () => {
  const reads:string[]=[];
  const films=[row(348,'Alien'),row(557,'Spider-Man')];
  await countryPage(async url=>{
    const path=new URL(url).pathname;
    reads.push(path);
    if(path==='/movies/popular')return Response.json(films);
    const selected=films.find(item=>path==='/movies/id/'+item.id);
    return selected ? Response.json({...selected,posterPath:selected.poster,backdropPath:'/still.jpg',
      tmdbVoteAverage:8.2,runtime:117,genres:['Science Fiction'],overview:'About '+selected.title}) : Response.json([]);
  }, async ({dom,render})=>{
    dom.window.matchMedia=query=>({matches:query.includes('max-width'),addEventListener(){},removeEventListener(){}}) as unknown as MediaQueryList;
    await render({});
    const section=dom.window.document.querySelector('.fxp-guest .fxp-feature')!;
    assert.equal(section.querySelector('h2')?.textContent,'Popular now');
    assert.equal(section.querySelector('.fxp-spotlight-link > p')?.textContent,'About Alien');
    assert.match(section.querySelector('.fxp-backdrop img')!.getAttribute('src')!,/still.jpg$/);
    assert.deepEqual([...section.querySelectorAll('.fxp-spotlight-meta > span')].map(el=>el.textContent),
      ['8.2','2026','1h 57m','Sci-Fi']);
    assert(!reads.includes('/movies/id/557'));
    await act(async()=>section.querySelector<HTMLButtonElement>('button[aria-label="Feature Spider-Man"]')!.click());
    assert.equal(section.querySelector('.fxp-spotlight-link')?.getAttribute('href'),'/movies/557');
    assert.equal(section.querySelector('.fxp-spotlight-link > p')?.textContent,'About Spider-Man');
    assert.equal(section.querySelector('.fxp-chart-friends'),null);
    assert(!reads.some(path=>path.includes('friend')));
  },'IE');
});

test('mobile cinema cards use valid public ratings and leave private fields out',()=>{
  const [rated,missing]=liveDiscoveryFilms([
    {id:348,title:'Alien',vote_average:8.2,overview:'A signal in space.',reviews:['PRIVATE']},
    {id:557,title:'Spider-Man',vote_average:0,viewer:'PRIVATE'},
  ],'movie');
  assert.equal(rated.score,8.2);
  assert.equal(rated.overview,'A signal in space.');
  assert.equal(missing.score,null);
  assert(!JSON.stringify([rated,missing]).includes('PRIVATE'));
});
