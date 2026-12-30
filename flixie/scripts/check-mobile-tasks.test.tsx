import { after, test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { JSDOM } from "jsdom";
import { act, createElement } from "react";
import { FlixieApi } from "../src/web/api";
import { account, film } from "../src/web/models";
import { pickResults, type PickPreferences } from "../src/web/pickForUs";
import type { Session } from "../src/web/auth";

// Bundle the real flows, omitting CSS only in this headless behavioral test.
const output = resolve(`.impeccable/review/mobile-tasks-${process.pid}.mjs`);
await mkdir(resolve(".impeccable/review"), { recursive: true });
const compiled = await build({ stdin: { contents: `export {Sheet} from './src/web/components';export {WatchLog} from './src/web/WatchLog';export {WatchOptions} from './src/web/actions';export {default as Picker} from './src/web/PickForUsDialog';export {SessionContext} from './src/web/auth';
  export {default as Composer} from './src/web/WatchPlanComposer';
  export {default as UserProfilePage} from './src/web/UserProfilePage';
  export {default as PickerServices} from './src/web/PickerServices';
  export {FriendsPage} from './src/web/pages';
  export {MemberCache,createMemberCache} from './src/web/useMemberFeed';
  export {default as FavouriteSearch} from './src/web/FavouriteSearch';`, resolveDir: process.cwd(), loader: "tsx" }, bundle: true, write: false, format: "esm", platform: "node", packages: "external", jsx: "automatic", loader: { ".css": "empty" }, define: { "import.meta.env": "{}" } });
await writeFile(output, compiled.outputFiles[0].contents);
const runtime = await import(pathToFileURL(output).href);
after(() => unlink(output));
const identity = { uid: "fictional-mobile", token: async () => "fixture-token" };
const user = account({ id: "fictional-owner", externalId: identity.uid, username: "preview" }, identity.uid);
const title = film({ id: 348, title: "Alien", releaseDate: "1979-05-25" });

async function setup(api: FlixieApi) {
  const dom = new JSDOM('<!doctype html><button id="opener">Open task</button><div id="root"></div>', { url: "http://127.0.0.1/app" });
  const media = Object.assign(new dom.window.EventTarget(), { matches: true });
  const viewport = Object.assign(new dom.window.EventTarget(), { height: 840, offsetTop: 0, scale: 1 });
  Object.defineProperty(dom.window, "matchMedia", { value: () => media });
  Object.defineProperty(dom.window, "visualViewport", { value: viewport });
  dom.window.HTMLElement.prototype.scrollTo = () => {};
  dom.window.HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  dom.window.HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, HTMLInputElement: dom.window.HTMLInputElement, Event: dom.window.Event, requestAnimationFrame: (fn: FrameRequestCallback) => fn(0), IS_REACT_ACT_ENVIRONMENT: true });
  const { createRoot } = await import("react-dom/client");
  const root = createRoot(dom.window.document.getElementById("root")!);
  const session: Session = { user, identity: null, api, loading: false, error: "", local: true, signIn: async () => {}, join: async () => {}, provider: async () => {}, signOut: async () => {}, reset: async () => {}, reloadProfile: async () => {} };
  dom.window.document.body.style.overflow = "auto";
  dom.window.document.getElementById("opener")!.focus();
  return { dom, media, viewport,
    button: (text: string) => [...dom.window.document.querySelectorAll("button")].find(b => b.textContent?.trim() === text)!,
    dialog: () => dom.window.document.querySelector("dialog")!,
    render: async (content: React.ReactNode) => { await act(async () => root.render(createElement(runtime.SessionContext.Provider, { value: session }, content))); },
    resize: async () => { await act(async () => viewport.dispatchEvent(new dom.window.Event("resize"))); },
    type: async (id: string, value: string) => { await act(async () => {
      const input = dom.window.document.getElementById(id)!;
      const prototype = input.tagName === "TEXTAREA" ? dom.window.HTMLTextAreaElement.prototype : dom.window.HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
    }); },
    close: async () => { await act(async () => root.unmount()); assert.equal(dom.window.document.body.style.overflow, "auto"); assert.equal(dom.window.document.activeElement?.id, "opener"); dom.window.close(); },
  };
}
const noNetwork = () => new FlixieApi("http://127.0.0.1:3000", () => identity, async () => { throw Error("No network expected"); });

