import { test } from "node:test";
import assert from "node:assert/strict";
import {
  FlixieApi,
  ApiError,
  SessionChanged,
  type Identity,
} from "../src/web/api";
import { makeConfig } from "../src/web/config";
import { account, avatarBorder, film, watchlist } from "../src/web/models";
import { parseRoute, safeNext } from "../src/web/routing";
const local = "http://127.0.0.1:3000";
const identity: Identity = {
  uid: "local-alex",
  token: async (force) => (force ? "fresh" : "current"),
};
const reply = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json" },
  });
test('Home requests one Continue Watching summary and three activities while Friends keeps its longer list', async () => {
  const paths: string[] = [];
  const episode = {id: 213, seasonNumber: 2, episodeNumber: 13, airDate: '2025-12-01'};
  let next: unknown = episode;
  const api = new FlixieApi(local, () => identity, async (url, init) => {
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer current');
    const path = String(url).slice(local.length);
    paths.push(path);
    return reply(path.includes('continue-watching') ? [{
      showId: 4, name: 'The Diplomat', watchedEpisodes: 12, totalEpisodes: 20, quickProgress: {nextEpisode: next},
    }] : []);
  });
  assert.deepEqual((await api.continued('alex'))[0].next, episode);
  await api.friends('alex', 3);
  await api.friends('alex');
  assert.deepEqual(paths, [
    '/users/alex/shows/continue-watching?limit=1',
    '/friends/alex/activity-lists?days=14&limit=3',
    '/friends/alex/activity-lists?days=14&limit=20',
  ]);
  for (next of [null, {...episode, id:0}, {...episode, seasonNumber:-1}, {...episode, airDate:'2026-02-30'}])
    assert.equal((await api.continued('alex'))[0].next, null);
});

test('member Home keeps up to twelve distinct posters in verified weekly movie chart order', async () => {
  const api = new FlixieApi(local, () => identity, async (url, init) => {
    assert.equal(String(url), local + '/trending/movie/week');
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer current');
    return reply([
      {id:1,name:'TV',mediaType:'SHOW',poster:'/tv.jpg'},
      {id:2,name:'Bad poster',poster:'https://example.invalid/file.jpg'},
      {id:348,name:'Alien',mediaType:'MOVIE',poster:'/alien.jpg',releaseDate:'Fri May 25 1979',overview:'A crew in deep space.',vote_average:8.2,genres:['Horror'],reviews:['PRIVATE'],
        backdropPath:'/alien-scene.jpg',runtime:117},
      {id:348,name:'Duplicate',poster:'/duplicate.jpg'},
      {id:157336,title:'Interstellar',posterPath:'/space.jpg',releaseDate:'2014-11-07',
        backdropPath:'https://example.invalid/bad.jpg',runtime:-1,genres:[false]},
      {id:3,name:'Obsession',poster:'/obsession.jpg'}, {id:4,name:'The Odyssey',poster:'/odyssey.jpg'},
      ...Array.from({length:10}, (_,i) => ({id:5+i,name:`Movie ${5+i}`,poster:`/film-${5+i}.jpg`})),
    ]);
  });
  const films = await api.trendingMovies(new AbortController().signal);
  assert.deepEqual(films.slice(0,3).map(item => [item.kind,item.title]), [['movie','Alien'],['movie','Interstellar'],['movie','Obsession']]);
  assert.deepEqual(films.map(item => item.id),[348,157336,3,4,5,6,7,8,9,10,11,12]);
  assert.equal(films[3].title,'The Odyssey');
  assert.equal(films[0].releaseDate,'1979');
  assert.equal(films[1].releaseDate,'2014-11-07');
  assert.equal(films[0].overview,'A crew in deep space.');
  assert.equal(films[0].score,8.2);
  assert.deepEqual(films[0].genres,['Horror']);
  assert.equal(films[0].raw.backdropPath,'/alien-scene.jpg');
  assert.equal(films[0].runtime,117);
  assert.equal(films[1].raw.backdropPath,'');
  assert.equal(films[1].runtime,null);
  assert.deepEqual(films[1].genres,[]);
  assert(!JSON.stringify(films[0]).includes('PRIVATE'));
});

