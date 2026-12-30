import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import { act, createElement as h } from 'react';
import { SignupJourney, pendingFilm } from '../src/web/signupJourney';
import { film } from '../src/web/models';
import { WebsiteAnalytics, websiteAnalyticsConfig } from '../src/websiteAnalytics';

const selected = film({id:348,title:'Alien',posterPath:'/vfrQk5IPloGg1v9Rzbh2Eg3VGyM.jpg',releaseDate:'1979-05-25'});
const storage = () => {
  const values = new Map<string,string>();
  return { values, getItem:(key:string)=>values.get(key)??null, setItem:(key:string,value:string)=>{values.set(key,value);}, removeItem:(key:string)=>{values.delete(key);} };
};
test('selection survives reload and interrupted saving; failure, expiry, unsafe storage and owner changes stay bounded', () => {
  const data=storage(); let now=1000;
  const journey=new SignupJourney(data,()=>now,()=>{});
  journey.select(selected,'movie_detail','/movies/348');
  const chosen=journey.claim('fictional:one')!;
  assert.equal(journey.claim('fictional:one'),null,'Only one save can claim the selection');
  const restored=new SignupJourney(data,()=>now,()=>{});
  assert.equal(pendingFilm(restored.getSnapshot().pending!).id,348);
  assert.equal(restored.getSnapshot().pending!.phase,'ready');
  restored.claim('fictional:one'); restored.failed(chosen.id,'fictional:one');
  assert.equal(restored.getSnapshot().pending!.phase,'failed');
  assert.equal(restored.claim('fictional:one'),null,'Failures require an explicit retry');
  restored.retry(); assert(restored.claim('fictional:one'));
  restored.identityChanged('someone-else');
  assert.equal(restored.getSnapshot().pending,null);
  restored.select(selected,'movie_detail','https://outside.invalid/');
  assert.equal(restored.getSnapshot().pending!.returnTo,'/app');
  now+=2*60*60*1000+1;
  assert.equal(new SignupJourney(data,()=>now,()=>{}).getSnapshot().pending,null);
  data.setItem('flixie_signup_journey_v1','{broken');
  assert.equal(new SignupJourney(data,()=>now,()=>{}).getSnapshot().pending,null);
  const denied={getItem(){throw Error('Denied');},setItem(){throw Error('Denied');},removeItem(){}};
  const memory=new SignupJourney(denied,()=>now,()=>{});
  memory.select(selected,'movie_detail','/movies/348');
  assert.equal(memory.getSnapshot().pending!.film.id,348);
});

test('confirmed signup, returning sign-in and first successful save have distinct, deduplicated, content-free events',()=>{
  const events:{event:string;properties:unknown}[]=[];
  const journey=new SignupJourney(storage(),()=>1000,(event,properties)=>events.push({event,properties}),()=>true);
  journey.select(selected,'movie_detail','/movies/348');
  journey.beginAuth('google','signup'); journey.beginAuth('google','signup');
  journey.profileCreated('fictional'); journey.profileReady('fictional','one'); journey.profileReady('fictional','one');
  const pending=journey.claim('fictional:one')!;
  journey.failed(pending.id,'fictional:one');
  assert(!events.some(row=>row.event==='website_first_action_completed'));
  journey.retry(); journey.claim('fictional:one'); journey.saved(pending.id,'fictional:one'); journey.saved(pending.id,'fictional:one');
  assert.equal(events.filter(row=>row.event==='website_signup_started').length,1);
  assert.equal(events.filter(row=>row.event==='website_signup_completed').length,1);
  assert.equal(events.filter(row=>row.event==='website_first_action_completed').length,1);
  journey.beginAuth('apple','signup'); journey.profileReady('fictional','one');
  assert.equal(events.at(-1)!.event,'website_signin_completed','Existing provider accounts are not new signups');
  assert(!/Alien|348|fictional|poster|email|password|username/.test(JSON.stringify(events)));
});

