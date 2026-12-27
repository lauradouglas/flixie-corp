import type { PostHog, PostHogConfig } from 'posthog-js';
import { campaignFromSearch, type Campaign } from './campaign';
import { pageFromPath, site, type PageId } from './site';
import { parseRoute } from './web/routing';
export type AnalyticsChoice = 'accepted' | 'declined' | 'unknown';
const choiceKey = 'flixie_website_analytics_v3';
const previousChoiceKeys = ['flixie_website_analytics_v2', 'flixie_website_analytics_v1'];
const campaignKey = 'flixie_website_campaign_v1';
const filmInteractions = new Set([
  'website_log_and_rate_clicked', 'website_watchlist_clicked',
  'website_where_to_watch_opened', 'website_viewing_country_changed',
]);
const activationEvents = new Set([
  'website_home_search_used', 'website_first_save_suggestions_shown',
  'website_suggested_film_saved', 'website_first_save_suggestions_skipped',
  'website_second_distinct_film_saved', 'website_first_film_logged', ...filmInteractions,
]);
export type SignupEvent = 'website_first_film_logged' | 'website_second_distinct_film_saved' | 'website_join_cta_clicked' | 'website_signup_viewed' | 'website_signup_started' | 'website_signup_completed' | 'website_signin_completed' | 'website_intent_completed' | 'website_intent_failed' | 'website_first_action_completed';
export interface SignupProperties {
  entry_point?: 'home' | 'catalog' | 'movie_detail' | 'show_detail' | 'picks_article' | 'picks_index' | 'navigation' | 'unknown';
  intent?: 'save' | 'browse' | 'log';
  auth_method?: 'email' | 'google' | 'apple';
  action?: 'join' | 'watchlist_add' | 'log_and_rate';
  reason?: 'save_failed';
  outcome?: 'saved' | 'already_saved';
}
const signupEvents = new Set<SignupEvent>(['website_join_cta_clicked','website_signup_viewed','website_signup_started','website_signup_completed','website_signin_completed','website_intent_completed','website_intent_failed','website_first_action_completed']);
const registrationEvents = new Set(['website_signup_viewed', 'website_signup_started', 'website_signup_completed']);
const events = new Set(['watch_plan_invite_preview','watch_plan_accepted','watch_plan_created','watch_plan_scheduled','watch_plan_voted','watch_plan_completed','watch_plan_logged','watch_plan_repeated','website_page_viewed', 'website_campaign_landed', 'website_store_clicked', ...signupEvents, ...activationEvents]);
const controlled: Record<string, readonly string[]> = {
  signup_platform:['web'],
  entry_point:['home','catalog','movie_detail','show_detail','picks_article','picks_index','navigation','unknown'],
  intent:['save','browse','log'], auth_method:['email','google','apple'], action:['join','watchlist_add','log_and_rate'], reason:['save_failed'], outcome:['saved','already_saved'], store:['ios','android'],
};
const sdkProperties = new Set(['token', 'distinct_id', '$device_id', '$session_id', '$window_id', '$lib', '$lib_version', '$insert_id', '$process_person_profile']);
const safeProperties = new Set([...sdkProperties, 'page', 'store', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', ...Object.keys(controlled)]);
const details = new Map([
  ['movie_detail', { kind: 'movie', key: 'movie_id', label: 'movie_title', screen: 'Movie Detail' }],
  ['show_detail', { kind: 'show', key: 'show_id', label: 'show_title', screen: 'Show Detail' }],
  ['person_detail', { kind: 'person', key: 'person_id', label: 'person_name', screen: 'Person Detail' }],
]);
export type PageAuth = boolean | 'pending';
type PageView = { page: string; id?: number; authenticated?: PageAuth; publicName?: string };

function catalogueName(value: unknown) {
  if (typeof value !== 'string') return;
  const name = value.trim().replace(/\s+/g, ' ');
  if (!name || name.length > 300 || /[\x00-\x1f\x7f]|https?:\/\/|www\.|\S+@\S+\.\S+/i.test(name)) return;
  return name;
}

// Reuse the router's bounded public IDs. Never pass through a path, search,
// member identifier or watch plan, even if it looks like a catalogue ID.
function pageView(page: PageId, pathname: string): PageView {
  const route = parseRoute(pathname);
  if (route.page === 'title') return { page: route.kind + '_detail', id: route.id };
  if (route.page === 'person') return { page: 'person_detail', id: route.id };
  if (page === 'webApp') return { page: 'app_' + route.page.replace('-', '_') };
  return { page };
}
function sanitized(event: string, properties: Record<string, unknown>) {
  // These milestones need no search, title, account, URL or campaign data.
  // Apply the same allowlist before capture and after SDK enrichment.
  if (activationEvents.has(event)) {
    const sdk = Object.entries(properties).filter(([key]) => sdkProperties.has(key));
    const auth = filmInteractions.has(event) && typeof properties.is_authenticated === 'boolean'
      ? {is_authenticated:properties.is_authenticated} : {};
    return {...Object.fromEntries(sdk), signup_platform:'web', ...auth};
  }
  const clean = Object.fromEntries(Object.entries(properties).filter(([key,value]) => safeProperties.has(key) && (!controlled[key] || controlled[key].includes(String(value)))));
  if (event === 'website_page_viewed' && typeof clean.page === 'string') {
    if (typeof properties.is_authenticated === 'boolean') clean.is_authenticated = properties.is_authenticated;
    const detail = details.get(clean.page);
    if (detail) {
      clean.$screen_name = detail.screen;
      clean.content_type = detail.kind;
      const id = properties[detail.key];
      if (typeof id === 'number' && Number.isInteger(id) && id > 0 && id <= 2147483647) {
        clean[detail.key] = id;
        const name = catalogueName(properties[detail.label]);
        if (name) clean[detail.label] = name;
      }
    }
  }
  return clean;
}
export const websiteAnalyticsConfig: Partial<PostHogConfig> = {
  api_host: 'https://eu.i.posthog.com', autocapture: false, capture_pageview: false,
  capture_pageleave: false, rageclick: false, disable_session_recording: true,
  capture_exceptions: false, advanced_disable_flags: true, disable_surveys: true,
  capture_performance: false, capture_heatmaps: false, capture_dead_clicks: false,
  disable_external_dependency_loading: true, person_profiles: 'never',
  save_referrer: false, save_campaign_params: false, persistence: 'localStorage',
  opt_out_capturing_by_default: true,
  before_send: event => {
    if (!events.has(event.event)) return null;
    event.properties = sanitized(event.event, event.properties ?? {});
    return event;
  },
};
type Sdk = Pick<PostHog, 'init' | 'capture' | 'opt_in_capturing' | 'opt_out_capturing'>;
export class WebsiteAnalytics {
  choice: AnalyticsChoice = 'unknown';
  private campaign: Campaign | null;
  private arrival: Campaign | null;
  private view: PageView;
  private sdk: Sdk | null = null;
  private loading: Promise<void> | null = null;
  private lastView: PageView | null = null;
  private consentVersion = 0;
  constructor(private storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>,
    private location: { search: string; pathname: string },
    private loadSdk: () => Promise<Sdk>, private production: boolean) {
    this.view = pageView(pageFromPath(location.pathname), location.pathname);
    this.campaign = this.arrival = campaignFromSearch(location.search);
    try {
      // Earlier choices didn't explicitly cover sending titles and names.
      const choice = storage.getItem(choiceKey) ??
        (previousChoiceKeys.some(key => storage.getItem(key) === 'declined') ? 'declined' : null);
      this.choice = choice === 'accepted' || choice === 'declined' ? choice : 'unknown';
      if (this.choice === 'declined') this.campaign = this.arrival = null;
      if (this.choice === 'accepted' && !this.campaign) {
        const data = JSON.parse(storage.getItem(campaignKey) ?? 'null');
        const age = Date.now() - Date.parse(data?.captured_at);
        if (age >= 0 && age <= 30 * 86400000 && data && typeof data === 'object') {
          const params = new URLSearchParams();
          for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content']) if (typeof data[key] === 'string') params.set(key, data[key]);
          this.campaign = campaignFromSearch(params.toString());
        } else storage.removeItem(campaignKey);
      }
    } catch { /* Denied/corrupt browser storage never blocks the website. */ }
  }
  private persistCampaign() {
    if (this.choice !== 'accepted' || !this.campaign) return;
    try { this.storage.setItem(campaignKey, JSON.stringify({ ...this.campaign, captured_at: new Date().toISOString() })); } catch { /* Memory-only attribution remains usable. */ }
  }
  async start(page: PageId, pathname = this.location.pathname, authenticated?: PageAuth, publicName?: string) {
    this.view = { ...pageView(page, pathname), authenticated, publicName };
    await this.trackView();
  }
  private async trackView() {
    if (this.choice !== 'accepted' || !this.production) return;
    const view = this.view;
    const version = this.consentVersion;
    if (this.arrival) this.persistCampaign();
    if (!this.sdk) {
      this.loading ??= this.loadSdk().then(sdk => {
        if (this.choice !== 'accepted') return;
        sdk.init('phc_pBPr8bxMacv2NFncoFSTrD4jjKhwCmEGD58McJkq4CDY', websiteAnalyticsConfig);
        sdk.opt_in_capturing({ captureEventName: false });
        this.sdk = sdk;
      }).catch(() => {}).finally(() => { this.loading = null; });
      await this.loading;
    }
    if (this.choice !== 'accepted' || !this.sdk || this.consentVersion !== version || view.authenticated === 'pending') return;
    // Deduplicate remounts, but count A → B → A as three visits.
    if (view.page !== this.lastView?.page || view.id !== this.lastView?.id) {
      this.lastView = view;
      const detail = details.get(view.page);
      this.send('website_page_viewed', {
        ...this.campaign,
        page: view.page,
        is_authenticated: view.authenticated,
        ...(detail && { [detail.key]: view.id, [detail.label]: view.publicName }),
      });
    }
    if (this.arrival) { this.capture('website_campaign_landed'); this.arrival = null; }
  }
  async choose(choice: Exclude<AnalyticsChoice, 'unknown'>) {
    this.consentVersion++;
    this.choice = choice;
    try {
      this.storage.setItem(choiceKey, choice);
      for (const key of previousChoiceKeys) this.storage.removeItem(key);
    } catch { /* Choice still applies this visit. */ }
    if (choice === 'declined') {
      this.campaign = this.arrival = null;
      this.lastView = null;
      try { this.storage.removeItem(campaignKey); } catch { /* No tracking continues. */ }
      try { this.sdk?.opt_out_capturing(); } catch { /* Our consent guard still blocks all events. */ }
    } else {
      try { this.sdk?.opt_in_capturing({ captureEventName: false }); } catch { /* Website actions stay available. */ }
      await this.trackView();
    }
  }
  capture(event: string, properties: SignupProperties & { store?: 'ios' | 'android'; is_authenticated?: boolean } = {}) {
    if (!events.has(event) || event === 'website_page_viewed' || this.choice !== 'accepted' || !this.production) return;
    const version = this.consentVersion;
    // Conversion events contain categories only, never title/profile IDs or form values.
    const page = signupEvents.has(event as SignupEvent) ? properties.entry_point ?? 'unknown' : this.view.page;
    const payload = {
      ...this.campaign, ...properties, page,
      ...(registrationEvents.has(event) ? { signup_platform: 'web' } : {}),
    };
    const send = () => {
      if (this.choice !== 'accepted' || version !== this.consentVersion || !this.sdk) return;
      this.send(event, payload);
    };
    if (this.sdk) send();
    else void this.trackView().then(send);
  }
  private send(event: string, payload: Record<string, unknown>) {
    try {
      this.sdk?.capture(event, sanitized(event, payload), { transport:'sendBeacon', send_instantly:true });
    } catch { /* Analytics never interrupts navigation. */ }
  }
  storeClicked(href: string) {
    const store = storeFromLink(href);
    if (store) this.capture('website_store_clicked', { store });
  }
}
export function storeFromLink(href: string): 'ios' | 'android' | null {
  try {
    const url = new URL(href);
    if (url.origin === 'https://apps.apple.com' && /\/id6779375028$/.test(url.pathname)) return 'ios';
    if (url.origin === 'https://play.google.com' && url.pathname === '/store/apps/details' && url.searchParams.get('id') === 'com.flixie.app') return 'android';
  } catch { /* Ignore ordinary internal links. */ }
  return null;
}
let instance: WebsiteAnalytics | null = null;
let ownerWindow: Window | undefined;
export function websiteAnalytics() {
  if (!instance || ownerWindow !== window) {
    ownerWindow = window;
    // Accessing localStorage itself may throw in restricted webviews.
    let storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
    try { storage = window.localStorage; } catch { storage = { getItem: () => null, setItem: () => {}, removeItem: () => {} }; }
    instance = new WebsiteAnalytics(storage, window.location, async () => (await import('posthog-js')).default,
      Boolean(import.meta.env?.PROD) && window.location.origin === site.origin);
  }
  return instance;
}