test('favourite search requests just the selected media type and offers only matching titles', async () => {
  const searches: string[] = [];
  const api = new FlixieApi('https://fixture.invalid', () => identity, async url => {
    const path = new URL(String(url));
    searches.push(path.pathname + path.search);
    return Response.json({ page: 1, results: [
      { id: 348, media_type: 'movie', title: 'Alien' },
      { id: 348, media_type: 'tv', name: 'Alien: Earth' },
      { id: 349, media_type: 'person', name: 'Fictional actor' },
    ] });
  });
  const t = await setup(api);
  try {
    for (const [kind, scope, expected] of [['movie', 'movie', 'Alien'], ['show', 'tv', 'Alien: Earth']]) {
      await t.render(createElement(runtime.FavouriteSearch, { key: kind, kind, favourites: [], onClose() {}, onAdded() {} }));
      await t.type('fx-favourite-search', ' Alien ');
      await act(async () => t.button('Search').click());
      assert.equal(searches.at(-1), `/search?value=Alien&type=${scope}&page=1`);
      assert.deepEqual([...t.dialog().querySelectorAll('li strong')].map(label => label.textContent), [expected]);
      assert(!t.button('Add').disabled);
    }
    assert.equal(searches.length, 2);
  } finally { await t.close(); }
});

test('profile search reuses loaded favourites and applies confirmed additions, rankings and removals without a profile reload', async () => {
  const calls: string[] = [];
  const movies = [{id:348, title:'Alien'}, {id:559, title:'Spider-Man 3'}];
  const records = (ids: number[]) => ids.map((id, i) => ({
    id: 'record-' + id, rank: i + 1, userId: user.id, movie: movies.find(item => item.id === id),
  }));
  const api = new FlixieApi('https://fixture.invalid', () => identity, async (url, init) => {
    const path = new URL(String(url)).pathname;
    calls.push(init?.method + ' ' + path);
    if (path === '/profiles/me') return Response.json({...user, relationship:'self', detailsVisible:true, favouriteMovies:[movies[0]]});
    if (path === '/search') return Response.json({page:1, results:movies.map(movie => ({...movie, media_type:'movie'}))});
    if (path.endsWith('/favorites')) return Response.json(records([348,559]));
    const change = JSON.parse(String(init?.body));
    return Response.json({userId:user.id, kind:'movie', items:records(change.ids ? [559,348] : change.enabled ? [348,559] : [348])});
  });
  // These separate overview reads are not part of the favourites flow.
  api.profileLists = async () => [];
  api.continued = async () => [];
  api.profileSection = async () => ({items:[], nextCursor:null});
  api.savedProviders = async () => [];
  const t = await setup(api);
  const byLabel = (label: string) => t.dom.window.document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
  const click = (button: HTMLButtonElement) => act(async () => button.click());
  try {
    await t.render(createElement(runtime.UserProfilePage,{revision:0}));
    await click(t.button('Add films'));
    assert.deepEqual(calls,['GET /profiles/me']);
    await t.type('fx-favourite-search','Alien');
    await click(t.button('Search'));
    assert(byLabel('Add Alien to favourites').disabled);
    await click(byLabel('Add Spider-Man 3 to favourites'));
    assert.equal(t.dialog(),null);
    assert.match(document.body.textContent!,/2\. Spider-Man 3/);
    assert.deepEqual(calls.splice(0),['GET /profiles/me','GET /search','PUT /profiles/me/favourites/movie']);
    await click(byLabel('Edit ranking for favourite films'));
    assert.deepEqual(calls.splice(0),['GET /users/fictional-owner/movie/favorites']);
    await click(byLabel('Move Spider-Man 3 up'));
    await click(t.button('Save ranking'));
    assert.match(document.body.textContent!,/1\. Spider-Man 3/);
    assert.deepEqual(calls.splice(0),['PUT /profiles/me/favourites/movie']);
    await click(byLabel('Edit ranking for favourite films'));
    assert.deepEqual(calls.splice(0),['GET /users/fictional-owner/movie/favorites']);
    await click(byLabel('Remove Spider-Man 3 from favourites'));
    await click(t.button('Confirm removal'));
    assert.equal(byLabel('Remove Spider-Man 3 from favourites'),null);
    assert.match(document.body.textContent!,/1\. Alien/);
    assert.deepEqual(calls,['PUT /profiles/me/favourites/movie']);
  } finally { await t.close(); }
});

