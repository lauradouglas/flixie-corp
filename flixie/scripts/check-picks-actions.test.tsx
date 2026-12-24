import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdir,writeFile,unlink} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {JSDOM} from 'jsdom';
import {act,createElement as h} from 'react';

let sequence=0;
async function fixture(guest=false,kind:'movie'|'show'='movie', options: {otherSaved?: boolean; failReadOnce?: boolean} = {}){
  const dom=new JSDOM('<div id="root"></div>',{url:'https://www.flixie.co.uk/picks/films-that-hit-differently-the-second-time#pick-film-arrival'});
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,HTMLInputElement:dom.window.HTMLInputElement,Event:dom.window.Event,IS_REACT_ACT_ENVIRONMENT:true});
  dom.window.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}} as unknown as MediaQueryList);
  dom.window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  dom.window.HTMLDialogElement.prototype.close=function(){this.open=false;};
  const file=resolve(`.impeccable/review/picks-action-test-${process.pid}-${sequence++}.mjs`);
  await mkdir(resolve('.impeccable/review'),{recursive:true});
  const bundled=await build({stdin:{contents:`export {ConnectedPickActions,PickFilmActions} from './src/editorial/PickFilmActions';export {SessionContext} from './src/web/auth';export {FlixieApi} from './src/web/api';export {flixiePicks} from './src/editorial/flixiePicks';`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,format:'esm',platform:'node',packages:'external',jsx:'automatic',loader:{'.css':'empty'},define:{'import.meta.env':'{}'}});
  await writeFile(file,bundled.outputFiles[0].text);
  const m=await import(pathToFileURL(file).href);
  const {otherSaved, failReadOnce} = options;
  let reads=0, saved=false, fail=false, deferred: null | (()=>void)=null, hold=false;
  const calls:{url:string;body:Record<string,unknown>}[]=[];
  const identity={uid:'fictional-picks',token:async()=> 'fixture-token'};
  const api=new m.FlixieApi('https://api.example.invalid',()=>identity,async(url:string,options:RequestInit)=>{
    if(String(url).endsWith('/user/rating'))return new Response('null',{headers:{'content-type':'application/json'}});
    if(options?.method==='POST'||options?.method==='DELETE'){
      calls.push({url:String(url),body:options.body?JSON.parse(String(options.body)):{method:options.method}});
      if(hold)await new Promise<void>(resolve=>{deferred=resolve;});
      if(fail)return new Response(JSON.stringify({error:'Fixture save unavailable'}),{status:400,headers:{'content-type':'application/json'}});
      saved=options.method==='POST';
      return new Response(JSON.stringify({id:'fixture-save'}),{headers:{'content-type':'application/json'}});
    }
    const path = new URL(url);
    if (!path.pathname.endsWith('/watchlists')) throw Error('Unexpected read ' + path.pathname);
    assert.equal(path.search, '?membershipOnly=true');
    reads++;
    if (failReadOnce && reads === 1) return Response.json({movieWatchlist: []});
    return Response.json({
      movieWatchlist: (kind === 'movie' ? saved : otherSaved) ? [{movieId: 329865}] : [],
      showWatchlist: (kind === 'show' ? saved : otherSaved) ? [{showId: 329865}] : [],
    });
  });
  const member={id:'fictional-reader',externalId:identity.uid,username:'Reader',firstName:'Reader',avatar:{},profileBadges:[],country:'GB',completedSetup:true};
  let session={user:guest?null:member,identity:guest?null:identity,loading:false,error:'',api,local:true,signIn:async()=>{},join:async()=>{},provider:async()=>{},signOut:async()=>{},reset:async()=>{},reloadProfile:async()=>{}};
  const {createRoot}=await import('react-dom/client'); const root=createRoot(dom.window.document.getElementById('root')!);
  const render=async()=>act(async()=>{root.render(h(m.SessionContext.Provider,{value:session},h(m.ConnectedPickActions,null,h(m.PickFilmActions,{film:kind==='show'?{...m.flixiePicks[0].films[0],title:'Arrival TV fixture',mediaKind:'show',mediaId:329865}:m.flixiePicks[0].films[0],returnTo:'/picks/films-that-hit-differently-the-second-time#pick-film-arrival'}))));});
  await render();
  return {dom,calls,render,get reads(){return reads;},setFail:(value:boolean)=>{fail=value;},hold:()=>{hold=true;},release:()=>deferred?.(),replace:async()=>{session={...session,user:{...member,id:'fictional-other'}};await render();},signIn:async()=>{session={...session,user:member,identity};await render();},click:async(label:string)=>act(async()=>{const button=[...dom.window.document.querySelectorAll<HTMLButtonElement>('button')].find(b=>b.getAttribute('aria-label')===label||b.textContent===label);assert(button,`Missing ${label}`);button.click();}),cleanup:async()=>{await act(async()=>root.unmount());dom.window.close();await unlink(file);}};
}