test('website registration overrides supplied platform and never depends on analytics', async () => {
  let creates = 0;
  const api = new FlixieApi(local, () => identity, async (url, init) => {
    assert.equal(String(url), local + '/users/');
    assert.equal(init?.method, 'POST');
    assert.deepEqual(JSON.parse(String(init?.body)), {firstName:'Casey',signupPlatform:'web'});
    creates++;
    return reply({id:'fictional-casey'});
  });
  await api.createProfile({firstName:'Casey',signupPlatform:'ios'});
  assert.equal(creates,1);
});
test("local frontend cannot connect to production services", () => {
  assert.equal(
    makeConfig({ DEV: true }, "127.0.0.1").firebase.projectId,
    "demo-flixie-local",
  );
  assert.throws(() => makeConfig({ DEV: true }, "www.flixie.co.uk"));
  assert.throws(() =>
    makeConfig(
      { DEV: true, VITE_FLIXIE_API_URL: "https://production.example" },
      "localhost",
    ),
  );
  assert.throws(() =>
    makeConfig(
      { MODE: "production", VITE_FLIXIE_API_URL: local },
      "www.flixie.co.uk",
    ),
  );
});
test("the website production build has the registered Flixie Firebase web app without private build environment values", () => {
  const config = makeConfig({ MODE: "production" }, "www.flixie.co.uk");
  assert.equal(config.local, false);
  assert.equal(config.firebase.projectId, "flixie-9a8eb");
  assert.equal(config.firebase.appId, "1:1093787683868:web:cbfb38400d174042e963d9");
  assert.equal(config.firebase.authDomain, "flixie-9a8eb.firebaseapp.com");
  assert.match(config.firebase.apiKey, /^AIza[\w-]+$/);
  assert.equal(new URL(config.apiUrl).protocol, "https:");
});
test("shared links and sign-in continuation retain the title and reject external destinations", () => {
  assert.deepEqual(parseRoute("/shows/15621"), {
    page: "title",
    id: 15621,
    kind: "show",
  });
  assert.equal(parseRoute("/movies/2147483648").page, "home");
  assert.equal(safeNext("/movies/348"), "/movies/348");
  for (const value of [
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "/app/../../evil",
  ])
    assert.equal(safeNext(value), "/app");
});
test("real watchlist response preserves both media types and filters removed items", () => {
  const items = watchlist({
    movieWatchlistWithWatchedStatus: [
      { movie: { id: 348, title: "Alien" } },
      { removed: true, movie: { id: 2 } },
    ],
    showWatchlistWithWatchedStatus: [
      { show: { id: 15621, name: "The Newsroom" } },
    ],
  });
  assert.deepEqual(
    items.map(({ id, kind, title }) => ({ id, kind, title })),
    [
      { id: 348, kind: "movie", title: "Alien" },
      { id: 15621, kind: "show", title: "The Newsroom" },
    ],
  );
});
test("scores follow the app’s twenty-vote threshold and name the source", () => {
  const title = {
    id: 348,
    voteAverage: 9,
    voteCount: 19,
    tmdbVoteAverage: 8.2,
    tmdbVoteCount: 500,
  };
  assert.equal(film(title).scoreSource, "TMDB");
  assert.equal(film({ ...title, voteCount: 20 }).scoreSource, "Flixie");
  assert.equal(film({ ...title, voteCount: 20, voteAverage: 11 }).score, 8.2);
  assert.equal(film({ id: 1, tmdbVoteAverage: 0 }).score, null);
});
test("avatar preference requires the user’s earned border and honours no border", () => {
  assert.equal(
    avatarBorder(["OG_USER", "VERIFIED", "FRAME:VERIFIED"]),
    "VERIFIED",
  );
  assert.equal(avatarBorder(["OG_USER", "FRAME:FOUNDER"]), "OG_USER");
  assert.equal(avatarBorder(["OG_USER", "FRAME:NONE"]), "");
  assert.equal(
    avatarBorder(["BORDER_CHRISTMAS_LIGHTS", "FOUNDER"]),
    "BORDER_CHRISTMAS_LIGHTS",
  );
  assert.throws(() =>
    account({ id: "private-person", externalId: "different" }, "local-alex"),
  );
});
test("a refreshed token is retried once after 401", async () => {
  const auth: string[] = [];
  const api = new FlixieApi(
    local,
    () => identity,
    async (_url, init) => {
      auth.push(
        String((init?.headers as Record<string, string>).Authorization),
      );
      return auth.length === 1 ? reply({}, 401) : reply({ ok: true });
    },
  );
  assert.deepEqual(await api.request("/users/me/terms"), { ok: true });
  assert.deepEqual(auth, ["Bearer current", "Bearer fresh"]);
});
test("network failure never automatically repeats a diary write", async () => {
  let count = 0;
  const api = new FlixieApi(
    local,
    () => identity,
    async () => {
      count++;
      throw new TypeError("offline");
    },
  );
  await assert.rejects(
    api.log("alex", {
      movieId: 348,
      watchedAt: "2026-11-14T12:00:00Z",
      rating: 9,
      recommended: true,
      notes: "Private",
      watchedAtCinema: false,
    }, crypto.randomUUID()),
    ApiError,
  );
  assert.equal(count, 1);
});
test("successful diary receipt does not need nested movie data", async () => {
  let body: Record<string, unknown> = {};
  const api = new FlixieApi(
    local,
    () => identity,
    async (url, init) => {
      assert.equal(String(url), local + "/watch-requests/log-watch");
      body = JSON.parse(String(init?.body));
      return reply({ id: "watch-1" }, 201);
    },
  );
  await api.log("alex", {
    movieId: 348,
    watchedAt: "2026-11-14T12:00:00Z",
    rating: 9,
    recommended: true,
    notes: "Private",
    watchedAtCinema: true,
  }, crypto.randomUUID());
  assert.equal(body.movieId, 348);
  assert.equal(body.rating, 9);
  assert.equal(body.notes, "Private");
});
test("account changes discard an in-flight private response", async () => {
  let active: Identity | null = identity;
  const api = new FlixieApi(
    local,
    () => active,
    async () => {
      active = { uid: "robin", token: async () => "" };
      return reply({ private: true });
    },
  );
  await assert.rejects(api.request("/users/alex/watchlists"), SessionChanged);
});
test('member title reviews reject an account change and never substitute the guest preview on failure', async () => {
  let current: Identity | null = identity;
  const paths: string[] = [];
  const api = new FlixieApi(local, () => current, async url => {
    paths.push(String(url));
    if (paths.length === 1) return reply({}, 503);
    current = null;
    return reply([{ id: 'late-review', body: 'For the previous viewer' }]);
  });
  await assert.rejects(api.titleReviews(348, 'movie', 'another-uid'), SessionChanged);
  await assert.rejects(api.titleReviews(348, 'movie', identity.uid), ApiError);
  await assert.rejects(api.titleReviews(348, 'movie', identity.uid), SessionChanged);
  assert.deepEqual(paths, [local + '/users/MOVIE/348/reviews?page=true', local + '/users/MOVIE/348/reviews?page=true']);
});
test("guest metadata omits reviews and bearer token; save uses the show endpoint", async () => {
  const calls: { path: string; init: RequestInit | undefined }[] = [];
  const api = new FlixieApi(
    local,
    () => identity,
    async (url, init) => {
      calls.push({ path: String(url), init });
      return reply({ id: 348, title: "Alien" });
    },
  );
  await api.title(348, "movie");
  assert.ok(
    calls[0].path.endsWith(
      "/movies/id/348?includeReviews=false&includeTmdbRating=true",
    ),
  );
  assert.equal(
    (calls[0].init?.headers as Record<string, string>).Authorization,
    undefined,
  );
  await api.save(
    "alex",
    film({ id: 15621, name: "The Newsroom" }, "show"),
    true,
  );
  assert.ok(calls[1].path.endsWith("/users/alex/show/watchlist/15621"));
  assert.equal(calls[1].init?.method, "POST");
});