test('provider picker displays saved names directly from the PUT response', async () => {
  const calls: string[] = [];
  const api = new FlixieApi('https://fixture.invalid', () => identity, async (url,init) => {
    calls.push(init?.method + ' ' + new URL(String(url)).pathname);
    const service = {id:8,providerName:'Fixture streaming'};
    if (init?.method === 'PUT') return Response.json({watchProviders:[{userId:user.id,watchProvider:service}]});
    if (String(url).endsWith('/utils/countries')) return Response.json([{id:1,name:'United Kingdom',abbreviation:'UK'}]);
    if (String(url).endsWith('/utils/streaming-providers/1')) return Response.json({countryId:1,region:'GB',watchProviders:[service]});
    return Response.json({watchProviders:[]});
  });
  const t = await setup(api);
  try {
    await t.render(createElement(runtime.PickerServices,{onState() {}}));
    await act(async () => t.button('Change').click());
    assert.deepEqual(calls, ['GET /users/fictional-owner/watch-providers','GET /utils/countries','GET /utils/streaming-providers/1']);
    await act(async () => document.querySelector<HTMLInputElement>('.fx-pick-services input[type=checkbox]')!.click());
    calls.length=0;
    await act(async () => t.button('Save services').click());
    assert.equal(document.querySelector('.fx-pick-services p')?.textContent,'Fixture streaming');
    assert.deepEqual(calls,['PUT /users/fictional-owner/watch-providers']);
  } finally { await t.close(); }
});

test('accepting and removing a friend updates the list and activity without reloading directories', async () => {
  const calls: string[] = [];
  const peer = {id:'friend',username:'dev_maya',firstName:'',avatar:{},profileBadges:['OG_USER']};
  const incoming = {id:'invite',type:'FRIEND_REQUEST',status:'PENDING',requesterId:peer.id,recipientId:user.id,requester:peer,recipient:user};
  const api = new FlixieApi('https://fixture.invalid', () => identity, async (url, init) => {
    const path = new URL(String(url)).pathname;
    calls.push(init?.method + ' ' + path);
    if(path.endsWith('/friend-requests')) return Response.json([incoming]);
    if(path.endsWith('/friends')) return Response.json({items:[]});
    if(init?.method==='PUT') return Response.json({...incoming,status:'ACCEPTED'});
    if(init?.method==='DELETE') return Response.json({userId:user.id,friendId:peer.id,friends:false});
    throw Error('Unexpected request');
  });
  api.friends=async()=>{calls.push('activity');return [{person:peer,film:title,kind:'watched_movie',id:'watch',createdAt:'2026-01-10',rating:null}];};
  const t=await setup(api);
  try {
    const cache = runtime.createMemberCache();
    await t.render(createElement(runtime.MemberCache.Provider,{value:cache},
      createElement(runtime.FriendsPage,{user,revision:0,onChanged(){calls.push('refresh');},onPick(){}})));
    calls.length=0;
    await act(async()=>t.button('Accept').click());
    assert.match(document.body.textContent!,/Your friends · 1/);
    assert.deepEqual(cache.connections.snapshot.data.friends[0].profileBadges,peer.profileBadges);
    assert.match(document.querySelector('.fx-friends-feed')!.textContent!,/Alien/);
    assert.deepEqual(calls.splice(0),['PUT /profiles/me/friend-requests/invite']);
    await act(async()=>t.button('Remove').click());
    await act(async()=>t.button('Remove friend').click());
    assert.match(document.body.textContent!,/Your friends · 0/);
    assert.deepEqual(cache.activity.snapshot.data,[]);
    assert.deepEqual(cache.connections.snapshot.data.friends,[]);
    assert.doesNotMatch(document.querySelector('.fx-friends-feed')!.textContent!,/Alien/);
    assert.deepEqual(calls,['DELETE /profiles/me/friends/friend']);
  } finally { await t.close(); }
});