test('article Watchlist saves and removes the correct film without navigating away',async()=>{
  const f=await fixture();try{
    await f.click('Save Arrival to Watchlist');
    assert.equal(f.calls.length,1);assert.match(f.calls[0].url,/\/movie\/watchlist\/329865$/);
    assert(f.dom.window.document.querySelector('[aria-pressed=true]'));
    await f.click('Remove Arrival from Watchlist');assert.equal(f.calls.length,2);
    assert.equal(f.calls[1].body.method,'DELETE');
    assert(f.dom.window.document.querySelector('[aria-label="Save Arrival to Watchlist"]'));
    assert.equal(f.reads,1,'a save and removal must reuse the initial watchlist');
    assert.equal(f.dom.window.location.hash,'#pick-film-arrival');
  }finally{await f.cleanup();}
});
test('failed article saves remain retryable and do not show a saved state',async()=>{
  const f=await fixture();try{f.setFail(true);await f.click('Save Arrival to Watchlist');assert(!f.dom.window.document.querySelector('[aria-pressed=true]'));assert.match(f.dom.window.document.querySelector('[role=status]')!.textContent!,/Fixture save unavailable/);f.setFail(false);await f.click('Save Arrival to Watchlist');assert(f.dom.window.document.querySelector('[aria-pressed=true]'));}finally{await f.cleanup();}
});
test('pending saves block duplicate taps and old account results cannot show in another account',async()=>{
  const f=await fixture();try{f.hold();await f.click('Save Arrival to Watchlist');await f.click('Save Arrival to Watchlist');assert.equal(f.calls.length,1);await f.replace();await act(async()=>f.release());assert(!f.dom.window.document.querySelector('[role=status]'));}finally{await f.cleanup();}
});
test('guest save asks for sign-in and resumes only the chosen save in the article',async()=>{
  const f=await fixture(true);try{await f.click('Save Arrival to Watchlist');assert.equal(f.calls.length,0);assert.match(f.dom.window.document.querySelector('dialog')!.textContent!,/Save Arrival for later/);await f.signIn();assert.equal(f.calls.length,1);assert.match(f.calls[0].url,/\/movie\/watchlist\/329865$/);assert(!f.dom.window.document.querySelector('dialog'));}finally{await f.cleanup();}
});
test('Rate and review opens the existing form in the article; changing accounts discards its draft',async()=>{
  const f=await fixture();try{await f.click('Rate and review Arrival');assert.match(f.dom.window.document.querySelector('dialog')!.textContent!,/Your take on Arrival/);assert(f.dom.window.document.querySelector('#fx-review-body'));assert.equal(f.calls.length,0);await f.replace();assert(!f.dom.window.document.querySelector('dialog'));assert.equal(f.dom.window.location.hash,'#pick-film-arrival');}finally{await f.cleanup();}
});


test('TV article actions keep show identity for Watchlist, rating and review',async()=>{
 const f=await fixture(false,'show');try{
  await f.click('Save Arrival TV fixture to Watchlist');
  assert.match(f.calls[0].url,/\/show\/watchlist\/329865$/);
  assert(f.dom.window.document.querySelector('[aria-pressed=true]'));
  await f.click('Rate and review Arrival TV fixture');
  await act(async()=>{await new Promise(resolve=>setTimeout(resolve,20));});
  const doc=f.dom.window.document;
  await act(async()=>{(doc.querySelector('[aria-label="Rate 9 out of 10"]') as HTMLInputElement).click();});
  await f.click('Yes');
  for(const [selector,value,prototype] of [
   ['.fx-watch-review input','A fictional show review',f.dom.window.HTMLInputElement.prototype],
   ['.fx-watch-review textarea','TV thoughts from the article.',f.dom.window.HTMLTextAreaElement.prototype],
  ] as const){await act(async()=>{const input=doc.querySelector(selector)!;Object.getOwnPropertyDescriptor(prototype,'value')!.set!.call(input,value);input.dispatchEvent(new f.dom.window.Event('input',{bubbles:true}));});}
  await f.click('Save rating & review');
  assert.match(f.calls[1].url,/\/shows\/329865\/add\/rating$/);
  assert.equal(f.calls[1].body.rating,9);
  assert.match(f.calls[2].url,/\/users\/add\/SHOW\/review$/);
  assert.deepEqual(f.calls[2].body.review,{title:'A fictional show review',body:'TV thoughts from the article.',rating:9,recommended:true,containsSpoilers:false,userId:'fictional-reader',mediaId:329865,language:'en'});
  assert.equal(doc.querySelector('[role=dialog]'),null);
 }finally{await f.cleanup();}
});

test('a saved show never selects the bookmark for a film with the same ID, or vice versa', async () => {
  for (const kind of ['movie', 'show'] as const) {
    const f = await fixture(false, kind, {otherSaved: true});
    try {
      const title = kind === 'show' ? 'Arrival TV fixture' : 'Arrival';
      await f.click('Save ' + title + ' to Watchlist');
      assert(f.calls[0].url.endsWith('/' + kind + '/watchlist/329865'));
      assert.equal(f.calls[0].body.method, 'POST');
      assert(f.dom.window.document.querySelector('[aria-pressed=true]'));
      assert.equal(f.reads, 1);
    } finally { await f.cleanup(); }
  }
});

test('incomplete membership disables bookmarks until the member retries', async () => {
  const f = await fixture(false, 'movie', {failReadOnce: true});
  try {
    const bookmark = () => f.dom.window.document.querySelector<HTMLButtonElement>('[aria-label="Save Arrival to Watchlist"]')!;
    assert.match(f.dom.window.document.querySelector('[role=alert]')!.textContent!, /Watchlist couldn’t be loaded/);
    assert(bookmark().disabled);
    await f.click('Save Arrival to Watchlist');
    assert.equal(f.calls.length, 0);
    await f.click('Try again');
    assert(!bookmark().disabled);
    await f.click('Save Arrival to Watchlist');
    assert.equal(f.calls.length, 1);
    assert.equal(f.reads, 2);
  } finally { await f.cleanup(); }
});
