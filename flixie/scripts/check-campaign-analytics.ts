import assert from 'node:assert/strict';
import { campaignFromSearch, hasCampaignTags } from '../src/campaign';
import { WebsiteAnalytics, storeFromLink, websiteAnalyticsConfig } from '../src/websiteAnalytics';
const search = '?utm_source=instagram&utm_medium=paid_social&utm_campaign=launch&utm_content=diary_carousel&code=SECRET&fbclid=SECRET';
assert.deepEqual(campaignFromSearch(search), { utm_source: 'instagram', utm_medium: 'paid_social', utm_campaign: 'launch', utm_content: 'diary_carousel' });
assert.equal(campaignFromSearch('?utm_source=private@email.test'), null);
assert.equal(campaignFromSearch('?utm_source=Instagram&utm_content=private@email.test')?.utm_content, 'unknown');
assert.equal(hasCampaignTags('?utm_campaign=unrecognised'), true);
assert.equal(hasCampaignTags('?code=secret'), false);
const values = new Map<string, string>();
const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); }, removeItem: (key: string) => { values.delete(key); } };
const emitted: { name: string; properties: unknown }[] = [];
let loaded = 0, optedIn = 0, optedOut = 0;
const sdk = { init: () => {}, capture: (name: string, properties: unknown) => { emitted.push({ name, properties }); }, opt_in_capturing: () => { optedIn++; }, opt_out_capturing: () => { optedOut++; } };
const load = async () => { loaded++; return sdk as never; };
const analytics = new WebsiteAnalytics(storage, { search, pathname: '/download' }, load, true);
await analytics.start('download');
analytics.storeClicked('https://play.google.com/store/apps/details?id=com.flixie.app');
assert.equal(loaded, 0); assert.equal(emitted.length, 0); assert.equal(values.size, 0);
await analytics.choose('accepted');
await analytics.start('download'); // StrictMode/remount does not duplicate visits.
analytics.storeClicked('https://play.google.com/store/apps/details?id=com.flixie.app');
assert.deepEqual(emitted.map(event => event.name), ['website_page_viewed', 'website_campaign_landed', 'website_store_clicked']);
assert.equal(loaded, 1); assert.equal(optedIn, 1);
assert.deepEqual(emitted[2].properties, { page: 'download', utm_source: 'instagram', utm_medium: 'paid_social', utm_campaign: 'launch', utm_content: 'diary_carousel', store: 'android' });
assert.ok(!JSON.stringify(emitted).includes('SECRET'));
const restored = new WebsiteAnalytics(storage, { search: '', pathname: '/film-diary' }, load, true);
await restored.start('diary');
assert.equal(emitted.at(-1)?.name, 'website_page_viewed');
assert.equal((emitted.at(-1)?.properties as Record<string, unknown>).utm_source, 'instagram');
await analytics.choose('declined');
const count = emitted.length;
analytics.storeClicked('https://apps.apple.com/app/id6779375028');
await analytics.start('home');
assert.equal(emitted.length, count); assert.equal(optedOut, 1);
assert.equal(values.has('flixie_website_campaign_v1'), false);
await analytics.choose('accepted');
analytics.storeClicked('https://apps.apple.com/app/id6779375028');
assert.ok(!('utm_source' in (emitted.at(-1)!.properties as Record<string, unknown>)));
assert.equal(storeFromLink('https://apps.apple.com/app/id6779375028'), 'ios');
assert.equal(storeFromLink('https://play.google.com/store/apps/details?id=com.other.app'), null);
assert.equal(storeFromLink('https://evil.example/https://apps.apple.com/app/id6779375028'), null);
const beforeSend = websiteAnalyticsConfig.before_send as (event: unknown) => { properties: object } | null;
assert.equal(beforeSend({ event: '$autocapture', properties: { text: 'SECRET' } }), null);
assert.deepEqual(beforeSend({ event: 'website_store_clicked', properties: { page: 'download', store: 'ios', '$current_url': 'SECRET', '$referrer': 'SECRET', email: 'SECRET' } })?.properties, { page: 'download', store: 'ios' });
let resolveLoad!: (value: never) => void;
const delayed = new WebsiteAnalytics(storage, { search, pathname: '/download' }, () => new Promise(resolve => { resolveLoad = resolve; }), true);
const pending = delayed.start('download');
await delayed.choose('declined');
resolveLoad(sdk as never); await pending;
assert.equal(emitted.length, count + 2); // Reaccept above added a Home view and one store click.
values.set('flixie_website_analytics_v3', 'accepted');
values.set('flixie_website_campaign_v1', JSON.stringify({ utm_source: 'instagram', captured_at: '2000-01-01' }));
const expired = new WebsiteAnalytics(storage, { search: '', pathname: '/download' }, load, true);
await expired.start('download');
assert.ok(!('utm_source' in (emitted.at(-1)!.properties as Record<string, unknown>)));
const offline = new WebsiteAnalytics(storage, { search, pathname: '/download' }, async () => { throw new Error('offline'); }, true);
await offline.start('download');
assert.equal(offline.choice, 'accepted');
const local = new WebsiteAnalytics(storage, { search, pathname: '/download' }, load, false);
const loadCount = loaded; await local.start('download'); assert.equal(loaded, loadCount);
console.log('Campaign privacy, consent, SDK failure, expiry, source/creative, store clicks, restart and redirect-policy checks passed.');