test('conversion tracking honours consent before SDK readiness and strips unapproved values',async()=>{
  const data=storage(), events:{name:string;properties:unknown}[]=[];
  let ready!:(sdk:never)=>void;
  const sdk={init(){},capture(name:string,properties:unknown){events.push({name,properties});},opt_in_capturing(){},opt_out_capturing(){}};
  const analytics=new WebsiteAnalytics(data,{pathname:'/movies/348',search:''},()=>new Promise(resolve=>{ready=resolve;}),true);
  analytics.capture('website_signup_completed',{entry_point:'movie_detail'});
  const accepted=analytics.choose('accepted');
  analytics.capture('website_signup_completed',{entry_point:'movie_detail',auth_method:'email'});
  ready(sdk as never); await accepted; await Promise.resolve();
  assert.equal(events.filter(row=>row.name==='website_signup_completed').length,1);
  assert.deepEqual(events.find(row=>row.name==='website_signup_completed')!.properties,{page:'movie_detail',entry_point:'movie_detail',auth_method:'email',signup_platform:'web'});
  await analytics.choose('declined'); analytics.capture('website_signup_completed');
  assert.equal(events.filter(row=>row.name==='website_signup_completed').length,1);
  const filter=websiteAnalyticsConfig.before_send as (event:unknown)=>{properties:object};
  assert.deepEqual(filter({event:'website_signup_completed',properties:{entry_point:'PRIVATE',auth_method:'email',email:'PRIVATE',title:'Alien',id:348}}).properties,{auth_method:'email'});
});