const friend = { ...user, id: 'fixture-friend', firstName: 'Jamie' };
const group = { id: 'fixture-group', name: 'Film club', members: [user, friend] };

test('solo picker skips both directories, then reads only the selected one and cancels stale loads', async () => {
  const api = noNetwork(), reads: string[] = [];
  let pending: AbortSignal | undefined;
  api.savedProviders = async () => [];
  api.profileFriends = signal => {
    reads.push('friends');
    pending = signal;
    return new Promise(() => {});
  };
  api.pickerGroups = async () => { reads.push('groups'); return [group]; };
  const t = await setup(api);
  try {
    await t.render(createElement(runtime.Picker, { onClose() {}, onChoose() {}, onPlanSaved() {}, onViewPlans() {} }));
    await act(async () => t.button('Continue').click());
    assert.deepEqual(reads, []);
    assert(!t.button('Find my film').disabled);
    await act(async () => t.button('Friend').click());
    assert.deepEqual(reads, ['friends']);
    assert(t.button('Find our film').disabled);
    await act(async () => t.button('Group').click());
    assert(pending?.aborted);
    assert.deepEqual(reads, ['friends', 'groups']);
    const select = t.dialog().querySelector('select')!;
    assert.match(select.textContent!, /Film club/);
    await act(async () => { select.value = group.id; select.dispatchEvent(new Event('change', { bubbles: true })); });
    assert(!t.button('Find our film').disabled);
    await act(async () => t.button('Just me').click());
    assert.deepEqual(reads, ['friends', 'groups']);
    assert(!t.button('Find my film').disabled);
  } finally { await t.close(); }
});

test('Watch Plan loads only the chosen invitees, supports retry and honours a preselected group', async () => {
  const api = noNetwork(), reads: string[] = [];
  api.profileFriends = async () => {
    reads.push('friends');
    if (reads.length === 1) throw Error('Friends unavailable');
    return [friend];
  };
  api.pickerGroups = async () => { reads.push('groups'); return [group]; };
  const t = await setup(api);
  const render = (viewer: PickPreferences['viewer']) => t.render(createElement(runtime.Composer, {
    key: viewer.type, film: title, context: { viewer, place: 'undecided' }, onBack() {}, onClose() {}, onSaved() {}, onViewPlans() {},
  }));
  try {
    await render({ type: 'solo' });
    assert.deepEqual(reads, []);
    assert(!t.button('Create my plan').disabled);
    await act(async () => t.button('Invite friends').click());
    assert(t.button('Create plan & invite').disabled);
    assert.match(t.dialog().textContent!, /Friends unavailable/);
    await act(async () => t.button('Try again').click());
    assert.deepEqual(reads, ['friends', 'friends']);
    await act(async () => t.dialog().querySelector<HTMLInputElement>('input[type=checkbox]')!.click());
    assert(!t.button('Create plan & invite').disabled);
    await act(async () => t.button('Just me').click());
    assert(!t.button('Create my plan').disabled);
    await render({ type: 'group', id: group.id });
    assert.deepEqual(reads, ['friends', 'friends', 'groups']);
    assert.equal(t.dialog().querySelector('select')?.value, group.id);
    assert(!t.button('Create plan & invite').disabled);
  } finally { await t.close(); }
});