assert.equal(campaignFromSearch('?utm_source=instagram&utm_medium=paid_social&utm_campaign=diary_first_boost')?.utm_campaign, 'diary_first_boost');

assert.equal(campaignFromSearch('?utm_source=instagram&utm_content=diary_video')?.utm_content, 'diary_video', 'Existing video links remain recognised');

// Sign-up surface is determined here, without form data or account metadata.
const signupEmitted: { name: string; properties: Record<string, unknown> }[] = [];
const signupValues = new Map<string, string>();
const signupStorage = {
  getItem: (key: string) => signupValues.get(key) ?? null,
  setItem: (key: string, value: string) => { signupValues.set(key, value); },
  removeItem: (key: string) => { signupValues.delete(key); },
};
const signupSdk = {
  init: () => {}, opt_in_capturing: () => {}, opt_out_capturing: () => {},
  capture: (name: string, properties: Record<string, unknown>) => { signupEmitted.push({ name, properties }); },
};
const signup = new WebsiteAnalytics(signupStorage, { search: '', pathname: '/join' }, async () => signupSdk as never, true);
for (const choice of ['unknown', 'declined'] as const) {
  if (choice === 'declined') await signup.choose(choice);
  signup.capture('website_signup_completed');
  assert.equal(signupEmitted.length, 0);
}
await signup.choose('accepted');
assert.deepEqual(signupEmitted.map(event => event.name), ['website_page_viewed'], 'No replay after allowing analytics');
for (const auth_method of ['email', 'google', 'apple'] as const) {
  for (const event of ['website_signup_viewed', 'website_signup_started', 'website_signup_completed']) {
    // Simulate an untyped caller; it cannot change the recorded surface or send PII.
    const properties = { auth_method, entry_point: 'navigation' as const, signup_platform: 'app', email: 'private@example.invalid' };
    signup.capture(event, properties);
    assert.deepEqual(signupEmitted.at(-1)?.properties, {
      page: 'navigation', auth_method, entry_point: 'navigation', signup_platform: 'web',
    });
  }
}
signup.capture('website_signin_completed', { auth_method: 'email' });
assert.ok(!('signup_platform' in signupEmitted.at(-1)!.properties), 'Signing in is not a new registration');
await signup.choose('declined');
const signupCount = signupEmitted.length;
signup.capture('website_signup_completed');
assert.equal(signupEmitted.length, signupCount);
assert.deepEqual(beforeSend({ event: 'website_signup_completed', properties: { signup_platform: 'web', email: 'SECRET' } })?.properties, { signup_platform: 'web' });
assert.deepEqual(beforeSend({ event: 'website_signup_completed', properties: { signup_platform: 'private@example.invalid' } })?.properties, {});
console.log('App/web sign-up dimension, auth methods, consent withdrawal and privacy checks passed.');

