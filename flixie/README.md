<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/6614dab1-b5be-4af9-842c-719634f9021b

## Run Locally

**Prerequisites:** Node.js 24.12 or newer. Run `nvm use` in this directory to use the checked version in `.nvmrc`.

For an isolated diary/service-card UI preview, run
`node scripts/preview-diary-calendar-fixture.mjs` and open
`http://127.0.0.1:4296/`. The fixture uses fictional watches with real catalogue
posters. `/providers` shows a saved Disney Plus match; `/providers?more` shows
multiple stream/rental offers. API/account writes are disabled.


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`


## Campaign analytics

Complete registration totals are separate from optional analytics. The normal
`FlixieApi.createProfile` request now forces `signupPlatform=web`, including
mobile browsers and email/Google/Apple signup. The backend stores only a private
platform category at account creation and reports aggregates in Admin; it is
removed with the account. Analytics consent and non-replay behavior below remain
unchanged. Requires the additive signup-source migration and backend rollout
before this website release; existing accounts and older clients stay Unknown.
No production rollout has been performed by this change.

Instagram ads use `/download` with approved `utm_source`, `utm_medium`,
`utm_campaign` and `utm_content` labels (see `src/campaign.ts`). Tagged and untagged mobile visits automatically open the appropriate store;
desktop and unrecognised devices retain store choices.
Downloads work immediately with analytics declined or not yet chosen. Automatic
redirects do not wait for tracking, so first-time ad visits without consent may
not produce website attribution events. `/android` and `/iphone` are HTTP
redirects and do not produce page events.

Website analytics is separate from the app consent choice. The official
PostHog browser SDK loads only after explicit acceptance, only on a production
build at `https://www.flixie.co.uk`. Local previews are silent. Mobile Home,
signup, sign-in and the empty Watchlist offer both choices inline.
Other pages use a banner.
Reopen it via Analytics in the member sidebar or Analytics
choices in the footer on other layouts. Previous refusals persist. The expanded
page-view fields require a fresh choice from visitors who previously accepted.
Controlled campaign labels expire after 30 days. The event filter allows
no URLs, click IDs, private text, automatic clicks, replay or person profiles.
The app and website do not share analytics identity, and store clicks are not
installs or signups. No deferred install attribution is implemented.

### Website page views

In PostHog filter `website_page_viewed` on `page`, then break down by the matching
numeric ID or by `is_authenticated`. A page view means a route was opened. It
does not establish a watch, a save, a successful API response or an import.

| Page | Screen | Content type | Public ID | Public name |
| --- | --- | --- | --- | --- |
| `movie_detail` | Movie Detail | movie | `movie_id` | `movie_title` |
| `show_detail` | Show Detail | show | `show_id` | `show_title` |
| `person_detail` | Person Detail | person | `person_id` | `person_name` |

The same page view includes a title or name from the matching public detail
response or catalogue snapshot. If the request fails or the visitor leaves
before it finishes, the view can still carry the ID alone. Group by ID so a
renamed title keeps its history. Consent v3 asks previous opt-ins again and
keeps earlier refusals.

The screen and content type use `$screen_name` and `content_type`. Connected
pages wait for session restoration and send a boolean sign-in flag. Surfaces
without session context omit it. App routes use categories such as `app_search`
and `app_watchlist`, without search text, account IDs or plan IDs. Repeat renders
are deduplicated. Returning to a title after opening another page counts again.
These fields are restricted to page views and do not change registration totals.

Sign-up events `website_signup_viewed`, `website_signup_started` and
`website_signup_completed` carry the runtime-derived `signup_platform=web`.
These retain the browser consent gate, approved campaign categories and confirmed
profile-creation trigger; returning sign-ins have their separate event. The
native app sends the corresponding events with `signup_platform=app`.
[Sign-ups: App vs Web](https://eu.posthog.com/project/311417/insights/ce7nhuSH)
compares the two completion event names with internal/test filtering enabled.
It includes older app events without needing the new property. Counts are
consented events, not all accounts or verified unique people. Website completion
events have not been observed as of 6 December 2026; an empty series does not
prove zero registrations. The new property needs a website deployment and app
release; no account database or admin change is required.

### From mobile search to a second film

The following optional events carry `signup_platform=web` and the anonymous
SDK fields. They exclude search text, URLs, campaign fields, title details
and Flixie account identifiers. Declining analytics leaves the journey usable.

| Event | When it counts |
| --- | --- |
| `website_home_search_used` | A mobile Home search reaches the preview delay or is submitted with text. Editing the same search counts once until the field is cleared. |
| `website_first_save_suggestions_shown` | At least one suggestion appears after the first film save. |
| `website_suggested_film_saved` | The Watchlist confirms a successful save from those suggestions. |
| `website_first_save_suggestions_skipped` | The member leaves visible suggestions without choosing one. |
| `website_second_distinct_film_saved` | A new member saves a second different film in the signup tab within 24 hours, including through search or Picks. |

Only the last event needs a comparison between films. The tab keeps the
first saved film ID locally for this purpose after consent. Repeat saves of
that film and TV saves do not advance the count. Signing out, switching
accounts, revoking consent or reaching the second film clears the marker.

To review locally, run `VITE_REGIONAL_SIGNUP=true npm run build` and then
`node scripts/preview-signup-fixture.mjs`. Open the local URL at phone width.
Choose Canada, tap Join free and check that Crave is available. The selected
country is editable and optional. Use fictional details, save a starter
film, then save a suggestion. The fixture simulates account creation and
Watchlist changes and sends no PostHog events.

To review the mobile film page, open `/movies/1003596` for a sample cinema
listing or `/movies/157336` for streaming and rental options. Select Canada
from the film or All options, then choose Watchlist. Check the selected
country and film before joining. To test logging independently, close that
prompt and choose Log & rate. After joining, the diary editor should open
for the same film. Only Save watch creates a diary entry. The preview uses
fictional availability and stores the last watch in this browser.

Example ad URL:
`https://www.flixie.co.uk/download?utm_source=instagram&utm_medium=paid_social&utm_campaign=launch&utm_content=diary_carousel`

Run `npm run check:analytics`, `npm run lint`, `npm run build`, and
`npm run check:seo`. For browser SDK validation, intercept all PostHog requests
and route the production origin to a local preview: never send fictional
events to the production project. The SDK filters headless user agents as bots;
use a normal simulated user agent in that isolated check. Verify links in
physical iOS/Android Instagram after deployment before spending on ads.