const firebaseBoundary=`
export const control={calls:[],listeners:new Set(),providerError:null};
const auth={currentUser:null};
export const getAuth=()=>auth;
export function onIdTokenChanged(_,listener){control.listeners.add(listener);queueMicrotask(()=>listener(auth.currentUser));return()=>control.listeners.delete(listener);}
export const browserLocalPersistence={}; export const setPersistence=async()=>{};export const connectAuthEmulator=()=>{};
export class OAuthProvider{constructor(id){this.providerId=id;}} export const EmailAuthProvider = { credential: () => { throw Error('Unexpected account action'); } };
export async function reauthenticateWithCredential(){throw Error('Unexpected account action');}
export const reauthenticateWithPopup = reauthenticateWithCredential, updatePassword = reauthenticateWithCredential;
export class GoogleAuthProvider{providerId='google.com';}
function complete(){const user={uid:'fictional-signup',email:'fixture@example.invalid',getIdToken:async()=> 'fictional-token'};auth.currentUser=user;control.listeners.forEach(fn=>fn(user));return {user};}
control.restore=()=>complete();
export const signInWithEmailAndPassword=async()=>{control.calls.push('email-sign-in');return complete();};
export const createUserWithEmailAndPassword=async()=>{control.calls.push('email-create');return complete();};
export const signInWithPopup=async(_,provider)=>{control.calls.push(provider.providerId);if(control.providerError)throw control.providerError;return complete();};
export const signOut=async()=>{auth.currentUser=null;control.listeners.forEach(fn=>fn(null));}; export const sendPasswordResetEmail=async()=>{};
`;
let sequence=0;
async function fixture(options:{log?:boolean;existing?:boolean;alreadySaved?:boolean;choice?:'accepted'|'declined';stored?:string;failSave?:boolean;failProfileOnce?:boolean;holdSave?:boolean;saveLink?:boolean;withStreaming?:boolean;regionalSignup?:boolean}={}) {
  const regionalSignup = options.regionalSignup ?? true;
  const env = regionalSignup ? { PROD: true, VITE_REGIONAL_SIGNUP: 'true' } : { PROD: true };
  const catalogueRequests: string[] = [];
  const dom=new JSDOM('<div id="root"></div>',{url:options.saveLink?'https://www.flixie.co.uk/app/join?save=movie:348&next=%2Fmovies%2F348':'https://www.flixie.co.uk/picks/films-that-hit-differently-the-second-time#pick-film-alien'});
  dom.window.localStorage.setItem('flixie_website_analytics_v3',options.choice??'accepted');
  Object.defineProperty(dom.window.navigator, 'language', { value: 'en-CA' });
  if(options.stored)dom.window.sessionStorage.setItem('flixie_signup_journey_v1',options.stored);
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,HTMLInputElement:dom.window.HTMLInputElement,Event:dom.window.Event,IS_REACT_ACT_ENVIRONMENT:true});
  dom.window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  dom.window.HTMLDialogElement.prototype.close=function(){this.open=false;};
  const originalFetch=globalThis.fetch;
  let releaseSave:(()=>void)|undefined;
  let member=Boolean(options.existing), saved=Boolean(options.alreadySaved), failSave=Boolean(options.failSave), profileWrites=0, saves=0, failProfile=Boolean(options.failProfileOnce);
  const profile={id:'fictional-member',externalId:'fictional-signup',username:'film_friend',firstName:'Sam'};
  globalThis.fetch=async(url,init)=>{
    const path=new URL(String(url)).pathname;
    const response=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}});
    if(path==='/movies/id/348')return response(selected);
    if (path === '/utils/countries' || path.startsWith('/utils/streaming-providers/')) catalogueRequests.push(path);
    if(path==='/utils/countries')return response([{id:2,abbreviation:'CA',name:'Canada'}]);
    if(path==='/utils/streaming-providers/2')return response({
      countryId:2,region:'CA',watchProviders:[{id:230,providerName:'Crave'}]
    });
    if(path.includes('/users/external-id/')){if(member&&failProfile){failProfile=false;return response({error:'Fictional profile read failed'},503);}return response(member?profile:{},member?200:404);}
    if(path==='/users/'&&init?.method==='POST'){
      const body = JSON.parse(String(init.body));
      assert.equal(body.signupPlatform,'web');
      assert.equal('intent' in body,false,'analytics intent stays out of the new account');
      if (regionalSignup) assert.equal(body.countryId,2);
      else assert.equal('countryId' in body, false);
      assert.deepEqual(body.watchProviderIds,options.withStreaming ? [230] : undefined);
      profileWrites++;member=true;return response(profile);
    }
    if (path.endsWith('/watchlists')) {
      assert.equal(new URL(String(url)).search, '?membershipOnly=true');
      return response({movieWatchlist: saved ? [{movieId: 348}] : [], showWatchlist: []});
    }
    if(path.endsWith('/movie/watchlist/348')&&init?.method==='POST'){saves++;if(options.holdSave)await new Promise<void>(resolve=>{releaseSave=resolve;});if(failSave)return response({error:'Fictional failure'},503);saved=true;return response({id:'fictional-save'});}
    throw Error(`Unexpected fixture request: ${path}`);
  };
  const file=resolve(`.impeccable/review/signup-journey-${process.pid}-${sequence++}.mjs`);
  await mkdir(resolve('.impeccable/review'),{recursive:true});
  const bundled=await build({stdin:{contents:`export {AuthProvider} from './src/web/auth';export {default as AuthForm} from './src/web/AuthForm';export {ConnectedPickActions,PickFilmActions} from './src/editorial/PickFilmActions';export {signupJourney} from './src/web/signupJourney';export {useSaveLink} from './src/web/SignupContinuation';export {websiteAnalytics} from './src/websiteAnalytics';export {control} from 'firebase/auth';export {analyticsControl} from 'posthog-js';`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,format:'esm',platform:'node',packages:'external',jsx:'automatic',loader:{'.css':'empty'},define:{'import.meta.env':JSON.stringify(env)},plugins:[{name:'fictional-boundaries',setup(plugin){
    plugin.onResolve({filter:/^(firebase\/(auth|app)|posthog-js)$/},args=>({path:args.path,namespace:'fixture'}));
    plugin.onLoad({filter:/.*/,namespace:'fixture'},args=>({loader:'js',contents:args.path==='firebase/auth'?firebaseBoundary:args.path==='firebase/app'?`export const getApps=()=>[{name:'flixie-web'}];export const initializeApp=()=>({});export const getApp=()=>({});`:`export const analyticsControl={events:[]};export default {init(){},opt_in_capturing(){},opt_out_capturing(){},capture(event,properties){analyticsControl.events.push({event,properties});}};`}));
  }}]});
  await writeFile(file,bundled.outputFiles[0].text);const runtime=await import(pathToFileURL(file).href);
  const {createRoot}=await import('react-dom/client');const root=createRoot(dom.window.document.getElementById('root')!);
  await runtime.websiteAnalytics().start('pickReader');
  function LinkRestore(){const result=runtime.useSaveLink('join');return h('p',null,result.ready?'Film resolved':result.error||'Loading selected film');}
  if (options.log) {
    runtime.signupJourney().entry('movie_detail','log');
    await act(async()=>root.render(h(runtime.AuthProvider,null,
      h(runtime.AuthForm,{initialJoin:true,filmContext:selected,intent:'log',onComplete(){}}))));
  } else await act(async()=>root.render(h(runtime.AuthProvider,null,options.saveLink?h(LinkRestore):null,h(runtime.ConnectedPickActions,null,h(runtime.PickFilmActions,{film:{id:'alien',movieId:348,title:'Alien',year:1979,posterPath:selected.posterPath,paragraphs:[],cue:'',source:''},returnTo:'/picks/films-that-hit-differently-the-second-time#pick-film-alien'})))));
  const click=async(label:string)=>act(async()=>{const button=[...dom.window.document.querySelectorAll<HTMLButtonElement>('button')].find(button=>button.textContent?.trim()===label||button.getAttribute('aria-label')===label);assert(button,`Missing button: ${label}`);button.click();});
  const type=async(id:string,value:string)=>act(async()=>{const input=dom.window.document.getElementById(id)!;Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype,'value')!.set!.call(input,value);input.dispatchEvent(new dom.window.Event('input',{bubbles:true}));});
  return {dom,runtime,click,type,catalogueRequests,saves:()=>saves,releaseSave:()=>releaseSave?.(),profileWrites:()=>profileWrites,saved:()=>saved,setFail:(value:boolean)=>{failSave=value;},submit:()=>act(async()=>{dom.window.document.querySelector('form')!.dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}));}),async close(){await act(async()=>root.unmount());dom.window.close();globalThis.fetch=originalFetch;await unlink(file);}};
}