test('watch options retains grouped offers, safe named details links, country switching and close',async()=>{
  const api=noNetwork(),countries:string[]=[];
  api.cinemaStatus=async()=>null;
  api.options=async(_film,country)=>{
    countries.push(country);
    return country==='US'?{stream:[],rent:[],buy:[]}:{
      stream:[{id:8,providerName:'Netflix',logoPath:'/fixture-logo.png',watchUrl:'https://www.themoviedb.org/movie/348-alien/watch?locale=GB'}],
      rent:[{id:2,providerName:'Apple TV Store',watchUrl:'https://example.com/untrusted'}],
      buy:[{id:2,providerName:'Apple TV Store',watchUrl:'https://example.com/untrusted'}],
    };
  };
  const t=await setup(api);let closed=0;
  try{
    await t.render(createElement(runtime.WatchOptions,{film:title,onClose(){closed++;}}));
    assert.deepEqual(countries,['GB']);
    const dialog=t.dialog();
    assert.match(dialog.textContent! ,/Watch options.*Alien/s);
    assert.deepEqual([...dialog.querySelectorAll('section[aria-label]')].map(section=>section.getAttribute('aria-label')),['Subscription / free','Rent','Buy']);
    const links=[...dialog.querySelectorAll('a')];
    assert.equal(links.length,1,'untrusted offers stay visible without an external link');
    assert.match(links[0].getAttribute('aria-label')!,/Check viewing details for Netflix/);
    assert.equal(links[0].getAttribute('rel'),'noopener noreferrer');
    assert.equal(dialog.querySelectorAll('.fx-options-provider').length,3);
    await act(async()=>dialog.querySelector('.fx-options-provider img')!.dispatchEvent(new t.dom.window.Event('error')));
    assert.equal(dialog.querySelector('.fx-options-provider .fx-options-initial')?.textContent,'N','failed logos retain a recognisable provider fallback');
    await act(async()=>{const select=dialog.querySelector('select')!;select.value='US';select.dispatchEvent(new t.dom.window.Event('change',{bubbles:true}));});
    assert.deepEqual(countries,['GB','US']);
    assert.equal(dialog.querySelectorAll('.fx-options-provider').length,0);
    assert.match(dialog.textContent!,/No streaming, rental or purchase options/);
    assert.match(dialog.textContent!,/TMDB \/ JustWatch/);
    await act(async()=>dialog.querySelector<HTMLButtonElement>('button[aria-label="Close"]')!.click());
    assert.equal(closed,1);
  }finally{await t.close();}
});

test('watch options reports a failed lookup and retry replaces it with the current country offers',async()=>{
  const api=noNetwork();api.cinemaStatus=async()=>null;let attempts=0;
  api.options=async()=>{if(++attempts===1)throw Error('Viewing options could not be loaded. Please try again.');return {stream:[],rent:[{id:2,providerName:'Apple TV Store'}],buy:[]};};
  const t=await setup(api);
  try{
    await t.render(createElement(runtime.WatchOptions,{film:title,onClose(){}}));
    assert.match(t.dialog().querySelector('[role=alert]')!.textContent!,/Viewing options could not be loaded/);
    await act(async()=>t.button('Try again').click());
    assert.equal(attempts,2);
    assert.equal(t.dialog().querySelector('[role=alert]'),null);
    assert.match(t.dialog().textContent!,/Apple TV Store/);
  }finally{await t.close();}
});

test('dialog padding preserves a draft, backdrop dismisses it, and stacked tasks have unique accessible labels',async()=>{
  const t=await setup(noNetwork());let closes=0;
  const content=(dismissible=true)=>createElement('div',{},
    createElement(runtime.Sheet,{title:'First task',description:'First description',dismissible,onClose(){closes++;}},'Draft'),
    createElement(runtime.Sheet,{title:'Second task',description:'Second description',onClose(){}},'Other draft'));
  try{
    await t.render(content());
    const dialogs=[...t.dom.window.document.querySelectorAll('dialog')];
    assert.notEqual(dialogs[0].getAttribute('aria-labelledby'),dialogs[1].getAttribute('aria-labelledby'));
    for(const dialog of dialogs){
      assert(dialog.contains(t.dom.window.document.getElementById(dialog.getAttribute('aria-labelledby')!)));
      assert(dialog.contains(t.dom.window.document.getElementById(dialog.getAttribute('aria-describedby')!)));
    }
    const dialog=dialogs[0];dialog.getBoundingClientRect=()=>({left:20,right:300,top:40,bottom:500,width:280,height:460,x:20,y:40,toJSON(){}});
    const click=async(x:number,y:number)=>act(async()=>dialog.dispatchEvent(new t.dom.window.MouseEvent('click',{bubbles:true,clientX:x,clientY:y})));
    await click(25,45);assert.equal(closes,0);
    await click(10,45);assert.equal(closes,1);
    await t.render(content(false));await click(10,45);assert.equal(closes,1,'busy tasks cannot be dismissed');
  }finally{await t.close();}
});

