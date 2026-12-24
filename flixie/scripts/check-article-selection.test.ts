import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { ArticleSelection, clearArticleSelectionsForIdentity } from '../src/editorial/articleSelection';
import { FlixieApi } from '../src/web/api';
import { film } from '../src/web/models';

const films = [film({ id:348, title:'Alien' }),film({id:329865,title:'Arrival'}),film({id:1399,title:'Game of Thrones'},'show')];
const noMovieWrites = {
  async watchlistMembership(): Promise<Set<string>> { throw Error('Unexpected membership read'); },
  async saveWatchlistMovies(): Promise<Set<number>> { throw Error('Unexpected batch'); },
};
function receipt(ids: number[]) {
  return {saved: ids.map(movieId => ({movieId, id: 'save-' + movieId, userId: 'fictional-reader', removed: false})), failedMovieIds: []};
}
function fixture(titles = films) {
  const data = new Map<string,string>();
  const storage = { getItem:(k:string)=>data.get(k)??null, setItem:(k:string,v:string)=>{data.set(k,v);}, removeItem:(k:string)=>{data.delete(k);} };
  const calls:{path:string;body:Record<string,unknown>}[]=[];
  let uid = 'fictional-actor', fail = false;
  let release: (() => void) | undefined, gate: Promise<void> | undefined, tokens = 0;
  const receipts=new Map<string,string>();
  // Allow one write through and pause the others at token acquisition during an account switch.
  const token = async () => {
    if (gate && ++tokens > 1) await gate;
    return 'fixture';
  };
  const api=new FlixieApi('https://fixture.invalid',()=>({uid,token}),async(input,options)=>{
    const path=new URL(String(input)).pathname, body=options?.body?JSON.parse(String(options.body)):{};
    calls.push({path,body});
    if(gate)await gate;
    if(path==='/watch-requests/log-watch'){
      if(!receipts.has(body.draftId))receipts.set(body.draftId,`watch-${receipts.size}`);
      if(fail){fail=false;throw Error('Fixture lost response');}
      return Response.json({id:receipts.get(body.draftId)});
    }
    if(fail){fail=false;return Response.json({message:'Fixture unavailable'}, {status:503});}
    if (path.endsWith('/movies/watchlist')) {
      assert.equal(new URL(String(input)).search, '?receipt=true');
      assert.equal(options?.method, 'POST');
      return Response.json(receipt(body.movieIds));
    }
    return Response.json({});
  });
  const selection = new ArticleSelection(titles,'fictional-film-guide',storage);
  const save=(saved=new Set<string>(),watched=new Set<string>())=>selection.save({api,uid:'fictional-actor',owner:'fictional-reader',isCurrent:()=>uid==='fictional-actor',saved,watched});
  return {selection,save,calls,data,storage,receipts,fail:()=>{fail=true;},switchAccount:()=>{uid='different-actor';},
    hold:()=>{gate=new Promise<void>(resolve=>{release=resolve;});},release:()=>{release?.();},tokens:()=>tokens};
}
test('selection and cancellation make no writes; Select all preserves watched choices and ratings',()=>{
 const f=fixture();f.selection.choose('movie:348','watched',8);f.selection.selectAll();
 assert.deepEqual(f.selection.getSnapshot().rows.map(r=>[r.choice,r.rating]),[['watched',8],['watchlist',null],['watchlist',null]]);
 assert.equal(f.calls.length,0);
 const restored=new ArticleSelection(films,'fictional-film-guide',f.storage);
 assert.deepEqual(restored.getSnapshot(),f.selection.getSnapshot());
 restored.clear();assert(restored.getSnapshot().rows.every(r=>r.choice==='skip'));
 restored.choose('show:1399','watched');assert.equal(restored.getSnapshot().rows[2].choice,'skip');
});
test('watch-only saves use standard endpoint with null date/rating; other selected titles use Watchlist',async()=>{
 const f=fixture();f.selection.choose('movie:348','watched');f.selection.choose('movie:329865','watchlist');await f.save();
 assert.equal(f.calls.length,2);assert.equal(f.calls[0].path,'/watch-requests/log-watch');
 assert.equal(f.calls[0].body.movieId,348);assert.equal(f.calls[0].body.userId,'fictional-reader');assert.equal(f.calls[0].body.rating,null);assert.equal(f.calls[0].body.watchedAt,null);
 assert.match(String(f.calls[0].body.draftId),/^[a-f0-9-]{36}$/i);
 assert.equal(f.calls[1].path,'/users/fictional-reader/movies/watchlist');
 assert.deepEqual(f.calls[1].body,{movieIds:[329865]});
 await f.save();assert.equal(f.calls.length,2);
});
test('existing Watchlist and diary entries are retained without duplicate or rating overwrite',async()=>{
 const f=fixture();f.selection.choose('movie:348','watched',9);f.selection.choose('show:1399','watchlist');
 await f.save(new Set(['show:1399']),new Set(['movie:348']));assert.equal(f.calls.length,0);
 assert.equal(f.selection.getSnapshot().rows.filter(r=>r.done).length,2);
});
test('partial failure retries only remaining choices and keeps uncertain watch payload stable',async()=>{
 const g=fixture();g.selection.choose('movie:348','watchlist');await g.save();
 g.selection.choose('movie:329865','watched',8);g.fail();await assert.rejects(g.save());
 const original=g.calls.at(-1)!.body;assert.equal(g.receipts.size,1);
 g.selection.choose('movie:329865','watched',2);assert.equal(g.selection.getSnapshot().rows[1].rating,8);
 await g.save();assert.deepEqual(g.calls.at(-1)!.body,original);assert.equal(g.receipts.size,1);
 assert.equal(g.calls.filter(c=>c.path.endsWith('/movies/watchlist')).length,1);
});
test('duplicate submissions are locked and account changes stop writes awaiting credentials',async()=>{
 const f=fixture();f.selection.selectAll();f.hold();const pending=f.save();
 await new Promise(resolve=>setImmediate(resolve));await f.save();assert.equal(f.calls.length,1);
 assert.equal(f.tokens(),2);
 f.switchAccount();f.release();await assert.rejects(pending);
 assert.equal(f.calls.length,1);f.selection.alignOwner('different-actor:different-reader');
 assert(f.selection.getSnapshot().rows.every(r=>!r.done&&r.choice==='skip'));
});