test('cancel and reload retain the chosen film; email signup saves it once and tracks confirmed outcomes',async()=>{
  const first=await fixture();let stored:string;
  try {
    await first.click('Save Alien to Watchlist');
    assert.match(first.dom.window.document.querySelector('dialog')!.textContent!,/Keep Alien for later/);
    await first.click('Already have an account? Sign in');
    assert.match(first.dom.window.document.querySelector('dialog')!.textContent!,/Alien/);
    await first.click('Close');
    assert.match(first.dom.window.document.body.textContent!,/Alien is still selected/);
    stored=first.dom.window.sessionStorage.getItem('flixie_signup_journey_v1')!;
  } finally {await first.close();}
  const next=await fixture({stored});
  try {
    await next.click('Continue to save');
    await next.type('fx-first-name','Sam');await next.type('fx-username','film_friend');await next.type('fx-email','fixture@example.invalid');await next.type('fx-password','FictionalOnly1!');
    const terms=next.dom.window.document.querySelectorAll<HTMLInputElement>('input[type=checkbox]')[1];assert.equal(terms.checked,false);
    await act(async()=>terms.click());await next.submit();
    assert.equal(next.profileWrites(),1);assert.equal(next.saves(),1);assert(next.saved());
    assert.equal(next.dom.window.document.querySelector('dialog'),null);
    assert(next.dom.window.document.querySelector('button[aria-pressed=true]'));
    const events=next.runtime.analyticsControl.events;
    for(const name of ['website_signup_started','website_signup_completed','website_intent_completed','website_first_action_completed'])assert.equal(events.filter((event:{event:string})=>event.event===name).length,1,name);
    assert(!JSON.stringify(events).includes('Alien'));assert(!JSON.stringify(events).includes('fictional-signup'));assert(!JSON.stringify(events).includes('fixture@example.invalid'));
  } finally {await next.close();}
});

test('production signup saves the pending film without regional fields or catalogue requests by default', async () => {
  const f = await fixture({regionalSignup: false});
  try {
    await f.click('Save Alien to Watchlist');
    assert.equal(f.dom.window.document.querySelector('.fx-signup-watching'), null);
    await f.type('fx-first-name', 'Sam');
    await f.type('fx-username', 'film_friend');
    await f.type('fx-email', 'fixture@example.invalid');
    await f.type('fx-password', 'FictionalOnly1!');
    await act(async () => f.dom.window.document.querySelectorAll<HTMLInputElement>('input[type=checkbox]')[1].click());
    await f.submit();
    assert.equal(f.profileWrites(), 1);
    assert.equal(f.saves(), 1);
    assert.deepEqual(f.catalogueRequests, []);
  } finally { await f.close(); }
});

for (const method of ['email','google','apple']) {
  test(`Log & rate signup through ${method} keeps its intent through profile creation`, async () => {
    const f=await fixture({log:true});
    try {
      if (method==='email') {
        await f.click('Continue with email');
        await f.type('fx-email','fixture@example.invalid');
        await f.type('fx-password','FictionalOnly1!');
      } else await f.click(method==='apple'?'Sign in with Apple':'Sign in with Google');
      await f.type('fx-first-name','Sam');
      await f.type('fx-username','film_friend');
      await act(async()=>f.dom.window.document.querySelector<HTMLInputElement>('input[type=checkbox][required]')!.click());
      await f.submit();
      const signup=f.runtime.analyticsControl.events.filter((row:{event:string})=>row.event.startsWith('website_signup_'));
      assert.deepEqual(signup.map((row:{event:string})=>row.event),['website_signup_viewed','website_signup_started','website_signup_completed']);
      for (const {properties} of signup) {
        assert.equal(properties.entry_point,'movie_detail');
        assert.equal(properties.intent,'log');
      }
      assert.equal(signup.at(-1).properties.auth_method,method);
      assert.equal(f.profileWrites(),1);
      assert.equal(f.saves(),0);
      assert(!f.runtime.analyticsControl.events.some((row:{event:string})=>row.event==='website_first_film_logged'));
    } finally { await f.close(); }
  });
}