test("download prompt chooses the correct mobile store and defers to Safari’s native banner", async () => {
  const { mobilePromptDevice } = await import("../src/web/appPrompt");
  assert.equal(
    mobilePromptDevice("Mozilla Android Chrome Safari", "Linux", 5, 390),
    "android",
  );
  assert.equal(
    mobilePromptDevice("Mozilla iPhone Safari", "iPhone", 5, 390),
    null,
  );
  assert.equal(
    mobilePromptDevice("Mozilla iPhone CriOS Safari", "iPhone", 5, 390),
    "ios",
  );
  assert.equal(
    mobilePromptDevice("Mozilla Macintosh Safari", "MacIntel", 0, 1440),
    null,
  );
});

test("a Firebase account without a Flixie profile can complete registration, while service failures remain errors", async () => {
  const missing = new FlixieApi(
    local,
    () => identity,
    async () => reply({ error: "User not found" }, 404),
  );
  assert.equal(await missing.profile(identity.uid), null);
  const unavailable = new FlixieApi(
    local,
    () => identity,
    async () => reply({}, 503),
  );
  await assert.rejects(unavailable.profile(identity.uid), ApiError);
});

test("cast portraits preserve actual roles, ordering and unique people", async () => {
  const { castMembers } = await import("../src/web/titleDetails");
  const cast = castMembers({
    castMembers: [
      {
        id: 2,
        name: "Second actor",
        character: "Ian",
        profileImage: "/ian.jpg",
        order: 2,
      },
      {
        id: 1,
        name: "First actor",
        character: "Bear",
        profileImage: "https://image.tmdb.org/t/p/w185/bear.jpg",
        order: 0,
      },
      { id: 1, name: "Duplicate" },
      { id: 0, name: "Invalid" },
      { id: 2147483648, name: "Outside person route range" },
    ],
  });
  assert.deepEqual(
    cast.map((person) => person.name),
    ["First actor", "Second actor"],
  );
  assert.equal(cast[0].character, "Bear");
  assert.equal(cast[0].portrait, "https://image.tmdb.org/t/p/w185/bear.jpg");
});
test("photo gallery distinguishes full poster artwork from real movie stills", async () => {
  const { titlePhotos } = await import("../src/web/titleDetails");
  const photos = titlePhotos({
    backdrops: [
      { imageUrl: "/scene.jpg", width: 1920, height: 1080 },
      { imageUrl: "/scene.jpg" },
      { imageUrl: "javascript:alert(1)" },
    ],
    posters: [{ file_path: "/poster.jpg", width: 1000, height: 1500 }],
    logos: [{ imageUrl: "/logo.png" }],
  });
  assert.deepEqual(
    photos.map((photo) => photo.kind),
    ["still", "poster"],
  );
  assert.equal(photos[1].width, 1000);
  assert.equal(photos[1].height, 1500);
});
test("friend opinions retain their own badge borders and never carry unmarked snippets or infer recommendations", async () => {
  const { friendOpinions } = await import("../src/web/titleDetails");
  const opinions = friendOpinions({
    friends: [
      {
        userId: "jamie",
        username: "Jamie",
        rating: 9,
        watched: true,
        recommends: false,
        profileBadges: ["OG_USER", "FRAME:OG_USER"],
        reviewSnippet: "PRIVATE SPOILER",
      },
      {
        userId: "robin",
        username: "Robin",
        rating: null,
        watched: true,
        recommends: true,
        profileBadges: ["VERIFIED"],
      },
      {
        userId: "inactive",
        username: "No activity",
        rating: null,
        recommends: false,
      },
    ],
  });
  assert.equal(opinions.friends.length, 2);
  assert.equal(opinions.average, 9);
  assert.equal(opinions.ratedCount, 1);
  assert.equal(opinions.watchedCount, 2);
  assert.equal(opinions.recommendedCount, 1);
  assert.equal(opinions.friends[0].recommends, false);
  assert.deepEqual(opinions.friends[0].person.profileBadges, [
    "OG_USER",
    "FRAME:OG_USER",
  ]);
  assert.doesNotMatch(
    JSON.stringify(opinions),
    /PRIVATE SPOILER|reviewSnippet/,
  );
});
test('movie activity counts people once, keeps unscored friends and groups diverse ratings without inferring votes', async () => {
  const { friendOpinions } = await import('../src/web/titleDetails');
  const { movieFriendGroups } = await import('../src/web/movieFriendGroups');
  const opinions = friendOpinions({friends: [
    ...[10, 9, 8, 7, 6, 1].map(rating => ({userId: String(rating), rating})),
    {userId: '10', rating: 10},
    {userId: 'repeat', watchCount: 2, onWatchlist: true, favorited: true},
    {userId: 'saved', onWatchlist: true},
    {userId: 'bad', watchCount: 2.5, favorited: 'yes', onWatchlist: 1},
  ]});
  assert.equal(opinions.friends.length, 8);
  assert.equal(opinions.watchedCount, 1);
  assert.equal(opinions.ratedCount, 6);
  assert.equal(opinions.recommendedCount, 0);
  const groups = movieFriendGroups(opinions.friends);
  assert.deepEqual(groups.ratings.map(g => [g.label, g.friends.length]),
    [['9–10/10', 2], ['7–8/10', 2], ['1–6/10', 2], ['Unrated', 2]]);
  assert.deepEqual(groups.activity.map(g => [g.label, g.friends.length]),
    [['Favourites', 1], ['Rewatched', 1], ['On watchlist', 2]]);
});