test('a 20-show collection keeps at most three individual TV writes in flight', async () => {
  const titles = Array.from({ length: 20 }, (_, i) => film({ id: i + 1, title: `Fixture show ${i + 1}` }, 'show'));
  const selection = new ArticleSelection(titles, 'long-guide', fixture().storage);
  selection.selectAll();
  const calls: number[] = [];
  let active = 0, peak = 0;
  await selection.save({
    uid: 'actor', owner: 'reader', isCurrent: () => true, saved: new Set(), watched: new Set(),
    api: {
      ...noMovieWrites,
      assertIdentity() {},
      async save(_owner, title) {
        calls.push(title.id);
        peak = Math.max(peak, ++active);
        await new Promise(resolve => setImmediate(resolve));
        active--;
        return {};
      },
      async log() { throw Error('Unexpected watch'); },
    },
  });
  assert.equal(peak, 3);
  assert.deepEqual(calls, titles.map(title => title.id));
  assert(selection.getSnapshot().rows.every(r => r.done));
});

test('article saves run three at a time, wait for in-flight confirmations and retry only unfinished rows', async () => {
  const titles = [...films, film({id: 557, title: 'Fixture TV'}, 'show'), film({id: 27205, title: 'Fixture series'}, 'show')];
  const { storage } = fixture();
  const selection = new ArticleSelection(titles, 'parallel-guide', storage);
  selection.selectAll();
  selection.choose('movie:348', 'watched', 8);
  const calls: number[] = [], drafts: string[] = [];
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const save = () => selection.save({
    uid: 'actor', owner: 'reader', isCurrent: () => true, saved: new Set(), watched: new Set(),
    api: {
      ...noMovieWrites,
      assertIdentity() {},
      async log(_owner, input, draftId) {
        calls.push(input.movieId);
        drafts.push(draftId);
        if (drafts.length === 1) throw Error('Lost receipt');
        return { id: 'watch' };
      },
      async save(_owner, title) {
        calls.push(title.id);
        return {};
      },
      async saveWatchlistMovies(_uid, _owner, ids) {
        calls.push(...ids);
        await gate;
        return new Set(ids);
      },
    },
  });
  const failed = assert.rejects(save(), /Lost receipt/);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(calls, [348, 1399, 329865]);
  const duplicate = save();
  const restored = new ArticleSelection(titles, 'parallel-guide', storage);
  assert.deepEqual(restored.getSnapshot().rows.map(r => [r.attempted, r.done]), [
    [true, false], [true, false], [true, true], [false, false], [false, false],
  ]);
  release();
  await Promise.all([failed, duplicate]);
  assert.deepEqual(calls, [348, 1399, 329865]);
  assert.deepEqual(selection.getSnapshot().rows.map(r => r.done), [false, true, true, false, false]);
  await save();
  assert.deepEqual(calls, [348, 1399, 329865, 348, 557, 27205]);
  assert.equal(drafts[0], drafts[1]);
  assert(selection.getSnapshot().rows.every(r => r.done));
});