test('a guest save already on the returning account completes without another write', async () => {
  const f = await fixture({existing: true, alreadySaved: true});
  try {
    await f.click('Save Alien to Watchlist');
    await f.click('Sign in with Google');
    assert.equal(f.saves(), 0);
    assert(!f.runtime.signupJourney().getSnapshot().pending);
    assert(f.dom.window.document.querySelector('[aria-label="Remove Alien from Watchlist"]'));
    assert.match(f.dom.window.document.body.textContent!, /Alien is already in Watchlist/);
  } finally { await f.close(); }
});

test('returning provider sign-in preserves the film after cancellation; failed saving retries without another sign-in',async()=>{
  const f=await fixture({existing:true,failSave:true});
  try {
    await f.click('Save Alien to Watchlist');
    f.runtime.control.providerError={code:'auth/popup-closed-by-user'};
    await f.click('Sign in with Apple');assert.match(f.dom.window.document.body.textContent!,/Sign-in was closed/);
    assert.equal(f.runtime.signupJourney().getSnapshot().pending.film.id,348);
    f.runtime.control.providerError=null;
    await f.click('Sign in with Google');
    assert.equal(f.profileWrites(),0);assert.equal(f.saves(),1);assert.equal(f.saved(),false);
    assert.match(f.dom.window.document.body.textContent!,/Your account is ready. Try saving again/);
    const events=f.runtime.analyticsControl.events;
    assert.equal(events.filter((row:{event:string})=>row.event==='website_signup_completed').length,0);
    assert.equal(events.filter((row:{event:string})=>row.event==='website_signin_completed').length,1);
    assert.equal(events.filter((row:{event:string})=>row.event==='website_intent_completed').length,0);
    f.setFail(false);await f.click('Retry save');
    assert.equal(f.saves(),2);assert.equal(f.runtime.control.calls.length,2);assert(f.saved());
    assert.equal(events.filter((row:{event:string})=>row.event==='website_intent_completed').length,1);
  } finally {await f.close();}
});

test('email sign-in completes the selected save when analytics is declined',async()=>{
  const f=await fixture({existing:true,choice:'declined'});
  try {
    await f.click('Save Alien to Watchlist');await f.click('Already have an account? Sign in');
    await f.type('fx-email','fixture@example.invalid');await f.type('fx-password','FictionalOnly1!');await f.submit();
    assert.equal(f.saves(),1);assert.equal(f.profileWrites(),0);assert(f.saved());
    assert.deepEqual(f.runtime.analyticsControl.events,[]);
  } finally {await f.close();}
});

for (const method of ['email', 'google', 'apple'] as const) {
  test(`${method} website signup includes web platform with optional analytics declined`, async () => {
    const f = await fixture({choice:'declined', withStreaming:true});
    try {
      await f.click('Save Alien to Watchlist');
      if (method !== 'email') await f.click(`Sign in with ${method === 'apple' ? 'Apple' : 'Google'}`);
      await f.type('fx-first-name','Casey'); await f.type('fx-username','casey_fixture');
      if (method === 'email') {
        await f.type('fx-email','casey@example.invalid'); await f.type('fx-password','FictionalOnly1!');
      }
      const terms = f.dom.window.document.querySelectorAll<HTMLInputElement>('input[type=checkbox]')[1];
      await act(async () => terms.click());
      await f.click('Choose streaming services (optional)');
      const service = f.dom.window.document.querySelector<HTMLInputElement>('.fx-signup-services input')!;
      await act(async () => service.click());
      await f.submit();
      assert.equal(f.profileWrites(),1);
      assert.equal(f.saves(),1);
      assert.deepEqual(f.runtime.analyticsControl.events,[]);
      assert.equal(f.runtime.websiteAnalytics().choice,'declined');
    } finally { await f.close(); }
  });
}


