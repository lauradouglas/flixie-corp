import assert from 'node:assert/strict';
import {test} from 'node:test';
import {FlixieApi, SessionChanged} from '../src/web/api';

const owner = 'casey';
const uid = 'fixture';
const signal = () => new AbortController().signal;
const rows = (start: number, size: number) => Array.from({length: size}, (_, i) => {
  const id = start + i + 1;
  return {userId: owner, movieId: id, movie: {id, title: 'Film ' + id}, watched: false};
});
function fixture(read: (url: URL, start: number) => unknown) {
  let current = uid;
  const calls: URL[] = [];
  const api = new FlixieApi('http://127.0.0.1:0', () => ({uid: current, token: async () => 'fixture'}), async input => {
    const url = new URL(String(input));
    calls.push(url);
    const result = read(url, Number(url.searchParams.get('offset')));
    return result instanceof Response ? result : Response.json(result);
  });
  return {api, calls, changeAccount() { current = 'different'; }};
}

test('compact and legacy detailed Watchlist retain 1,007 films and the short TV collection', async () => {
  for (const detailed of [false, true]) {
    const {api, calls} = fixture((url, offset) => {
      if (detailed) assert.equal(url.searchParams.get('includeDetails'), 'true');
      return {
        detailsIncluded: detailed, ...(offset < 1000 ? {nextOffset:offset+500} : {}),
        movieWatchlistWithWatchedStatus: rows(offset, offset < 1000 ? 500 : 7),
        showWatchlistWithWatchedStatus: offset ? [] : [{userId: owner, showId: 1, show: {id:1, title:'TV'}}],
      };
    });
    const titles = detailed ? await api.watchlistDetails(uid,owner) : await api.watchlist(owner);
    assert.equal(titles.length, 1008);
    assert.equal(titles[1006].id, 1007);
    assert.equal(titles[1007].kind, 'show');
    assert.deepEqual(calls.map(url => url.searchParams.get('offset')), [null, '500', '1000']);
  }
});

test('membership keeps the last ID after 5,000 entries and the original query', async () => {
  const {api} = fixture((url, offset) => {
    assert.equal(url.searchParams.get('membershipOnly'), 'true');
    return {movieWatchlist:rows(offset, offset ? 1 : 5000).map(({movieId}) => ({movieId})), showWatchlist:[]};
  });
  const keys = await api.watchlistMembership(uid, owner);
  assert.equal(keys.size, 5001);
  assert.ok(keys.has('movie:5001'));
});

test('no partial results on interrupted, malformed, cross-account or non-advancing pages', async () => {
  const first = {movieWatchlist: rows(0, 500), showWatchlist:[], nextOffset:500};
  for (const bad of [Response.json({}, {status:503}), {showWatchlist:[]}, {...first, nextOffset: 499}]) {
    const {api} = fixture((_, offset) => offset ? bad : first);
    await assert.rejects(api.watchlist(owner));
  }
  const {api, changeAccount} = fixture((_, offset) => {
    if (offset) changeAccount();
    return offset ? {...first, nextOffset:null} : first;
  });
  await assert.rejects(api.watchlist(owner), SessionChanged);
});

test('a full final page and servers ignoring offset return each watch once', async () => {
  for(const legacy of [true,false]) {
    const {api, calls} = fixture((_, start) => legacy ? {items:rows(0,500)} :
      {items:rows(start, start===1000 ? 0 : 500)});
    const items = await api.watchSoon();
    assert.equal(items.length, legacy ? 500 : 1000);
    assert.equal(calls.length, legacy ? 2 : 3);
    assert.equal(items.at(-1)?.id, items.length);
  }
});

test('per-film history, favourite people and directories keep later entries', async () => {
  const {api} = fixture((url, offset) => {
    if (url.pathname.endsWith('/watches')) return rows(offset, offset===400 ? 101 : 200).map(row =>
      ({...row, id:'entry-'+row.movieId, movieId:348, movie:{id:348,title:'Alien'}}));
    if (url.pathname.endsWith('/friends')) return offset ? {items:[{id:'last',username:'Alex'}]} : {items:[],nextOffset:500};
    return {id:owner,externalId:uid, favoritePeople:rows(offset,offset ? 1 : 500).map(row=>({id:row.movieId})),
      ...(!offset && {nextLibraryOffset:500})};
  });
  assert.equal((await api.movieWatchHistory(uid,owner,348,signal())).length,501);
  assert.equal((await api.favouritePeople(uid,owner)).at(-1)?.id,501);
  assert.equal((await api.profileFriends()).at(-1)?.id,'last');
});

test('movie activity can cross an empty friend window and additional list pages', async () => {
  const {api, calls} = fixture((url, offset) => {
    if (!offset) return {reviewCount:4, items:[], nextOffset:500};
    if (!url.searchParams.has('listOffset')) return {items:[{user:{id:'friend',username:'Alex'},watched:true}],nextListOffset:100};
    return {items:[]};
  });
  const result = await api.movieFriendDetails(348,uid,owner,signal());
  assert.equal(result.reviewCount,4);
  assert.equal(result.opinions.friends.length,1);
  assert.deepEqual(calls.map(url=>url.searchParams.get('offset')),[null,'500','500']);
});

test('cast sorting and photo deduplication run after byte-limited pages are joined', async () => {
  const {api} = fixture((url,offset) => {
    const more = offset ? {} : {nextOffset:317};
    const part = rows(offset,offset ? 200 : 317);
    if (url.pathname.endsWith('/credits')) return {...more,
      cast:part.map(({movieId})=>({id:movieId, name:'Actor '+movieId,order:518-movieId})),crew:[]};
    assert.equal(url.searchParams.get('view'),'gallery');
    return {...more, backdrops:part.map(({movieId})=>({imageUrl:'/'+movieId+'.jpg'})), posters:[]};
  });
  const credits = await api.credits(348,'show');
  assert.equal(credits.cast.length,517);
  assert.equal(credits.cast[0].id,517);
  const images = await api.images(348,'movie',signal(),'gallery');
  assert.ok(Array.isArray(images));
  assert.equal(images.length,517);
});