test("public movie credits and gallery requests do not send account credentials", async () => {
  const calls: RequestInit[] = [];
  const api = new FlixieApi(
    local,
    () => identity,
    async (url, init) => {
      calls.push(init ?? {});
      return String(url).endsWith("/credits")
        ? reply({
            castMembers: [{ id: 1, name: "Actor", profileImage: "/actor.jpg" }],
            crewMembers: [{ job: "Director", name: "Director" }],
          })
        : reply({ backdrops: [{ imageUrl: "/scene.jpg" }] });
    },
  );
  assert.equal((await api.credits(1339713, "movie")).cast[0].name, "Actor");
  assert.equal((await api.images(1339713, "movie"))[0].kind, "still");
  for (const call of calls)
    assert.equal(
      (call.headers as Record<string, string>).Authorization,
      undefined,
    );
});
test("a signed-out visitor cannot request private title friends", async () => {
  let calls = 0;
  const api = new FlixieApi(
    local,
    () => null,
    async () => {
      calls++;
      return reply({});
    },
  );
  await assert.rejects(api.titleFriends(1339713, "movie"), ApiError);
  assert.equal(calls, 0);
});
test("movie and show friends use their authenticated title scope and reject a different title", async () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  const api = new FlixieApi(
    local,
    () => identity,
    async (url, init) => {
      calls.push({ url: String(url), init });
      return String(url).endsWith("/shows/friend-recommendations")
        ? reply({
            items: [
              {
                showId: 15621,
                friends: [
                  {
                    userId: "watched-only",
                    username: "Friend",
                    watched: true,
                    profileBadges: ["FOUNDER"],
                  },
                ],
              },
            ],
          })
        : reply({ movieId: "1339713", friends: [] });
    },
  );
  await api.titleFriends(1339713, "movie");
  assert.ok(calls[0].url.endsWith("/movies/1339713/friend-recommendation?includeActivity=true"));
  assert.equal(
    (calls[0].init?.headers as Record<string, string>).Authorization,
    "Bearer current",
  );
  const show = await api.titleFriends(15621, "show");
  assert.equal(show.friends[0].watched, true);
  assert.deepEqual(JSON.parse(String(calls[1].init?.body)), {
    showIds: [15621],
  });
  await assert.rejects(api.titleFriends(348, "movie"), ApiError);
});