// Existing refusals are honoured. Expanded catalogue tracking needs a fresh opt-in.
for (const version of [1, 2]) for (const previous of ['accepted', 'declined']) {
  const legacy = new WebsiteAnalytics({
    ...storage, getItem: key => key === 'flixie_website_analytics_v' + version ? previous : null,
  }, { search: '', pathname: '/shows/348' }, load, true);
  const before = loaded;
  await legacy.start('mediaShare');
  assert.equal(legacy.choice, previous === 'declined' ? 'declined' : 'unknown');
  assert.equal(loaded, before);
}

const visits: {name: string; properties: unknown}[] = [];
const pages = new WebsiteAnalytics({
  getItem: () => null, setItem() {}, removeItem() {},
}, { search: '?token=SECRET', pathname: '/movies/348' }, async () => ({
  ...sdk, capture(name: string, properties: unknown) { visits.push({name, properties}); },
}) as never, true);
await pages.start('mediaShare', '/movies/348', false);
await pages.start('mediaShare', '/shows/1399', 'pending');
await pages.choose('accepted');
assert.equal(visits.length, 0, 'No replay or guest view while session is restoring');
await pages.start('mediaShare', '/shows/1399', true, 'Game of Thrones');
await pages.start('mediaShare', '/shows/1399/', true);
await pages.start('mediaShare', '/shows/1400', true);
await pages.start('mediaShare', '/shows/1399', true);
await pages.start('title-movie-348', '/movies/348', false, 'Alien');
await pages.start('personShare', '/people/525', false, 'Christopher Nolan');
assert.deepEqual(visits.map(row => row.properties), [
  {page:'show_detail', content_type:'show', $screen_name:'Show Detail', show_id:1399, show_title:'Game of Thrones', is_authenticated:true},
  {page:'show_detail', content_type:'show', $screen_name:'Show Detail', show_id:1400, is_authenticated:true},
  {page:'show_detail', content_type:'show', $screen_name:'Show Detail', show_id:1399, is_authenticated:true},
  {page:'movie_detail', content_type:'movie', $screen_name:'Movie Detail', movie_id:348, movie_title:'Alien', is_authenticated:false},
  {page:'person_detail', content_type:'person', $screen_name:'Person Detail', person_id:525, person_name:'Christopher Nolan', is_authenticated:false},
]);
assert.ok(visits.every(row => row.name === 'website_page_viewed'));
pages.capture('website_signup_completed', {entry_point:'movie_detail'});
assert.deepEqual(visits.at(-1)?.properties, {page:'movie_detail', entry_point:'movie_detail', signup_platform:'web'});
await pages.start('webApp', '/app/profiles/12345', true);
await pages.start('webApp', '/app/search', true);
await pages.start('webApp', '/app/plans', true);
assert.deepEqual(visits.slice(-3).map(row => row.properties), [
  {page:'app_user_profile', is_authenticated:true},
  {page:'app_search', is_authenticated:true},
  {page:'app_plans', is_authenticated:true},
]);
for (const path of ['/movies/0','/people/-1','/shows/2147483648','/shows/22/SECRET']) {
  await pages.start('notFound', path, false);
  assert.deepEqual(visits.at(-1)?.properties, {page:'notFound', is_authenticated:false});
}
const injected = {page:'show_detail', show_id:1399, movie_id:7, person_id:9, user_id:10,
  movie_title:'SECRET', person_name:'SECRET', show_title:' Game   of Thrones ',
  $screen_name:'SECRET', is_authenticated:true, $current_url:'SECRET', title:'SECRET', q:'SECRET'};
assert.deepEqual(beforeSend({event:'website_page_viewed', properties:injected})?.properties,
  {page:'show_detail', content_type:'show', $screen_name:'Show Detail', show_id:1399, show_title:'Game of Thrones', is_authenticated:true});