test("mobile task follows keyboard area, clears sizing for desktop/zoom and removes listeners on close", async () => {
  const t = await setup(noNetwork());
  let closed = false;
  try {
    await t.render(createElement(runtime.Sheet, { title: "Task", presentation: "modal", mobileFullScreen: true, onClose() {} }, "Content"));
    const dialog = t.dialog();
    assert.equal(dialog.style.getPropertyValue("--fx-task-height"), "840px");
    t.viewport.height = 360; t.viewport.offsetTop = 12; await t.resize();
    assert.equal(dialog.style.getPropertyValue("--fx-task-height"), "360px");
    assert.equal(dialog.style.getPropertyValue("--fx-task-top"), "12px");
    t.viewport.scale = 2; await t.resize(); assert.equal(dialog.style.getPropertyValue("--fx-task-height"), "");
    t.viewport.scale = 1; t.media.matches = false;
    t.media.dispatchEvent(new t.dom.window.Event("change"));
    assert.equal(dialog.style.getPropertyValue("--fx-task-height"), "");
    t.media.matches = true; t.media.dispatchEvent(new t.dom.window.Event("change"));
    await t.close();
    closed = true;
    t.viewport.height = 500; t.viewport.dispatchEvent(new t.dom.window.Event("resize"));
    assert.equal(dialog.style.getPropertyValue("--fx-task-height"), "");
  } finally { if (!closed) await t.close(); }
});
test("rating/review draft survives keyboard resizing and saves one watch with its linked review", async () => {
  const writes: { url: string; body: Record<string, unknown> }[] = [];
  const api = new FlixieApi("http://127.0.0.1:3000", () => identity, async (url, options) => {
    writes.push({ url: String(url), body: JSON.parse(String(options?.body)) });
    return new Response(JSON.stringify({ id: writes.length === 1 ? "fictional-watch" : "fictional-review" }), { status: 201, headers: { "Content-Type": "application/json" } });
  });
  const t = await setup(api); let saved = false;
  try {
    await t.render(createElement(runtime.WatchLog, { film: title, onClose() {}, onSaved(review: boolean) { saved = review; } }));
    assert(t.dialog().classList.contains('fx-watch-editor'));
    assert(t.dialog().querySelector('.fx-watch-cover .fx-poster'), 'The watch editor identifies its film with complete poster artwork');
    const ratingLabels=()=>[...t.dom.window.document.querySelectorAll('.fx-watch-rating-option span')].map(label=>label.textContent);
    assert.deepEqual(ratingLabels(),Array.from({length:10},(_,index)=>String(index+1)));
    await act(async () => (t.dom.window.document.getElementById("fx-rating-8") as HTMLInputElement).click());
    assert.deepEqual(ratingLabels(),Array.from({length:10},(_,index)=>String(index+1)), 'Scores stay readable after choosing a rating');
    await act(async () => t.dom.window.document.getElementById("fx-recommend-yes")!.click());
    await t.type("fx-review-title", "A fictional favourite"); await t.type("fx-review-body", "A fictional no-spoiler review.");
    t.viewport.height = 360; await t.resize();
    assert.equal((t.dom.window.document.getElementById("fx-review-body") as HTMLTextAreaElement).value, "A fictional no-spoiler review.");
    await act(async () => t.button("Save watch & review").click());
    assert.equal(saved, true); assert.equal(writes.length, 2);
    assert.equal((writes[1].body.review as Record<string, unknown>).watchEntryId, "fictional-watch");
    assert.equal((writes[1].body.review as Record<string, unknown>).rating, 8);
  } finally { await t.close(); }
});
test("picker keeps chosen mood/time through resizing and opens the returned film", async () => {
  let preferences: PickPreferences | undefined;
  class FixtureApi extends FlixieApi {
    async profileFriends() { return []; } async pickerGroups() { return []; } async savedProviders() { return []; }
    async pickForUs(_uid: string, value: PickPreferences) { preferences = value; return pickResults({ choices: [{ id: 348, title: "Alien", reasonDetails: [{ text: "Fictional fixture pick" }] }] }); }
  }
  const t = await setup(new FixtureApi("http://127.0.0.1:3000", () => identity)); let chosen = 0;
  try {
    await t.render(createElement(runtime.Picker, { onClose() {}, onChoose(value: {id:number}) { chosen = value.id; }, onPlanSaved() {}, onViewPlans() {} }));
    await act(async () => t.button("Get hooked").click()); await act(async () => t.button("Continue").click());
    await act(async () => t.button("2 hours").click());
    t.viewport.height = 360; await t.resize();
    await act(async () => t.button("Find my film").click());
    assert.equal(preferences?.mood, "hooked"); assert.equal(preferences?.maxMinutes, 120);
    await act(async () => t.button("View film").click()); assert.equal(chosen, 348);
  } finally { await t.close(); }
});