test('confirmed account creation survives a failed profile read without creating another profile on retry',async()=>{
  const f=await fixture({failProfileOnce:true});
  try {
    await f.click('Save Alien to Watchlist');
    await f.type('fx-first-name','Sam');await f.type('fx-username','film_friend');await f.type('fx-email','fixture@example.invalid');await f.type('fx-password','FictionalOnly1!');
    await act(async()=>f.dom.window.document.querySelectorAll<HTMLInputElement>('input[type=checkbox]')[1].click());
    await f.submit();
    assert.equal(f.profileWrites(),1);assert.equal(f.saves(),0);
    assert.equal(f.runtime.signupJourney().getSnapshot().pending.film.id,348);
    if(f.dom.window.document.querySelector('form'))await f.submit();else await f.click('Try again');
    assert.equal(f.profileWrites(),1);assert.equal(f.saves(),1);assert(f.saved());
    assert.equal(f.runtime.analyticsControl.events.filter((row:{event:string})=>row.event==='website_signup_completed').length,1);
    assert.equal(f.runtime.analyticsControl.events.filter((row:{event:string})=>row.event==='website_first_action_completed').length,1);
  } finally {await f.close();}
});


test('pending continuation disables repeat save and clear actions until the captured save finishes',async()=>{
  const f=await fixture({existing:true,holdSave:true});
  try {
    await f.click('Save Alien to Watchlist');await f.click('Sign in with Google');
    assert.equal(f.saves(),1);
    const save=f.dom.window.document.querySelector<HTMLButtonElement>('button[aria-label="Save Alien to Watchlist"]')!;
    assert.equal(save.disabled,true);
    await act(async()=>save.click());assert.equal(f.saves(),1);
    const clear=[...f.dom.window.document.querySelectorAll('button')].find(button=>button.textContent==='Clear selection')!;
    assert.equal(clear.disabled,true);
    await act(async()=>f.releaseSave());assert(f.saved());
    assert.equal(f.saves(),1);assert(f.dom.window.document.querySelector('button[aria-pressed=true]'));
  } finally {await f.close();}
});


test('a public save link resolves the real film but never silently saves for a restored member',async()=>{
  const f=await fixture({existing:true,saveLink:true});
  try {
    assert.equal(f.runtime.signupJourney().getSnapshot().pending.film.title,'Alien');
    assert.equal(f.runtime.signupJourney().getSnapshot().pending.requiresConfirmation,true);
    await act(async()=>f.runtime.control.restore());
    assert.equal(f.saves(),0);assert.equal(f.profileWrites(),0);
    assert.match(f.dom.window.document.body.textContent!,/Alien is still selected/);
    await f.click('Continue to save');
    assert.equal(f.saves(),1);assert(f.saved());
    assert.equal(f.runtime.analyticsControl.events.filter((row:{event:string})=>row.event==='website_signup_completed'||row.event==='website_signin_completed').length,0,'Passive restoration is not a new authentication');
  } finally {await f.close();}
});


test('optional first-save measurement state is absent with consent off and cleared on revocation',()=>{
  let allowed=false;
  const data=storage(),journey=new SignupJourney(data,()=>1000,()=>{},()=>allowed);
  journey.beginAuth('email','signup');journey.profileCreated('fictional');journey.profileReady('fictional','one');
  assert.equal(journey.getSnapshot().firstSave,null);
  allowed=true;
  journey.beginAuth('email','signup');journey.profileCreated('fictional');journey.profileReady('fictional','one');
  assert(journey.getSnapshot().firstSave);
  allowed=false;journey.stopMeasuring();assert.equal(journey.getSnapshot().firstSave,null);
  assert.equal(new SignupJourney(data,()=>1000,()=>{},()=>false).getSnapshot().firstSave,null);
});