test('signed-in review pages reject an invalid total, item identity or continuation', async () => {
  const page = {items: [{id: 'review'}], nextCursor: 'next', total: 5};
  for (const data of [{...page, total: -1}, {...page, total: undefined}, {...page, items: [{}]},
    {...page, items: []}, {...page, nextCursor: 12}, {...page, nextCursor: ' '}]) {
    const api = new FlixieApi(local, () => identity, async () => reply(data));
    await assert.rejects(api.titleReviews(348, 'movie', identity.uid), ApiError);
  }
});

test('movie detail maps unique opinions, private badges and flags without counting list entries', async () => {
  const paths: string[] = [];
  const user = {id:'casey',username:'Casey',avatar:{storagePath:'casey.png'},profileBadges:[{badge:'OG_USER'}]};
  const items = [
    {user, list:{id:'shared'}},
    {user:{id:'list-only'},list:{id:'another'}},
    {user, rating:9, reviewed:true, recommended:false, watchCount:3, favorited:true, reviewSnippet:'Spoiler'},
    {user, rating:2},
    {user:{id:'sam',username:'Sam'},rating:5,reviewed:false,recommended:true,onWatchlist:true},
  ];
  const api = new FlixieApi(local, () => identity, async (url,init) => {
    paths.push(String(url).slice(local.length));
    assert.equal(new Headers(init?.headers).get('Authorization'),'Bearer current');
    assert.equal(init?.cache,'no-store');
    return reply({items,reviewCount:0});
  });
  const {opinions,reviewCount} = await api.movieFriendDetails(348,identity.uid,'owner/id',new AbortController().signal);
  assert.deepEqual(paths,['/movies/id/348/friends-activity?userId=owner%2Fid&view=detail']);
  assert.equal(reviewCount,0);
  const {friendOpinions} = await import('../src/web/titleDetails');
  assert.deepEqual(opinions,friendOpinions({friends:[
    {userId:'sam',username:'Sam',rating:5,recommends:true,onWatchlist:true},
    {...user,rating:9,recommends:false,watchCount:3,favorited:true},
  ]}));
  assert.deepEqual(opinions.friends[1].person.profileBadges,['OG_USER']);
  assert.equal(opinions.average,7);
});