test('an account switch while three writes are in flight prevents later batches and stale confirmations', async () => {
  const titles = Array.from({length: 4}, (_, i) => film({id: i + 1, title: 'Show ' + i}, 'show'));
  const selection = new ArticleSelection(titles, 'switch-guide', fixture().storage);
  selection.selectAll();
  let current = true, calls = 0, release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const pending = selection.save({
    uid: 'actor', owner: 'reader', isCurrent: () => current, saved: new Set(), watched: new Set(),
    api: {
      ...noMovieWrites,
      assertIdentity() {},
      async save() { calls++; await gate; return {}; },
      async log() { throw Error('Unexpected watch'); },
    },
  });
  assert.equal(calls, 3);
  current = false;
  selection.alignOwner('new-actor:new-reader');
  release();
  await assert.rejects(pending, /account changed/);
  assert.equal(calls, 3);
  assert(selection.getSnapshot().rows.every(r => !r.attempted && !r.done && r.choice === 'skip'));
});
test('expired and corrupt drafts never restore selections or permit stale saves',async()=>{
 const f=fixture();f.selection.selectAll();let now=Date.now();const expired=new ArticleSelection(films,'fictional-film-guide',f.storage,()=>now+3*60*60*1000);
 assert(expired.getSnapshot().rows.every(r=>r.choice==='skip'));
 f.data.set('flixie_article_selection_v1:fictional-film-guide','{"version":1,"rows":"invalid"}');
 const corrupt=new ArticleSelection(films,'fictional-film-guide',f.storage);
 assert(corrupt.getSnapshot().rows.every(r=>r.choice==='skip'));
 let time=1;const timed=new ArticleSelection(films,'timed',f.storage,()=>time);timed.selectAll();time+=3*60*60*1000;
 await assert.rejects(timed.save({api:{...noMovieWrites,assertIdentity(){},save:async()=>{throw Error('Must not write');},log:async()=>{throw Error('Must not write');}},uid:'a',owner:'b',isCurrent:()=>true,saved:new Set(),watched:new Set()}),/expired/);
});

test('sign-out clears account-bound drafts while anonymous choices survive signup cancellation',async()=>{
 const previous=globalThis.window,dom=new JSDOM('',{url:'https://www.flixie.co.uk/picks/fixture'});Object.assign(globalThis,{window:dom.window});
 try {
  const bound=new ArticleSelection(films,'bound');bound.choose('movie:348','watchlist');
  await bound.save({api:{...noMovieWrites,async saveWatchlistMovies(){return new Set([348]);},assertIdentity(){},save:async()=>({}),log:async()=>({id:'fixture'})},uid:'fictional:actor',owner:'reader',isCurrent:()=>true,saved:new Set(),watched:new Set()});
  const guest=new ArticleSelection(films,'guest');guest.choose('movie:329865','watchlist');
  clearArticleSelectionsForIdentity('fictional:actor');assert(dom.window.sessionStorage.getItem('flixie_article_selection_v1:bound'));
  clearArticleSelectionsForIdentity('fictional');assert.equal(dom.window.sessionStorage.getItem('flixie_article_selection_v1:bound'),null);
  clearArticleSelectionsForIdentity(null);
  assert(new ArticleSelection(films,'bound').getSnapshot().rows.every(r=>r.choice==='skip'));
  assert.equal(new ArticleSelection(films,'guest').getSnapshot().rows[1].choice,'watchlist');
 }finally{dom.window.close();if(previous)Object.assign(globalThis,{window:previous});else Reflect.deleteProperty(globalThis,'window');}
});

