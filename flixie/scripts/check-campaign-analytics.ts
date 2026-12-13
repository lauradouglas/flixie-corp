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
values.set('flixie_website_analytics_v1', 'accepted');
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