test('oversized service selections stay editable across search, the limit and a failed save', async () => {
  const choices = Array.from({length: 52}, (_, i) => ({id: i + 1, providerName: 'Channel ' + (i + 1)}));
  const writes: number[][] = [];
  const api = new FlixieApi('https://fixture.invalid', () => identity, async (url, init) => {
    if (init?.method === 'PUT') {
      const ids: number[] = JSON.parse(String(init.body)).watchProviderIds;
      writes.push(ids);
      if (writes.length === 1) return Response.json({}, {status: 503});
      return Response.json({watchProviders: ids.map(id => ({userId: user.id, watchProvider: choices[id - 1]}))});
    }
    if (String(url).endsWith('/utils/countries')) return Response.json([{id:1,name:'United Kingdom',abbreviation:'GB'}]);
    if (String(url).endsWith('/utils/streaming-providers/1')) return Response.json({countryId:1,region:'GB',watchProviders:choices.slice(1)});
    return Response.json({watchProviders:choices.slice(0, 51)});
  });
  const t = await setup(api);
  try {
    await t.render(createElement(runtime.PickerServices, {onState() {}}));
    await act(async () => t.button('Change').click());
    const box = (id: number) => [...document.querySelectorAll('.fx-pick-services .fx-check')]
      .find(el => el.textContent === 'Channel ' + id)!.querySelector('input')!;
    const save = () => t.button('Save services');
    assert(save().disabled);
    assert.match(document.body.textContent!, /51 of 50.*Remove services/);
    assert.match(document.body.textContent!, /Previously saved services/);
    assert(box(1).checked);
    await act(async () => box(1).click());
    assert(!save().disabled);
    const search = document.querySelector<HTMLInputElement>('.fx-pick-services input[type=search]')!;
    search.id = 'service-search';
    await t.type(search.id, 'Channel 52');
    assert.equal(document.querySelectorAll('.fx-pick-services .fx-check').length, 1);
    assert(box(52).disabled);
    assert.match(document.body.textContent!, /50 of 50.*Remove a service/);
    await t.type(search.id, 'Channel 51');
    await act(async () => box(51).click());
    await t.type(search.id, 'Channel 52');
    await act(async () => box(52).click());
    await act(async () => save().click());
    assert(box(52).checked);
    assert.match(document.body.textContent!, /Please try again/);
    await act(async () => save().click());
    const expected = [...choices.slice(1, 50).map(p => p.id), 52];
    assert.deepEqual(writes, [expected, expected]);
    assert.match(document.querySelector('.fx-pick-services p')!.textContent!, /Channel 50 · Channel 52$/);
  } finally { await t.close(); }
});