test('ambiguous review recommendations use the original rating decision and reuse the detail count', async () => {
  const paths: string[] = [];
  const api = new FlixieApi(local, () => identity, async url => {
    paths.push(String(url).slice(local.length));
    if (String(url).includes('friends-activity')) return reply({reviewCount:7,items:[
      {user:{id:'rated'},reviewed:true,rating:5,recommended:true},
      {user:{id:'review-only'},reviewed:true,rating:9,recommended:true},
    ]});
    return reply({movieId:348,friends:[
      {userId:'review-only',rating:9,recommends:true},
      {userId:'rated',rating:5,recommends:null},
    ]});
  });
  const {opinions,reviewCount} = await api.movieFriendDetails(348,identity.uid,'owner',new AbortController().signal);
  assert.equal(reviewCount,7);
  assert.deepEqual(opinions.friends.map(f => [f.person.id,f.rating,f.recommends]),
    [['review-only',9,true],['rated',5,false]]);
  assert.deepEqual(paths,['/movies/id/348/friends-activity?userId=owner&view=detail',
    '/movies/348/friend-recommendation?includeActivity=true']);
});

test('only unsupported movie detail needs both original reads, and an unavailable count stays unknown', async () => {
  const paths: string[] = [];
  let response = () => reply({items:[], reviewCount:4});
  const api = new FlixieApi(local, () => identity, async url => {
    const path = String(url).slice(local.length);
    paths.push(path);
    if (path.includes('friends-activity')) return response();
    if (path.includes('friend-summary')) return reply({reviewCount:2});
    return reply({movieId:348,friends:[{userId:'sam',watched:true}]});
  });
  const load = () => api.movieFriendDetails(348,identity.uid,'owner',new AbortController().signal);
  assert.equal((await load()).reviewCount,4);
  for (const reviewCount of [undefined,null,-1,0.5,'3']) {
    response = () => reply({items:[],reviewCount});
    assert.equal((await load()).reviewCount,null);
  }
  assert.equal(paths.length,6);
  for (response of [() => reply([]),() => reply({},404),() => reply({},405)]) {
    paths.length = 0;
    const details = await load();
    assert.equal(details.reviewCount,2);
    assert.equal(details.opinions.watchedCount,1);
    assert.deepEqual(paths.slice(1).sort(),['/movies/348/friend-recommendation?includeActivity=true',
      '/movies/348/friend-summary?includeReviewCount=true']);
  }
  paths.length = 0;
  response = () => reply({},403);
  await assert.rejects(load(),ApiError);
  await assert.rejects(api.movieFriendDetails(348,'someone-else','owner',new AbortController().signal),SessionChanged);
  assert.equal(paths.length,1);
});