for (const show_title of [null, 5, {}, '', '  ', 'https://example.com/private', 'secret@example.org', 'x'.repeat(301)]) {
  assert.equal('show_title' in beforeSend({event:'website_page_viewed', properties:{...injected, show_title}})!.properties, false);
}
assert.deepEqual(beforeSend({event:'website_page_viewed',properties:{...injected,page:'app_user_profile'}})?.properties,
  {page:'app_user_profile',is_authenticated:true});
for (const event of ['website_signup_completed', 'website_store_clicked', 'website_campaign_landed']) {
  assert.deepEqual(beforeSend({event, properties:injected})?.properties, {page:'show_detail'});
}
for (const show_id of [0,-1,2147483648,1.5,'1399',null]) {
  assert.deepEqual(beforeSend({event:'website_page_viewed', properties:{...injected, show_id, is_authenticated:'true'}})?.properties,
    {page:'show_detail', content_type:'show', $screen_name:'Show Detail'});
}
await pages.choose('declined');
const beforeWithdrawal = visits.length;
await pages.start('mediaShare','/movies/1234',true);
assert.equal(visits.length, beforeWithdrawal);
console.log('Public catalogue IDs, resolved sessions, repeat visits, private routes and consent upgrade checks passed.');

const milestones = [
  'website_home_search_used', 'website_first_save_suggestions_shown',
  'website_suggested_film_saved', 'website_first_save_suggestions_skipped',
  'website_second_distinct_film_saved', 'website_first_film_logged',
  'website_log_and_rate_clicked', 'website_watchlist_clicked',
  'website_where_to_watch_opened', 'website_viewing_country_changed',
];
const beforeJourney = emitted.length;
const journeyAnalytics = new WebsiteAnalytics(
  {getItem:()=>null,setItem:()=>{},removeItem:()=>{}}, {search,pathname:'/'},
  load,
  true,
);
for (const event of milestones) journeyAnalytics.capture(event);
assert.equal(emitted.length,beforeJourney);
await journeyAnalytics.choose('accepted');
const firstHit = emitted.length;
for (const event of milestones) {
  const injected = {entry_point:'home' as const, query:'SECRET', title:'SECRET', email:'SECRET', page:'SECRET', movie_id:348, $current_url:'SECRET'};
  journeyAnalytics.capture(event, injected);
  assert.deepEqual(beforeSend({event,properties:injected})?.properties, {signup_platform:'web'});
}
await journeyAnalytics.choose('declined');
for (const event of milestones) journeyAnalytics.capture(event);
assert.deepEqual(emitted.slice(firstHit), milestones.map(name => ({name,properties:{signup_platform:'web'}})));
const details = { ...injected, is_authenticated:false, country:'CA', provider:'SECRET', rating:7,
  review:'SECRET', notes:'SECRET', movie_id:348, utm_source:'instagram', intent:'log' as const };
for (const name of ['website_log_and_rate_clicked','website_watchlist_clicked','website_where_to_watch_opened','website_viewing_country_changed']) {
  assert.deepEqual(beforeSend({event:name,properties:details})?.properties, {signup_platform:'web',is_authenticated:false});
  assert.deepEqual(beforeSend({event:name,properties:{...details,is_authenticated:'true'}})?.properties, {signup_platform:'web'});
}
assert.deepEqual(beforeSend({event:'website_first_film_logged',properties:details})?.properties, {signup_platform:'web'});
assert.deepEqual(beforeSend({event:'website_join_cta_clicked',properties:{intent:'log',action:'log_and_rate',rating:7}})?.properties,
  {intent:'log',action:'log_and_rate'});
assert.deepEqual(beforeSend({event:'website_signup_completed',properties:{intent:'SECRET',action:'SECRET'}})?.properties, {});
console.log('Film interactions, signup intent and first diary entry respect consent and exclude private details.');
console.log('Homepage search, suggestion and second-film events respect consent and exclude content and profile data.');