for (const picker of [true,false]) {
  test(`${picker ? 'Pick for Us' : 'Watch Plan'} waits for the selected group, ignores late members and includes every host`, async () => {
    const requests: string[] = [];
    const member = (id:string, inviteStatus='ACCEPTED') => ({memberId:id,inviteStatus,
      user:{id,username:id,firstName:id,profileBadges:[{badge:'OG_USER'}]}});
    const firstFive = Array.from({length:5},(_,i) => member('friend-'+i));
    let resolveEarlier: (response:Response) => void;
    let attempts = 0;
    const api = new FlixieApi('https://example.invalid', () => identity, async (url,init) => {
      const path = String(url).slice('https://example.invalid'.length);
      requests.push(path);
      assert.equal(init?.cache,'no-store');
      assert.equal(new Headers(init?.headers).get('Authorization'),'Bearer fixture-token');
      if (path.includes('/user/')) return Response.json({
        groups:[1,2,6,12,13].map(memberCount => ({id:'club'+memberCount,name:'Club '+memberCount,memberCount,memberPreview:firstFive})),
        invites:[{id:'invite',name:'Not joined',memberCount:8}],
      });
      if (path.includes('/club2/')) return new Promise<Response>(resolve => {resolveEarlier = resolve;});
      if (path.includes('/club6/')) return Response.json([...firstFive,member(user.id,'PENDING')]);
      if (!attempts++) return new Response(null,{status:503});
      return Response.json([...firstFive,member(user.id),...Array.from({length:6},(_,i) => member('host-'+i)),member('pending','PENDING')]);
    });
    api.savedProviders = async () => [];
    const t = await setup(api);
    try {
      if (picker) {
        await t.render(createElement(runtime.Picker,{onClose(){},onChoose(){},onPlanSaved(){},onViewPlans(){}}));
        await act(async () => t.button('Continue').click());
      } else await t.render(createElement(runtime.Composer,{film:title,context:{viewer:{type:'solo'},place:'home'},
        onBack(){},onClose(){},onSaved(){},onViewPlans(){}}));
      assert.deepEqual(requests,[]);
      await act(async () => t.button(picker?'Group':'My group').click());
      const select = t.dialog().querySelector('select')!;
      const submit = () => t.button(picker?'Find our film':'Create plan & invite');
      const choose = (value:string) => act(async () => {
        select.value=value;
        select.dispatchEvent(new Event('change',{bubbles:true}));
      });
      assert.deepEqual([...select.options].map(o=>o.value),['','club2','club6','club12']);
      assert.match(select.textContent!,/Club 12 · 12 people/);
      assert.deepEqual(requests,['/groups/user/fictional-owner?view=social']);
      await choose('club2');
      assert.ok(submit().disabled);
      await choose('club12');
      assert.ok(submit().disabled);
      await act(async () => t.button('Try again').click());
      assert.ok(!submit().disabled);
      await act(async () => {resolveEarlier(Response.json([member(user.id),member('late')]));});
      const audience = t.dialog().querySelector('.fx-pick-viewers')!;
      assert.equal(audience.children.length,12);
      assert.doesNotMatch(audience.textContent!,/pending|late/);
      assert.match(audience.textContent!,/host-5/);
      assert.ok(audience.querySelector('[data-badges="OG_USER"]'));
      if (!picker) {
        const host = t.dialog().querySelector<HTMLOptionElement>('option[value="host-5"]')!.closest('select')!;
        assert.equal(host.options.length,13);
        await act(async () => {host.value='host-5';host.dispatchEvent(new Event('change',{bubbles:true}));});
        assert.equal(host.value,'host-5');
      }
      await choose('club6');
      assert.ok(submit().disabled);
      assert.doesNotMatch(t.dialog().textContent!,/host-5/);
      assert.deepEqual(requests.slice(1),['club2','club12','club12','club6'].map(id=>'/groups/'+id+'/members'));
    } finally { await t.close(); }
  });
}