test('show progress belongs to friends and only shared ratings and reviews reach Around Flixie', async () => {
  const {activityTarget, reactionKey} = await import('../src/web/reactionState');
  const {progressLabel,activity} = await import('../src/web/models');
  const linked = {id:'viewing', type:'watched_movie', userId:'maya', movie:{id:348, title:'Alien'},
    review:{watchEntryId:'viewing',userId:'maya',movieId:348,body:'The ending',containsSpoilers:true}};
  assert.deepEqual(activity(linked).review, {body:'The ending',spoiler:true});
  assert.equal(activity({...linked,id:'separate-rewatch'}).review,undefined);
  const progress = {seasonNumber: 2, episodeNumber: 4};
  const author = {userId: 'maya', username: 'Maya', profileBadges: ['FOUNDER']};
  const post = {...author, id: 'show', show: {id: 15621, title: 'The Newsroom'}};
  const writes: [string, string | null][] = [];
  const api = new FlixieApi(local, () => identity, async (url, init) => {
    const path = String(url).slice(local.length);
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer current');
    const data = JSON.parse(String(init?.body ?? '{}'));
    if (path.startsWith('/friends/mine/activity-lists')) return reply([{...post, type:'show_progress', ...progress}]);
    if (path === '/shows/friend-recommendations') return reply({items:[{showId:15621,
      friends:[{...author, episodeProgress:progress}, {userId:'invalid',episodeProgress:{...progress,episodeNumber:0}}]}]});
    if (path.startsWith('/community/activity?audience=discover')) return reply({items:[
      {...post, type:'show_progress', ...progress}, {...post, type:'movie-list-added'},
      {...post, type:'show_review', body:'Hidden', containsSpoilers:true}, {...post,id:'rating',type:'show-rating', rating:8}
    ]});
    if (path === '/community/activity-state') return reply({items:[
      {...data.targets[0], reactions:{counts:{'🔥':2},mine:'🔥'}},
      {...data.targets[1], community:false, reactions:{counts:{'🔥':9}}}
    ]});
    assert.equal(init?.method, 'PUT');
    writes.push([path, data.reaction]);
    return reply({counts:{},mine:data.reaction});
  });
  const opinions = await api.titleFriends(15621, 'show');
  assert.equal(opinions.watchedCount, 0);
  assert.equal(opinions.friends.length,1);
  assert.equal(progressLabel(opinions.friends[0].progress!), 'Got to season 2, episode 4');
  const [milestone] = await api.friends('mine');
  assert.deepEqual(milestone.progress, opinions.friends[0].progress);
  assert.equal(activityTarget(milestone, true), null);
  const posts = await api.aroundFlixie();
  assert.deepEqual(posts.map(p=>p.kind), ['show_review','show-rating']);
  assert.equal(posts[0].review?.spoiler, true);
  const targets = posts.map(post=>activityTarget(post, true)!);
  const state = await api.activityReactions(targets);
  assert.equal(state.size, 1);
  assert.equal(state.get(reactionKey(targets[0]))?.mine, '🔥');
  await api.reactToActivity(activityTarget(milestone,false)!, '❤️');
  await api.reactToActivity(targets[0], null);
  assert.deepEqual(writes, [['/friends/activity-reactions/maya','❤️'],['/community/reactions/maya/show-review/show',null]]);
});
