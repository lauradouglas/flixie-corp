import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import { act, createElement as h } from 'react';
let sequence=0;
async function fixture(guest=true, existing: number[] = []){
 const dom=new JSDOM('<div id="root"></div>',{url:'https://www.flixie.co.uk/picks/fictional-guide'});
 Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,HTMLInputElement:dom.window.HTMLInputElement,Event:dom.window.Event,IS_REACT_ACT_ENVIRONMENT:true});
 dom.window.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}} as unknown as MediaQueryList);
 dom.window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};dom.window.HTMLDialogElement.prototype.close=function(){this.open=false;};
 const file=resolve(`.impeccable/review/article-ui-${process.pid}-${sequence++}.mjs`);await mkdir(resolve('.impeccable/review'),{recursive:true});
 const result=await build({stdin:{contents:`export {ConnectedPickActions,PickCollectionEntry} from './src/editorial/PickFilmActions';export {SessionContext} from './src/web/auth';export {websiteAnalytics} from './src/websiteAnalytics';export {signupJourney} from './src/web/signupJourney';export {FlixieApi} from './src/web/api';`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,format:'esm',platform:'node',packages:'external',jsx:'automatic',loader:{'.css':'empty'},define:{'import.meta.env':'{}'}});
 await writeFile(file,result.outputFiles[0].text);const m=await import(pathToFileURL(file).href);
 const identity={uid:'fictional-reader',token:async()=> 'fixture'};
 const member={id:'fixture-member',externalId:identity.uid,username:'film_friend',firstName:'Sam',avatar:{},profileBadges:[],country:'GB',completedSetup:true};
 const calls:{path:string;body:Record<string,unknown>}[]=[];let fail=false, libraryReads=0;const watches:Record<string,object>={};const saves=new Set(existing);
 let pendingWrite: Promise<void> | undefined;
 const api=new m.FlixieApi('https://fixture.invalid',()=>identity,async(input:string,options:RequestInit)=>{
  const path=new URL(String(input)).pathname;
  if(options?.method==='POST'){
   const body=options.body?JSON.parse(String(options.body)):{};calls.push({path,body});
   if(pendingWrite)await pendingWrite;
   if (path === '/users/fixture-member/movies/watchlist') {
     assert.equal(new URL(input).search, '?receipt=true');
     const failedMovieIds = fail ? [348] : [];
     fail = false;
     const saved = body.movieIds.filter((id: number) => !failedMovieIds.includes(id)).map((movieId: number) => {
       saves.add(movieId);
       return {movieId, id: 'save-' + movieId, userId: member.id, removed: false};
     });
     return Response.json({saved, failedMovieIds});
   }
   if(fail){fail=false;return Response.json({error:'Fixture unavailable'},{status:503});}
   if(path==='/watch-requests/log-watch'){watches[`movie:${body.movieId}`]={watchedAt:null,notes:''};return Response.json({id:body.draftId});}
   saves.add(Number(path.split('/').at(-1)));return Response.json({});
  }
  if(path.includes('/picks/'))return Response.json({ratings:{},watches});
  assert.equal(new URL(input).search, '?membershipOnly=true');
  assert.equal(path, '/users/fixture-member/watchlists');
  libraryReads++;
  return Response.json({movieWatchlist: [...saves].map(movieId => ({movieId})), showWatchlist: [{showId: 329865}]});
 });
 const post={slug:'fictional-guide',title:'Films for a night in',films:[{id:'alien',movieId:348,title:'Alien',year:1979,posterPath:'',paragraphs:[],cue:'',source:''},{id:'arrival',movieId:329865,title:'Arrival',year:2016,posterPath:'',paragraphs:[],cue:'',source:''}]};
 let session={user:guest?null:member,identity:guest?null:identity,loading:false,error:'',api,local:false,signIn:async()=>{},join:async()=>{},provider:async()=>{throw {code:'auth/popup-closed-by-user'};},signOut:async()=>{},reset:async()=>{},reloadProfile:async()=>{}};
 const {createRoot}=await import('react-dom/client');const root=createRoot(dom.window.document.getElementById('root')!);
 const render=()=>root.render(h(m.SessionContext.Provider,{value:session},h(m.ConnectedPickActions,{slug:post.slug},h(m.PickCollectionEntry,{pick:post}))));
 const settle=async()=>act(async()=>{await new Promise(resolve=>setTimeout(resolve,15));});
 await act(async()=>render());await settle();
 async function click(text:string,scope='body'){
  const button=[...dom.window.document.querySelectorAll<HTMLButtonElement>(`${scope} button`)].find(b=>b.textContent?.trim()===text||b.getAttribute('aria-label')===text);
  assert(button,`Missing button ${text}`);assert(!button.disabled,`Disabled button ${text}`);await act(async()=>button.click());await settle();
 }
 return {dom,calls,click,runtime:m,get libraryReads(){return libraryReads;},fail:()=>{fail=true;},holdWrites:(gate:Promise<void>)=>{pendingWrite=gate;},signIn:async()=>{session={...session,user:member,identity};await act(async()=>render());await settle();},cleanup:async()=>{await act(async()=>root.unmount());dom.window.close();await unlink(file);},settle};
}
test('a watchlist-only collection confirms both bookmarks without reloading membership', async () => {
 const f=await fixture(false);try{
  await f.click('Choose titles from this post');
  await f.click('Select all');
  await f.click('Save 2 choices');
  assert.deepEqual(f.calls,[{path:'/users/fixture-member/movies/watchlist',body:{movieIds:[348,329865]}}]);
  assert.match(f.dom.window.document.querySelector('dialog')!.textContent!,/2 titles are now/);
  assert.equal(f.libraryReads,1);
 }finally{await f.cleanup();}
});
test('a partial save offers retry only after the other bookmark finishes and keeps it on retry', async () => {
  const f = await fixture(false);
  let release!: () => void;
  try {
    await f.click('Choose titles from this post');
    await f.click('Select all');
    f.fail();
    f.holdWrites(new Promise<void>(resolve => { release = resolve; }));
    await f.click('Save 2 choices');
    const dialog = f.dom.window.document.querySelector('dialog')!;
    assert.equal(f.calls.length, 1);
    assert.match(dialog.textContent!, /Saving your choices/);
    assert.doesNotMatch(dialog.textContent!, /unconfirmed|Retry/);
    await act(async () => release());
    assert.match(dialog.querySelector('[role="alert"]')!.textContent!, /1 saved.*Retry saves only the remaining choices/);
    assert.match(dialog.querySelector('[aria-label="Arrival"]')!.textContent!, /In your Watchlist/);
    await f.click('Save 1 choice');
    assert.deepEqual(f.calls.map(c => c.body.movieIds), [[348, 329865], [348]]);
    assert.equal(f.libraryReads, 1);
    assert.match(dialog.textContent!, /2 titles are now/);
  } finally { await f.cleanup(); }
});
test('article choices survive close and signup; confirmation writes only the selected film actions',async()=>{
 const f=await fixture();try{
  await f.click('Choose titles from this post');await f.click('Select all');await f.click('I’ve watched','section[aria-label="Alien"]');
  const select=f.dom.window.document.querySelector<HTMLSelectElement>('[aria-label="Rating for Alien"]')!;
  await act(async()=>{select.value='8';select.dispatchEvent(new f.dom.window.Event('change',{bubbles:true}));});
  await f.click('Close');assert.equal(f.calls.length,0);await f.click('Choose titles from this post');
  assert.equal(f.dom.window.document.querySelector<HTMLSelectElement>('[aria-label="Rating for Alien"]')?.value,'8');
  await f.click('Continue to signup');assert.match(f.dom.window.document.querySelector('dialog')!.textContent!,/2 titles selected/);
  const summary=f.dom.window.document.querySelector<HTMLElement>('[role=region][aria-label="Your selected titles"]')!;assert.equal(summary.tabIndex,0);summary.focus();assert.equal(f.dom.window.document.activeElement,summary);
  await f.click('Sign in with Google');assert.equal(f.calls.length,0);
  await f.click('Back to my choices');assert.equal(f.dom.window.document.querySelector<HTMLSelectElement>('[aria-label="Rating for Alien"]')?.value,'8');
  await f.click('Continue to signup');await f.signIn();assert.equal(f.calls.length,0,'authentication alone does not write');
  await f.click('Save 2 choices');assert.equal(f.calls.length,2);
  assert.equal(f.calls[0].path,'/watch-requests/log-watch');assert.equal(f.calls[0].body.rating,8);assert.equal(f.calls[0].body.watchedAt,null);
  assert.equal(f.calls[1].path,'/users/fixture-member/movies/watchlist');
  assert.deepEqual(f.calls[1].body,{movieIds:[329865]});
  assert.match(f.dom.window.document.querySelector('dialog')!.textContent!,/2 titles are now/);
 }finally{await f.cleanup();}
});
test('watch-only entry has no score; a failed save keeps choices and can retry',async()=>{
 const f=await fixture(false);try{
  const analytics=f.runtime.websiteAnalytics(), events:string[]=[];
  await analytics.choose('accepted');
  analytics.capture=(name:string)=>events.push(name);
  const journey=f.runtime.signupJourney();
  await act(async()=>{
    journey.beginAuth('email','signup');
    journey.profileCreated('fictional-reader');
    journey.profileReady('fictional-reader','fixture-member');
  });
  await f.click('Choose titles from this post');await f.click('I’ve watched','section[aria-label="Alien"]');f.fail();await f.click('Save 1 choice');
  assert.equal(f.dom.window.document.querySelector('[role="alert"]')!.textContent!,'Flixie could not complete that request. Please try again. Retry saves only the remaining choices.');
  assert.equal(f.calls[0].body.rating,null);assert.equal(f.calls[0].body.watchedAt,null);
  assert(!events.includes('website_first_film_logged'));
  await f.click('Save 1 choice');assert.deepEqual(f.calls[1].body,f.calls[0].body);
  assert.equal(events.filter(name=>name==='website_first_film_logged').length,1);
  assert.match(f.dom.window.document.querySelector('dialog')!.textContent!,/1 title is now/);
 }finally{await f.cleanup();}
});

test('Select all keeps existing films and still adds a film sharing a saved TV ID', async () => {
  const f = await fixture(false, [348]);
  try {
    await f.click('Choose titles from this post');
    await f.click('Select all');
    await f.click('Save 2 choices');
    assert.deepEqual(f.calls, [{path: '/users/fixture-member/movies/watchlist', body: {movieIds: [329865]}}]);
    assert.match(f.dom.window.document.querySelector('dialog')!.textContent!, /2 titles are now/);
    assert.equal(f.libraryReads, 1);
  } finally { await f.cleanup(); }
});