test('25 new movies use one receipt, 26 use two, skipping duplicates and existing bookmarks', async () => {
  for (const size of [25, 26]) {
    const titles = Array.from({length: size + 1}, (_, i) => film({id: i + 1, title: 'Movie ' + i}));
    const f = fixture([...titles, titles[2]]);
    f.selection.selectAll();
    await f.save(new Set(['movie:1']));
    const ids = titles.slice(1).map(item => item.id);
    assert.deepEqual(f.calls.map(call => call.body.movieIds), size === 25 ? [ids] : [ids.slice(0, 25), ids.slice(25)]);
    assert(f.selection.getSnapshot().rows.every(row => row.done));
  }
});

test('a lost receipt is reconciled on explicit retry even after restoring the selection', async () => {
  const {storage} = fixture();
  const calls: string[] = [];
  let attempt = 0;
  const api = new FlixieApi('https://fixture.invalid', () => ({uid: 'actor', token: async () => 'fixture'}), async (url, init) => {
    const path = new URL(String(url));
    calls.push(path.pathname + path.search);
    if (init?.method === 'GET') return Response.json({movieWatchlist: [{movieId: 348}], showWatchlist: []});
    if (++attempt === 1) throw Error('Lost response');
    assert.deepEqual(JSON.parse(String(init?.body)), {movieIds: [329865]});
    return Response.json(receipt([329865]));
  });
  const save = (s: ArticleSelection) => s.save({api, uid: 'actor', owner: 'fictional-reader', saved: new Set(), watched: new Set(), isCurrent: () => true});
  const first = new ArticleSelection(films.slice(0, 2), 'retry', storage);
  first.selectAll();
  await assert.rejects(save(first), /interrupted/);
  assert.equal(calls.length, 1);
  const retry = new ArticleSelection(films.slice(0, 2), 'retry', storage);
  await save(retry);
  const post = '/users/fictional-reader/movies/watchlist?receipt=true';
  assert.deepEqual(calls, [post, '/users/fictional-reader/watchlists?membershipOnly=true', post]);
  assert(retry.getSnapshot().rows.every(row => row.done));
});

test('an account switch before receipt confirmation stops the next movie page', async () => {
  const f = fixture(Array.from({length: 26}, (_, i) => film({id: i + 1})));
  f.selection.selectAll();
  f.hold();
  const pending = f.save();
  await new Promise(resolve => setImmediate(resolve));
  await f.save();
  assert.equal(f.calls.length, 1);
  f.switchAccount();
  f.release();
  await assert.rejects(pending, /account changed/);
  assert.equal(f.calls.length, 1);
  assert(f.selection.getSnapshot().rows.every(row => !row.done));
});

test('movie receipts reject missing, conflicting, duplicate, foreign, removed and unsolicited rows', async () => {
  const valid = receipt([348]).saved[0];
  for (const data of [{}, receipt([]), receipt([348,348]), receipt([557]),
    {saved: [valid], failedMovieIds: [348]}, {saved: [{...valid, removed: true}], failedMovieIds: []},
    {saved: [{...valid, userId: 'other'}], failedMovieIds: []}]) {
    const api = new FlixieApi('https://fixture.invalid', () => ({uid: 'actor', token: async () => 'fixture'}),
      async () => Response.json(data));
    await assert.rejects(api.saveWatchlistMovies('actor', 'fictional-reader', [348]), /confirmed/);
  }
});

test('saved title membership distinguishes media, ignores removals and rejects inconsistent or foreign rows', async () => {
  const read = (body: unknown) => new FlixieApi('https://fixture.invalid',
    () => ({uid: 'actor', token: async () => 'fixture'}), async () => Response.json(body))
    .watchlistMembership('actor', 'reader');
  assert.deepEqual(await read({
    movieWatchlist: [{movieId: 348}, {movieId: 348}],
    showWatchlist: [{showId: 348}],
  }), new Set(['movie:348', 'show:348']));
  assert.deepEqual(await read({
    movieWatchlistWithWatchedStatus: [{userId: 'reader', movie: {id: 348}}, {movieId: 557, removed: true}],
    showWatchlistWithWatchedStatus: [{show: {id: 557}}],
  }), new Set(['movie:348', 'show:557']));
  for (const body of [
    {ownerId: 'other', movieWatchlist: [], showWatchlist: []},
    {movieWatchlist: [{userId: 'other', movieId: 348}], showWatchlist: []},
    {movieWatchlist: [{movieId: 348, movie: {id: 557}}], showWatchlist: []},
    {movieWatchlist: [], showWatchlist: [{showId: -1}]},
    {movieWatchlist: [], showWatchlist: [{movieId: 348}]},
  ]) await assert.rejects(read(body), /Watchlist could not be checked/);
});