test('analytics banner saves either choice and can be reopened from the member sidebar or guest footer', async () => {
  const {default: WebsiteAnalyticsChoice} = await import('../src/components/WebsiteAnalyticsChoice');
  const dom = new JSDOM('<div id="sidebar"></div><div id="root"></div>', {url:'https://www.flixie.co.uk/shows/1399'});
  const {document, localStorage} = dom.window;
  Object.assign(globalThis, {window:dom.window, document, Element:dom.window.Element, IS_REACT_ACT_ENVIRONMENT:true});
  const {createRoot} = await import('react-dom/client');
  const root = createRoot(document.getElementById('root')!);
  const panel = () => document.querySelector('.fx-analytics-panel');
  const sidebar = document.getElementById('sidebar')!;
  const click = async (selector:string) => act(async () => {
    const button = document.querySelector<HTMLButtonElement>(selector);
    assert.ok(button);
    button.click();
  });
  try {
    await act(async () => root.render(h(WebsiteAnalyticsChoice, {page:'mediaShare', sidebar, authenticated:true})));
    assert.ok(panel());
    assert.equal(localStorage.length, 0);
    await click('.fx-analytics-actions button:last-child');
    assert.equal(panel(), null);
    assert.equal(localStorage.getItem('flixie_website_analytics_v3'), 'accepted');
    assert.match(sidebar.textContent!, /AnalyticsOn/);
    await click('#sidebar button');
    assert.equal(document.activeElement, panel());
    await click('.fx-analytics-actions button:first-child');
    assert.equal(localStorage.getItem('flixie_website_analytics_v3'), 'declined');
    assert.equal(document.activeElement, sidebar.querySelector('button'));
    assert.match(sidebar.textContent!, /AnalyticsOff/);
    await act(async () => root.render(h(WebsiteAnalyticsChoice, {page:'home', authenticated:false})));
    assert.equal(sidebar.childElementCount, 0);
    assert.equal(panel(), null);
    await click('.fx-analytics-settings button');
    assert.ok(panel());
  } finally {
    await act(async () => root.unmount());
    dom.window.close();
  }
});

test('the inline mobile choice explains analytics before consent and can be reviewed from the footer', async () => {
  const {default: WebsiteAnalyticsChoice} = await import('../src/components/WebsiteAnalyticsChoice');
  const dom = new JSDOM('<div id="slot"></div><div id="root"></div>', {url:'http://localhost/'});
  const {document, localStorage} = dom.window;
  Object.assign(globalThis, {window:dom.window, document, Element:dom.window.Element, IS_REACT_ACT_ENVIRONMENT:true});
  const {createRoot} = await import('react-dom/client');
  const root = createRoot(document.getElementById('root')!);
  const inline = document.getElementById('slot')!;
  try {
    await act(async () => root.render(h(WebsiteAnalyticsChoice, {page:'home', inline})));
    const details = inline.querySelector('details')!;
    assert.equal(details.open, false);
    await act(async () => details.querySelector('summary')!.click());
    assert.equal(details.open, true);
    assert.equal(details.querySelector('a')?.getAttribute('href'), '/privacy#website-analytics');
    assert.equal(localStorage.length, 0);
    await act(async () => inline.querySelector('button')!.click());
    assert.equal(localStorage.getItem('flixie_website_analytics_v3'), 'declined');
    assert.equal(inline.childElementCount, 0);
    await act(async () => document.querySelector<HTMLButtonElement>('.fx-analytics-settings button')!.click());
    assert.equal(document.activeElement, document.querySelector('#root .fx-analytics-panel'));
    await act(async () => document.querySelector<HTMLButtonElement>('#root .fx-analytics-actions button:last-child')!.click());
    assert.equal(localStorage.getItem('flixie_website_analytics_v3'), 'accepted');
    assert.equal(document.querySelector('.fx-analytics-panel'), null);
  } finally {
    await act(async () => root.unmount());
    dom.window.close();
  }
});

test('the first-save welcome stays in memory for the new profile, independently of analytics', () => {
  let now = 1000;
  const data = storage();
  const journey = new SignupJourney(data, () => now, () => {}, () => true);
  const join = () => {
    journey.beginAuth('email','signup');
    journey.profileCreated('fictional');
    journey.profileReady('fictional','one');
  };
  join();
  assert.equal(new SignupJourney(data, () => now, () => {}, () => true).takeFirstSaveWelcome('fictional:one'), false);
  journey.stopMeasuring();
  assert.equal(journey.takeFirstSaveWelcome('another:one'), false);
  assert.equal(journey.takeFirstSaveWelcome('fictional:one'), true);
  assert.equal(journey.takeFirstSaveWelcome('fictional:one'), false);
  join();
  journey.identityChanged('another');
  assert.equal(journey.takeFirstSaveWelcome('fictional:one'), false);
  join();
  journey.signOut();
  assert.equal(journey.takeFirstSaveWelcome('fictional:one'), false);
  join();
  now += 24*60*60*1000;
  assert.equal(journey.takeFirstSaveWelcome('fictional:one'), false);
});

test('Log & rate attribution follows the current signup attempt and never leaks into browsing or Watchlist', () => {
  const data = storage(), events:{name:string;intent?:string;action?:string}[] = [];
  const restore = () => new SignupJourney(data,()=>1000,(name,props)=>events.push({name,...props}),()=>true);
  const journey = restore();
  journey.entry('movie_detail','log');
  journey.beginAuth('google','signup','log');
  journey.beginAuth('google','signup','log');
  journey.profileCreated('fixture');
  const current = restore();
  current.profileReady('fixture','one');
  assert.equal(events[0].action,'log_and_rate');
  assert.deepEqual(events.map(e => [e.name,e.intent]), [
    ['website_join_cta_clicked','log'],['website_signup_started','log'],['website_signup_completed','log'],
  ]);
  assert.equal(current.getSnapshot().pending,null);
  current.signOut();
  current.entry('movie_detail','log');
  current.beginAuth('apple','signup','log');
  current.authFailed();
  current.entry('home');
  current.beginAuth('email','signup');
  assert.equal(events.at(-1)!.intent,'browse');
  current.select(selected,'movie_detail','/movies/348');
  assert.equal(events.at(-1)!.intent,'save');
});

test('a confirmed first log and two different saves count independently, once per consenting signup tab', () => {
  for (const logFirst of [true,false]) {
    const data=storage(), events:string[]=[];
    const restore = () => new SignupJourney(data,()=>1000,name=>events.push(name),()=>true);
    const journey = restore();
    journey.beginAuth('email','signup');
    journey.profileCreated('fixture');
    journey.profileReady('fixture','one');
    const owner='fixture:one';
    if (logFirst) journey.recordLog(owner);
    restore().recordSave(owner,selected);
    restore().recordSave(owner,{kind:'movie',id:77});
    const resumed=restore();
    resumed.recordLog('another:owner');
    assert.equal(events.includes('website_first_film_logged'),logFirst);
    resumed.recordLog(owner);
    restore().recordLog(owner);
    for (const name of ['website_first_film_logged','website_first_action_completed','website_second_distinct_film_saved'])
      assert.equal(events.filter(event=>event===name).length,1);
    assert.equal(restore().getSnapshot().firstLog,null);
    assert.equal(restore().getSnapshot().firstSave,null);
  }
});

test('a first log never counts for returning members or after expiry, switching accounts or withdrawing consent', () => {
  for (const reset of ['returning','declined','expire','withdraw','switch','signOut']) {
    let now=1000, allowed=reset!=='declined';
    const data=storage(), events:string[]=[];
    const restore = () => new SignupJourney(data,()=>now,name=>events.push(name),()=>allowed);
    const journey=restore();
    journey.beginAuth('apple','signup','log');
    if (reset!=='returning') journey.profileCreated('fixture');
    journey.profileReady('fixture','one');
    if (reset==='expire') now+=24*60*60*1000;
    if (reset==='withdraw') { allowed=false; journey.stopMeasuring(); }
    if (reset==='switch') journey.identityChanged('another');
    if (reset==='signOut') journey.signOut();
    journey.recordLog('fixture:one');
    allowed=true;
    restore().recordLog('fixture:one');
    assert(!events.includes('website_first_film_logged'),reset);
  }
});

test('second-film measurement resumes only for a consenting new member and counts two distinct films once', () => {
  let now = 1000;
  const data = storage(), events:string[] = [];
  const restore = () => new SignupJourney(data, () => now, name => events.push(name), () => true);
  const join = () => {
    const journey = restore();
    journey.beginAuth('email','signup');
    journey.profileCreated('fixture');
    journey.profileReady('fixture','one');
    return journey;
  };
  const owner = 'fixture:one';
  const first = join();
  first.recordSave(owner,{kind:'show',id:348});
  first.recordSave(owner,selected);
  const resumed = restore();
  resumed.recordSave(owner,selected);
  resumed.recordSave(owner,{kind:'show',id:77});
  resumed.recordSave('other:two',{kind:'movie',id:77});
  assert.equal(events.filter(e=>e==='website_first_action_completed').length,1);
  assert(!events.includes('website_second_distinct_film_saved'));
  resumed.recordSave(owner,{kind:'movie',id:77});
  resumed.recordSave(owner,{kind:'movie',id:78});
  assert.equal(restore().getSnapshot().firstSave,null);
  for (const reset of ['expire','withdraw','switch','signOut']) {
    const current = join();
    current.recordSave(owner,selected);
    if (reset === 'expire') now += 24*60*60*1000;
    if (reset === 'withdraw') current.stopMeasuring();
    if (reset === 'switch') current.identityChanged('other');
    if (reset === 'signOut') current.signOut();
    restore().recordSave(owner,{kind:'movie',id:77});
  }
  assert.equal(events.filter(e=>e==='website_second_distinct_film_saved').length,1);
});
