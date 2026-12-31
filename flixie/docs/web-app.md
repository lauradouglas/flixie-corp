# Flixie in the browser

This extends the existing React/TypeScript/Vite marketing website and Azure static routes. It uses the same Firebase identity and Flixie backend. It uses the existing Azure hosting and backend; no second database or hosting migration is introduced. The user authorised publication on 15 November 2026 so they can test on their phone and laptop. No production fixtures are deployed.

**Current authentication status —15November2026:** Google and Apple website sign-in are both confirmed working for existing accounts. The user explicitly confirmed Apple sign-in returned to their existing profile, watchlist and diary. Earlier deferred/unverified Apple notes are historical and superseded by this confirmation. This verifies the reported existing-account journey; it does not assert a new-user Apple registration or additional browser/domain coverage. Consumer frontend/cinema publication remains separate.

## Local preview

Start the existing backend/database/Firebase emulators following the backend’s local guide. Auth is on 9099, API on 3000, project `demo-flixie-local`. From the backend run `npm exec tsx scripts/seed-dev-web-app.ts` (or `-- --dry-run` for preflight). It refuses production and identity collisions; reruns preserve fixture activity, removals and Auth sessions.

From this website run `npm ci` then `npm run dev`. Open http://127.0.0.1:5174/app and use the fictional `dev_web_alex` / `FlixieLocal1!` account. Jamie shares publicly; Robin is a private friend. Fixture changes stay local. Development refuses a non-loopback API and uses the emulator, independently of production environment variables.

## Home, Search and Watchlist on desktop and phone

The 30 December 2026 desktop design uses the same signed-in data as phone
web. The next Watch Plan opens from the greeting. Trending stays immediately
below it. If the chart is unavailable, one saved-film feature or a plan can
take its place. Guest Home uses public popular films and weekly TV, including
the prerendered page. The guest save flow still requires sign-in.

Phone Trending and guest Popular now share the app layout. Keep the full
portrait poster and line up the rating row with its lower edge. The synopsis
starts 8px below. Only members see friends’ activity. The website uses its
weekly chart and the guest’s regional film selection. Check the phone card
with `/app?desktopDemo&artwork&spotlight&noPlan` and `scripts/check-member-home.js`.

Members open Settings from their own profile or the desktop account menu.
Settings links to the optional Letterboxd and IMDb import. The paged film
diary keeps its search and calendar. Weekly & TV opens the combined diary
with episode entries, date navigation and viewing edits. Test these screens
with fictional accounts in `scripts/preview-responsive-fixture.mjs` using
`?tools&artwork`. Add `&joined` to check the post-signup prompt.

In All, the first page can feature a full-name match or a leading surname
match. The public credits request is optional. It supplies up to four popular
titles outside the direct results. Director matches require the Director job.
Recent searches are opened results kept in memory for the current session.
The Watchlist tabs share the existing filters, watch history and mutual
Close Friends data. The group picker is beside Add title.

For fictional data, start `node scripts/preview-responsive-fixture.mjs` and
visit `http://127.0.0.1:4203/app?desktopDemo&artwork`. The desktop fixture
includes a Watch soon shelf with enough titles to scroll, films, shows, a
plan and reactions. After dismissing the optional analytics prompt, run
`scripts/check-desktop-browse.js` with Playwright CLI against that local
fixture. Search for Nolan to check profile placement, film links and saves.
The corresponding phone fixture uses `?phoneDemo&artwork`.

## Connected scope

- Email/username password sign-in; Google/Apple Firebase popup wiring (disabled locally; production readiness below); registration, reset email, current terms acceptance and sign-out.
- Home, movie/TV watchlist save/remove, private film diary logging with date/rating/recommendation/notes/cinema, mood/time picks, next aired TV episode progress, friends’ activity and Watch Plans (including creation/invitations from picker results).
- Public movie/show metadata, member and guest title reviews, spoiler reveal, regional stream/rent/buy options and existing app deep links.
- Mobile choices/confirmations use bounded, scrollable native dialog bottom sheets. Full 2:3 posters, Manrope, 14px body, wordmark/Pip and each user’s awarded/selected badge border are retained.

The plan page shows existing plans; picker results can create a plan and invite friends as described in the dated extension below. Full plan editing, chat, games and full native-app parity remain outside this browser slice. Existing native app routes and association files are retained.

## Download prompts

Desktop Home and title pages have “Download Flixie on your phone” with both official store destinations. The prompt is shared with the marketing site. iOS Safari uses `apple-itunes-app` Smart App Banner metadata. Android and non-Safari iOS get a compact custom banner after scrolling 160px on screens up to 820px. Dismissal lasts for the tab session. It links to the correct store and does not redirect automatically, block content or claim that the website can install the native app. Native banner presentation ultimately belongs to Safari. Physical iPhone/Android verification is still needed before release.

## Search discovery

`/films` links 177 movies and the two original TV pages under existing `/movies/:id` and `/shows/:id` URLs. The 16 November 2026 expansion is movies only, per the user's correction; no TV metadata was refreshed or added. Actual synopsis, portrait, date, genre and useful Flixie actions are prerendered into HTML. Each has unique title/description, canonical, Movie/TVSeries schema, app banner metadata and related-film links. Exact Azure rules precede generic media fallbacks. The sitemap has 200 public URLs, including corporate/legal and people pages. Private `/app/*`, invite links and uncurated shared-title fallbacks stay noindex.

The checked-in snapshot is a finite public metadata projection, not private activity or provider availability. Refresh deliberately with `FLIXIE_CATALOG_API_URL=<backend> npm run sync:catalog`, review the metadata/selection, then build. The user's 16 November curation supersedes the previous full-feed coverage policy: preserve their selected films, honour all 25 explicit removals in `scripts/catalog-excluded-movies.json`, and add only active editorial/user-required titles in `scripts/catalog-priority-movies.json`. Exclusions override previous retention, priority entries and any feed candidates. The manual `sync:catalog` refresh requests no discovery feeds. The separately authorised weekly refresh described below can append eligible popular films while honouring every exclusion. The snapshot records `coverage.mode` (`curated` or `weekly-popular`), active priority IDs and excluded IDs. Weekly snapshots also record automatically added IDs. Homepage discovery and normal movie search remain live and independent of this SEO selection.

Dune (1984), Dune (2021), Dune: Part Two, Dune: Part Three and Avengers: Doomsday are each included once. The latter two retain their actual public metadata and do not gain a fabricated theatrical/streaming availability claim. No Dune TV miniseries is added. All other 175 movie IDs from the previous selection remain; the 25 user removals plus two additions produce 177 movie pages. Removed titles lose their static indexable page and sitemap entry; existing numeric movie links continue through the normal noindex shared-title fallback. Backend movie records, users' watchlists/reviews and the app are not deleted or changed.

At most three movie detail requests run together. A newly imported movie may need one reread for genres; persistent incomplete metadata or a request failure leaves the existing snapshot untouched. Projection excludes reviews, scores, user identifiers and availability. TV records remain unchanged. The maximum remains 200 movies, as a capacity ceiling rather than a fill target. The weekly job can use available slots for genuinely new eligible popular movies; it never rotates published movies out to make room. Published selections and active required coverage cannot be silently dropped to fit unless the user explicitly excludes a film. Viewing availability remains live and country-specific, with no static streaming claims or fabricated review aggregates in schema.

### Weekly popular-movie additions

User-authorised on 16 November 2026. `.github/workflows/weekly-movie-sitemap.yml` runs every Monday at04:17 UTC (04:17 UK winter /05:17 UK summer), and can be run manually on main. It uses the existing public GB-popular feed, takes at most20 valid source results, excludes the persistent25 opt-outs before selection/detail reads, deduplicates existing IDs and retains published films plus active priority coverage. It requests details only for newly selected IDs, with concurrency at most3 and one bounded genre reread. Saved public facts and both TV records remain unchanged. Full capacity reports skipped IDs rather than removing old pages or raising limits.

Run locally with `FLIXIE_CATALOG_API_URL=<public backend> npm run sync:catalog:popular`. The script replaces `titles.json` atomically only after complete metadata validation; an unchanged repeat does not change the publication date or produce a data commit. The first run records weekly provenance even if there are no additions. `FLIXIE_CATALOG_REPORT_PATH` optionally saves a public-ID report; GitHub receives a step summary with added/excluded/capacity-skipped IDs. No credentials, reviews or personal activity are read or persisted. Failure to fetch/validate the feed or any new detail leaves the saved snapshot unchanged.

The job runs TypeScript, all website regressions, analytics privacy, build/free-tier guards and SEO/HTTP checks before committing only `flixie/src/catalog/titles.json` with the repository-scoped `GITHUB_TOKEN`. It then deploys the validated artifact directly using the existing Azure secret; a token-authored push would not trigger the normal push workflow. No PAT, new Azure scheduler/function, billing change, TV expansion, Google account automation or Slack notifier is introduced. Existing website jobs and this job share a production concurrency group; main revision guards reject/skip stale publishing instead of overwriting another release. `release.json` records the actual checked-out commit after a bot update, not the workflow event's older SHA.

A failed check or competing main change before publication leaves production untouched. If Azure itself fails after a validated data commit, the next run still validates/deploys even without further metadata changes, allowing a safe retry. The registered sitemap URL stays the same; Google discovers additions when it recrawls it, without an indexing guarantee. The separate one-time user reminder remains unchanged.

### Azure Free budgets

The curated 16 November build has 278 deployed files, 15.93 MB of content and a 15,629-byte routing config. Azure Free limits are 15,000 files, 250 MB per environment, 500 MB across environments and 100 GB/month bandwidth per subscription. Config is capped by Azure at 20 KB. Generation now minifies routing and omits redundant `.html` redirects for new titles; the eight original title aliases remain redirects. New title file aliases fall under the existing noindex media fallback, while canonical numeric URLs serve their prerendered content. Real 404s and app association/legal routes are retained.

Every `npm run build`, including CI, rejects output above 18,000 config bytes, 200 MB or 12,000 files, reserving a release marker. This deliberately leaves headroom and never changes the Azure plan. It is a bounded catalogue, not unlimited static routing. Versioned `/assets/*` scripts/styles use one-year immutable caching; HTML, the release marker and non-versioned assets do not acquire that policy. Check the Azure portal for actual monthly usage and other apps sharing the subscription; build size is not bandwidth usage.

Before expansion, the observed guest homepage's first-party asset inventory plus its compressed HTML totalled 543,346 response-body bytes; Interstellar totalled 527,972 bytes. These are cold-load estimates fetched with Brotli/gzip, not browser cache telemetry or the Azure billing meter; headers, bots, other pages, analytics choices and repeat requests vary. TMDB images and the separately hosted backend are outside this static-site figure. The catalogue adds small HTML pages, not one full copy of scripts or posters per title.

The first expanded sitemap was submitted successfully to the existing `https://www.flixie.co.uk/` Search Console property on 16 November 2026; Google then reported 123 discovered pages. The major-film expansion was also accepted after resubmission of the same URL. The registered sitemap now updates in place for the user’s curation; verify the exact live revision, selected URLs and excluded noindex responses after deployment. Google will pick up the changed sitemap on its own crawl schedule. Discovery is distinct from indexing and ranking; no new movie indexing or ranking is claimed by the build. Google’s guidance supports prerendered public content and unobtrusive app banners: https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics and https://developers.google.com/search/docs/appearance/avoid-intrusive-interstitials .

## Backend and privacy

Signed-in film and show pages load the same reviews as the app through `GET /users/MOVIE/:id/reviews` or `GET /users/SHOW/:id/reviews`. The server excludes deactivated accounts and blocks in either direction. The page counts each review, including separate watches by one person, and shows the newest first. Guests see up to six public reviews through `GET /guest/titles/:kind/:id/reviews`. Both views preserve avatar badges and hide spoiler titles and text until revealed.

The browser requests movie metadata with `includeReviews=false`. A signed-in visitor sees the Reviews link count from `friend-summary?includeReviewCount=true` before the full list loads on scroll or a jump to Reviews. A missing count leaves the label unnumbered until the list arrives. Guests load the bounded preview once as the link approaches the viewport. The list length supplies the number on both the link and heading once available. The member request requires a matching profile and sign-in identity, bypasses the catalogue cache and clears on account change. A failed member request offers a retry.

Account IDs come from the Firebase token-owner profile, not URL input. API requests refresh an expired token once, discard responses after account switches, and never retry a network-failed diary mutation automatically. Cached component data is scoped to the current account. Private notes are rendered only in the owner diary. Public static output includes no reviews, credentials, friends or user profiles.

## Production build configuration

Production now defaults to the existing registered FLIXIE Web App’s public SDK settings in `src/web/firebasePublicConfig.json` (project `flixie-9a8eb`). Optional `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_AUTH_DOMAIN` and storage-bucket build values still override those defaults. No administrator/provider signing secret belongs in the browser. The initial14November audit found missing production Firebase values; the registered public configuration corrects that initialization gap on15November without depending on an untracked env file. Development remains isolated on its Auth emulator/local backend. `VITE_FLIXIE_API_URL` optionally overrides the existing HTTPS backend. Real provider verification status is recorded in the dated rollout below.

The backend public-review endpoint must be released before the website uses it in production. No schema migration is required by these additions. Preserve unrelated backend working-tree changes when preparing a release.

## Checks

`npx tsc --noEmit`, `npm run build`, `npm run check:web`, `npm run check:seo`, `npm run check:analytics`. Backend: `npm run typecheck` and `npm test -- src/services/webPublicReviews.test.ts`. Browser checks use only fictional local accounts. Do not run the full Flutter regression suite for these website changes.

Assets under `public/web` are existing Flixie assets from the Flutter repository (Manrope, Pip, F icon and Christmas frame). `terms.html` preserves the six sections of `lib/core/legal/terms_of_use_screen.dart` (effective 16 September 2026). TMDB portrait URLs are supplied by public catalogue metadata; no generated poster artwork is used.

### Browser regression: save before sign-in

Using only a fictional local account: sign out, open `/shows/15621`, choose Save to watchlist, and sign in as Alex in the sheet. Expected: the sheet shows account loading while the profile resolves, stays on The Newsroom, closes after authentication and changes the title action to In your watchlist. The watchlist must include the show after a reload. Verified locally; this guards the pending-save handoff across the Firebase identity change. Also verify sign-out removes the diary, friends and plans from view, and that a public spoiler review renders its body only after Show review.

Final local evidence: the guest-save journey added The Newsroom to Alex’s watchlist (6 → 7) while retaining `/shows/15621`; it returned to the same page with In your watchlist. The final Home preview includes the saved show and the diary/episode changes. Runtime auth module edits caused a transient Vite hot-refresh context error and a development backend restart interrupted one request; a full reload recovered, and the completed journeys above were then verified. These are local development events, not passing production-device tests.

## Movie preview expansion (14 November 2026)

The title page now includes private Friends opinions, cast portraits with actual characters, and a public still/poster gallery before the app download prompt. The gallery opens the dark lightbox described below, preserving full artwork and supporting Previous/Next, Left/Right, Escape and focus restoration. Its original bottom-sheet presentation was superseded by the user's darker-viewer request. Portrait/still rails support keyboard and touch scrolling; additional cast and thumbnails can be revealed on demand. Loading, retry, empty and missing-photo states use the existing components and tokens.

Public metadata uses existing `GET /movies/:id/credits`, `/movies/:id/images` and equivalent `/shows` routes without bearer credentials. Private Friends use authenticated `GET /movies/:id/friend-recommendation` or `POST /shows/friend-recommendations` with `{showIds:[id]}`. These endpoints resolve the actor from the token, filter both-way blocks/deactivation and retain `profileBadges`. No legacy caller-supplied `userId` activity route is used. Only watched/rating/explicit positive recommendation signals are projected; unmarked `reviewSnippet` text is discarded. Invalid/mismatched title responses fail rather than showing another title’s friends. Guests never request private friends, and component state is keyed to the account/title.

The guarded website seed adds consistent Obsession watch-entry, legacy watched and linked rating rows for fictional Jamie (9, recommends) and private Robin (6, no inferred dislike). Existing fixture edits/removals remain untouched on reruns. No real account, public-review sharing choice or production data is changed.

Focused regressions cover cast order/identity/portraits, gallery type/deduplication/unsafe URLs, friend badges/spoiler omission/explicit evidence, unauthenticated public media requests, guest denial and film/show endpoint scoping. Existing backend `watchlistViewing` and `friendRecommendationBatch` tests verify the reused privacy and badge projection. No schema migration or new backend route is part of this expansion.

Expansion verification: 18 frontend regressions and five reused backend friend projection/auth tests passed, plus TypeScript, build and the existing SEO/HTTP checks. Browser checks at 320/390/1024/1440px and the actual 1559px window verified the signed-in/guest surfaces, poster switching, original/next/keyboard-next image navigation, Escape and focus restoration, sign-in from Friends, and revealing 10→30 cast members / 6→18 thumbnails. The independent extension review returned ship for the supplied local light-theme capture set; design documentation confirmed an ordinary extension of the incumbent system. No dark/physical-device claim or publication is implied.


## Watch Plan visual refinement (14 November2026)

The user explicitly rejects bottom sheets for Watch Plans. `WatchPlans.tsx` now
owns the shared poster-led Home/list card and the centred detail modal. It reuses
Sheet with `presentation="modal"` and a scoped class; heading/footer stay visible
while content scrolls. Desktop facts sit beside the full portrait poster; phone
facts/people reflow, with each member's own avatar/border and profile link. Film
art/title open its page and route changes dismiss the old preview. Existing
Escape/focus restoration remain. Plan editing, invites and chat remain in the app.

The existing authenticated GET is unchanged. Its explicit model retains selected
film, confirmation/proposed changes,cancellation,dateOnly and participant response
so the UI does not invent confirmation,time or attendance. Date-only UTC calendar
semantics match the backend and never render a clock time. Unknown dates/places,
shortlists and unanswered invitations have honest labels. This is a presentation
extension, with no backend/schema/fixture write or deployment.

`.impeccable/review/watch-plans/` contains nine valid desktop/tablet/phone/landscape/
200%-text captures,centering/overflow measurements and focused validation logs.
All55 web regressions,TypeScript,build33,SEO27 and HTTP checks pass. Physical
devices,other themes and full assistive-technology coverage remain release checks.


## Favourite film and TV ranking (14 November 2026)

On You → Favourites, each owner shelf has Edit ranking. `FavouriteRankingEditor`
uses the shared centred native dialog variant on desktop, tablet and phones,
numbered full 2:3 posters, 44px move arrows, live move announcements and retained
keyboard focus. Save/Cancel remain outside the bounded scrolling body. Small
screens and enlarged text reflow controls; Cancel/Escape discard the draft and
restore trigger focus. Other members' shelves expose no editing actions.

Opening loads `GET /users/:ownerId/movie/favorites` or `/show/favorites` through
the existing authenticated API. The editor keeps favourite-record string IDs
separate from numeric catalogue IDs. Save preflights exact current membership,
rechecks the opening Firebase/database identity, then sends the complete order
to existing `PUT /users/:ownerId/movie/favorites/update-rankings` with `{movies:
[{id:recordId},...]}`, or the equivalent show route with `{shows:[...]}`. It
validates the returned membership, order and one-based ranks before success and
profile refresh. A membership change blocks saving until explicit reload. Same
membership concurrent rank edits remain last-write-wins as in native; native
writes are not atomic. A network-failed mutation is never automatically retried;
the retained draft permits an explicit idempotent retry. No favourite add/remove,
backend schema/runtime change or production write is introduced.

Existing fictional Alex has four films and four shows. Both types were moved,
saved, reloaded and restored through the real local editor. Cancel left the saved
order intact; Jamie's profile had no ranking controls. The evidence packet is
`.impeccable/review/favourite-ranking/`: nine valid desktop/tablet/phone/landscape/
200%-text captures, measurements, focused regression record, detector and review.
All 62 web tests (including 7 ranking regressions), TypeScript, build 33, SEO 27 and
local HTTP checks pass. This React-only change does not require a native Patrol
run. Physical-device, dark-theme and full screen-reader checks are not claimed.


## Favourites, show episodes and Pick for Us (14 November 2026)

Own title hearts and profile Add films/Add shows/Remove controls use the native
favourite APIs. Add search is a centred protected dialog with full posters and
distinct film/TV filtering. The singleton bulk POST `/users/:ownerId/movies/favorites`
with `movieIds`, or shows equivalent with `showIds`, imports missing catalogue
metadata and preserves existing ranks; DELETE uses `/users/:ownerId/:kind/favorite/:mediaId`.
Fresh favourite GET, identity assertions, the 10-per-type limit, duplicate-state
no-ops and acknowledgement checks guard changes. Interrupted writes are never
automatically repeated. Saved profile shelves/rank controls refresh; friends
remain read-only. Existing fictional Alex's four-film/four-show baseline was
restored after real add/remove/reload/search journeys.

Show pages read the existing complete show projection for seasons/episodes,
with current token-owner `userId` only for personal progress. Guest reads include
no bearer or `userId`. Episode titles/stills/descriptions stay behind spoiler
controls for unwatched episodes. Season selection, date/runtime, unknown/future
release states and empty/retry cases use real data. Aired episodes support
identity-bound PATCH watched/unwatched with `recordWatchDate:false`, verified
owner/show/episode/state acknowledgement and refreshed progress. Specials stay
details-only because the existing backend requires season >= 1. No new backend
import/progress route or fictional watch date was added. Succession S1E1 was
marked watched, reloaded and restored unwatched; all four seasons were checked.

Home's primary Pick for us tonight action opens the centred picker. It reads
existing profile friends and accepted own groups (2–12 members), preserving every
avatar/border, then sends exactly solo/friendId/groupId scope to the existing
`/recommendations/pick-for-us`. Mood/time, home/cinema, together/separately,
optional request, rewatches/rentals/content avoidance use that contract. Results
show sourced reasons and checked regional subscription/free/ads/rental labels;
unavailable checks and limited searches stay explicit. A real Alex+Jamie request
returned choices and View film opened Raya with the old dialog removed. Alex has
no local eligible group, so group projection and request scope have regression/
source evidence, not a claimed live group result. No group was created/invited.

Shared desktop/tablet `.fx-sheet` is centred from 641px, bounded to the viewport
and scrollable. Generic mobile choices may use bottom sheets; rating, ranking,
Watch Plans and protected search/picker retain all-device centring. This is the
latest explicit website preference and supersedes older desktop-sheet guidance.
Native app conventions remain unchanged.

`.impeccable/review/website-library/` records fourteen final desktop/tablet/phone/
200%-text captures, actual fixture journeys, measurements and validation: 71 web
regressions (nine new), TypeScript, build 33, SEO 27 and local HTTP pass. Seven
scoped detector advisories refer only to existing palette literals; the new
rules use existing tokens. Desktop watch-options/sign-in centring and guest
sign-in gating were checked; signup, physical devices, dark theme, live screen
readers and exhaustive concurrency/offline scenarios are not claimed. No native
UI/backend runtime/schema change or deployment occurred.


## Create a Watch Plan from a pick —14November2026

Every result now has Create Watch Plan. The protected centred composer replaces
the picker, preserving the selected film and friend/group scope. Choose up to20
friends or an existing accepted group, or save a solo plan; add optional date,
local time, home host/cinema venue/separate viewing. Explicit Create plan & invite
sends native POST /watch-plans with arranged=false and a stable UUID. Backend
current-terms, friendship, group and block policy remain authoritative.

Invitations stay pending and plan cards say Awaiting replies. The saved preview
retains actual member responses/borders and host, and Home/Plans refresh. Members
can join/decline in the existing app. A first definitive rejected request allows
correction; an uncertain response freezes the exact id/payload, including after
a later rejection, offering Retry same plan or Check Watch Plans. No automatic
network repeat. Date-only values retain UTC calendar components/no invented time;
timed values convert local inputs to UTC and reject past or invalid local times.

Live local test created Raya and the Last Dragon for Alex, inviting fictional
Jamie and Robin on16Nov2026 at20:30 London, Jamie hosting. One saved plan and
exactly one PLAN_INVITED inbox entry per recipient were verified; emulators skip
device pushes. The plan remains in local fixtures for review. No real invitations
or production writes. There is no eligible local group: group payload/privacy/
notifications have API/service tests, and the empty-group UI is live.

79 focused web regressions, TypeScript,33-page production/SSR build, SEO27/local
HTTP and28 reused backend invitation/policy/schedule checks pass. Bounded desktop,
320/390px phone,768px tablet,200% source-owned browser text and enlarged landscape
checks are recorded in .impeccable/review/plan-creation/. Short-height composers
scroll as a whole so enlarged headers/footers cannot consume the body. No physical
device, hardware screen-reader, dark composer or real offline/concurrent UI claim.

The three mobile navigation options remain a historical interactive comparison.
The user subsequently selected bottom tabs; the website now implements Home,
Watchlist, Diary, Friends and Plans on phones, with profile in the header and the
sidebar retained on wider screens.


## Community rating wording —14November2026

The primary title label is Community rating for either existing score source;
cards use community instead of a source-branded caption. Native About this rating
disclosure reveals provenance on demand, with a44px target and no popup/modal.
A selected Flixie score explains its20-rater threshold. Wider-community fallback
explains TMDB supplies it and can include Flixie ratings shared through existing
movie/show mirrors; upstream updates may take time. The displayed average/count,
20-rater rule and backend remain unchanged; no averages or vote counts are added
together. Missing scores remain No rating yet. Two rendered-component regressions
verify the neutral primary label, opt-in source information, actual count and
empty state. The same label and optional fictional-source info appear in the
separate navigation comparison; that design remains unselected.


## Public URLs needed by app and store review — 14 November 2026

Keep these independent of the guest/personalised homepage and all `/app/*` auth rules:

- `/privacy`: existing native in-app privacy URL; public policy and deletion/retention information. Stable anchor `/privacy#account-deletion`.
- `/contact`: public app support and account help. `/contact#account-deletion` goes directly to the existing email deletion-request pathway; no app install or sign-in is required to reach it.
- `/terms`: first-class prerendered Terms of Use, preserving the existing16September2026 native/web wording and version. Old `/web/terms.html` redirects301 to `/terms` after publication. Sign-up and both footers use the clean URL.
- `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json`: app link association resources must remain public JSON with the existing IDs.

Read-only live audit: `/privacy`, `/contact`, both association files return200. The new web sign-up's `/web/terms.html` URL currently returns404 on the live corporate site. The public Terms route and legacy redirect are prepared locally only; do not claim the production gap is fixed until deployment is authorised and the published endpoints are checked. App Store Connect / Play Console URL fields were not read or changed; their final values still need matching against these public resources. Existing Google deletion link can point directly to `/contact#account-deletion` or the prominent privacy anchor. No deletion request was sent, account removed or agreement accepted during verification.

`scripts/check-http.mjs` asserts anonymous200 document responses (without password gates), deletion anchors/request email, complete Terms headings/effective date, legacy redirect and association JSON. This checks reachability/link contracts, not legal adequacy or store approval. No root-route change is included in this link work.

Custom mobile app-install prompts are suppressed on Privacy, Terms and Contact/Deletion pages so people can read documents and reach support without a download interruption. Normal website discovery retains its existing download prompts.


## Google and Apple web sign-in readiness — 14 November 2026

Current status: **not production-verified or ready**. `auth.tsx` has the real Firebase `signInWithPopup` wiring for Google and Apple, but deliberately refuses federated sign-in when `config.local` is true. The preview now visibly disables those two buttons and directs testers to the fictional demo email/password. The guard remains intact; no production identity provider was contacted or configured during this read-only audit.

The current production build lacks required `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_PROJECT_ID`, and `VITE_FIREBASE_AUTH_DOMAIN` values. No ready state is inferred from buttons rendering. Configure the existing Firebase project’s consumer Web App in the deployment build; verify enabled Google/Apple providers and authorised website domains. Apple web additionally requires its actual registered Services ID, website/app association and exact Firebase return URL in Apple Developer/Firebase configuration. Native Apple sign-in working does not establish web readiness. No new credentials, authorised domains, cloud auth deployment or production settings were created or changed.

Release verification still requires real Google and Apple browser round trips on the actual website domain, existing-user account continuity, new-user profile/unchecked Terms completion, cancel/popup-blocked recovery, and mobile Safari/Chrome behavior. Provider sign-in must not create a Flixie profile before the user explicitly completes the existing Terms form. Social OAuth, reset-email delivery and real-account writes remain unverified. The local tested sign-in route is email/password with fictional fixtures. These are implementation-readiness limits, not claims of store approval.

### Existing admin Firebase setup — checked 15 November 2026

The user notes Firebase is already set up for `admin.flixie.co.uk`. A read-only request to its public Hosting configuration confirms project `flixie-9a8eb` and auth domain `flixie-9a8eb.firebaseapp.com`. Its public Auth project configuration lists `localhost`, `flixie-9a8eb.firebaseapp.com`, `flixie-9a8eb.web.app`, `admin.flixie.co.uk` and `flixie-admin-9a8eb.web.app` as authorised domains. Neither `www.flixie.co.uk` nor `flixie.co.uk` is currently listed.

Reuse the existing Firebase project and its identities for the consumer website. A second identity database is unnecessary; the registered Web App values and website-domain authorisation still need supplying and verifying. The public lookup does not prove Google/Apple provider enablement or Apple's web Services ID/return URL setup. No Firebase console setting, provider, domain or deployment was changed. The bounded, key-free audit is `.impeccable/review/auth-readiness/firebase-public-audit.json`.


## Movie search discovery — audit and proposed next steps, 15 November 2026

The user wants people searching for a film on Google to discover Flixie. This is an ongoing search-discovery objective, not a promise of ranking or permission to publish thousands of pages. The audit and recommendations below do not change the root route, indexing/privacy rules or public website deployment.

Live audit: robots.txt allows crawling, but sitemap.xml contains15 URLs and zero movie/show URLs. /movies/348 returns200 with the generic title “Open a Shared Title in Flixie”, no Alien content and the HTTP X-Robots-Tag:noindex. That shared-link destination is currently unsuitable for a movie-search landing page. Read-only evidence is retained in .impeccable/review/auth-readiness/flixie-live-seo-audit.json.

Prepared locally:34 prerendered pages,28 sitemap URLs, including6 films and2 shows from a finite reviewed public catalogue. These title pages have actual visible film content, unique title/description, canonical URL, Movie/TVSeries and breadcrumb data, public catalogue links and working signed-out discovery. Other arbitrary title IDs still use the dynamic noindex fallback; the complete backend catalogue is not currently an indexable website catalogue. These facts are separate from the live-site audit.

Recommended order (proposal, not implemented or published):

1. Publish and verify the completed public title pages when the website release is authorised. Inspect a film and a show in Search Console, confirm the rendered page and canonical, submit the canonical sitemap and measure indexing. The old shared-link routes and mobile deep links must keep working. Google documents crawling/rendering/indexing requirements for JavaScript sites: https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics .
2. Expand the finite public catalogue initially to roughly100 complete, useful films/shows already supported by Flixie, prioritising current interest and the titles people actually seek. Keep the current React/Vite prerender approach for this first expansion; automate bounded metadata refresh, completeness checks and sitemap generation. Consider request-time server rendering when catalogue size/freshness justify the additional hosting work. Do not mark every incomplete generic fallback indexable. Add real internal discovery paths so catalogue pages are linked, not solely listed in XML. Sitemap guidance: https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap .
3. Make the pages useful beyond a copied synopsis: clear film/year identity, cast/director links, UK viewing options with accurate region/freshness/cost distinctions, deliberately public community reviews and related discovery. Target concrete searches such as “where to watch Alien in the UK” and “Alien reviews”; a bare film-title search is a longer-term competitive goal. Review any public-review prerender/cache design against consent changes, blocks and spoiler presentation before implementing it. Preserve private diary/friend/inbox/plan/profile noindex boundaries.

Example proposed title: “Alien (1979) – Reviews & Where to Watch | Flixie”. This is proposed copy, not a claim that the page will rank for every query. Do not create fake reviews, misleading availability claims, duplicate country pages or a bulk catalogue of empty pages. Existing numeric URLs can remain canonical; descriptive slugs are optional and would need redirects, not a prerequisite for discovery. Google’s starter guide supports useful content, accessible links and descriptive titles, with ranking changes assessed over time: https://developers.google.com/search/docs/fundamentals/seo-starter-guide .

Current Movie/TVSeries structured data describes public title facts. Do not add aggregateRating from the wider-community/TMDB fallback as though it were a new independent Flixie review aggregate. Review snippet markup has separate requirements, including visible matching reviews and no aggregation of ratings from other websites; check the actual independently collected Flixie reviews before any future markup. Main product wording remains Community rating, with source information on demand. https://developers.google.com/search/docs/appearance/structured-data/review-snippet .

Measure non-brand movie queries, indexed canonical title URLs, impressions/clicks and arrivals that proceed to discovery/sign-up. Search Console ownership/access and current query data were not inspected or changed; no indexing submission, external outreach, new content campaign or scheduled catalogue job was performed. Best next step: get the public title-page release live and validate it, then expand the catalogue. No change to the current corporate/information-page proposal is implied.


## Requested Firebase website setup — 15 November 2026

The user authorises adding `www.flixie.co.uk` and `flixie.co.uk` and getting Google/Apple sign-in working. Both domains were added to project `flixie-9a8eb` through the authenticated official Firebase CLI client, preserving all five existing domains. Google and Apple were already enabled; Apple has Services ID `com.flixie.web` and team/key/private-key code-flow fields present. No provider secret was printed, copied into the website, rotated or changed. The registered FLIXIE Web App public configuration was retrieved with the official CLI and projected to five browser-safe fields. Its existing key permits the required Firebase Auth/token APIs and does not permit the Generative Language API; no key restriction was changed.

The production build now initialises that Firebase app with no private environment-file dependency. A regression verifies the registered production app and secure API; the local-isolation regression remains. 96 focused website checks, TypeScript, build34 and SEO28/HTTP checks pass. The development5174/5175 previews deliberately retain fictional emulator authentication. Real-provider testing uses the separate production build at `http://localhost:5176/app/sign-in` in Chrome; its API is the existing production backend.

The user chose to complete Google login themselves. It returned to an existing signed-in Flixie session, including the account’s avatar/badges and watchlist. The subsequent screenshot’s profile error was diagnosed independently: the production API returns404 Cannot GET /profiles/me. Those web-profile/directory/public-review API additions exist only locally at that point. The isolated compatible backend patch was released from deployed commit 034c7ff21b48b788f6b0ca6a7848338d250e5702; no frontend fallback exposes broader legacy account data. Backend release status: deployed and verified 15 November 2026: a35f940dfeb5aa10e312e5a1f6816d6f336545c9, GitHub run 43660283119; 986 checks pass, no migration/data jobs or release messages. The existing signed-in owner profile now loads with avatar/badges/favourites and no error. This does not publish the consumer website/root or change the live corporate pages.

Apple’s existing-account website round trip was subsequently confirmed by the user on15November2026, including their profile, watchlist and diary. The earlier morning deferral is complete. No sign-in account was selected by the agent, no new Terms were accepted, and no favourite, diary entry, friend request or other real account content was changed. Safe Firebase/domain/key/SEO receipts and final frontend logs are under `.impeccable/review/auth-readiness/`.


## Home, diary and shared footer — 15 November 2026

The shared `Footer` is used by corporate pages, connected WebApp and public title/person server shells (including the generic app loading shell). Corporate/features/legal/support/deletion URLs and actual store destinations are retained. Footer text links use weight with hover/focus underline; activity links follow the same treatment. Sidebar224px on ordinary desktop and208px tablet reserves icon, wrapping label and tabular full count; ultrawide shell cap remains1920px. Home right rail is300px, collapses before squeezing primary content. `homeSavedFilms` selects three unique actual films with Watch soon first; container widths show1/2/3 without altering save/priority state. Recent diary and picker share width on desktop.

`Diary.tsx` owns compact month-grouped List, search, Calendar and centred review reader. Calendar keys preserve the stored calendar day, support month/year navigation, same-day watches and undated entries. Dates choose actual entries; list and calendar share data. No diary writes were added. Review title/body remain out of list markup; spoiler title/body stay hidden until Reveal review, and private notes never enter the reader. Semantics, keyboard buttons, native modal focus/escape and200% text reflow remain available.

`AuthForm` derives completion mode from the current identity as well as explicit Join state. An identity arriving after a public-title login dialog mounts therefore sees First name, Username, identity Email, community preference and unchecked required Terms, rather than a disabled sign-in form. Service errors retain reload/different-account recovery. This was exercised with the guarded Auth-only local fixture; no account completion or Terms acceptance was submitted. Google round trip was previously verified; the user subsequently confirmed Apple sign-in and existing-account continuity on15November2026.

Title actions: active favourite red, watchlist gold, Share light blue; labels/icons/pressed state remain. Zero regional viewing offers show only the country empty state. Movie overview requests `/movies/:id/cinema-status?region=GB`; see backend `docs/web-cinema-status.md`. Only positive source/country/freshness-validated data renders the badge; unavailable/older servers hide it. Backend stores six-hour regional snapshots in the existing compact cache, with full IDs and top12 preview rows, preserving native now-playing response fields. No new schema migration.

Evidence: `.impeccable/review/home-diary/`,103 focused website regressions,7 backend cinema/cache checks, types,34 rendered pages/28 sitemap URLs, local browser phone/tablet/desktop and200% text. These UI/cinema changes remain local; no consumer frontend or cinema API deployment performed.


### Native button colours and browser recolouring —15November2026

The user requests native app colours after a screenshot of a deep-purple primary button. AppTheme's actual primary is#7C4DFF with white label. The primary web variable already had that value, but actual Chrome computed#2A009E due to injected Dark Reader styles. The static page now carries the extension's supported `darkreader-lock` marker and the app declares `color-scheme:light dark`, retaining OS-following native themes. Reloading the user's preview proved#7C4DFF/#FFFFFF and zero injected Dark Reader style nodes. No global extension preference changed. Source: https://github.com/darkreader/darkreader/blob/main/CONTRIBUTING.md#disabling-dark-reader-on-your-site .

Consumer action tokens now match native: primary#7C4DFF; selected favourite#E57373 dark/#AD3C50 light; watchlist#FFC857 dark/#8C630E light; Share#5599FF dark (actual movie/show hero Share value) with accessible#185AB0 light text on light surfaces. Primary/link/palette roles remain distinct; title labels/icons/pressed state are preserved.104 web regressions including palette contrast and all rendered-page opt-out assertions pass, plus types/build34/SEO28. Evidence in `.impeccable/review/app-colours/`; desktop proof contains only public sidebar labels, phone uses fictional Alex. Existing13-capture review covers layout; a separate narrow colour review covers this correction. Frontend remains unpublished.


## Email/password sign-up stability —15November2026

`AccountGate` now owns the stable signed-out boundary. Auth/profile loading keeps AuthForm mounted rather than discarding the draft. During submission the form and the two original checkbox nodes remain present with their chosen values, controls are disabled, and a ref lock prevents repeated requests before React commits busy state. Failure preserves draft for explicit retry. Existing-account signin does not expose registration fields before profile lookup finishes. Changing account clears the draft and required Terms choice.

Route changes close the prior route's login dialog, and the gate suppresses an inline auth form while a dialog already owns authentication. Browser Back previously produced two forms/four checkboxes/duplicate field IDs; the same flow now has one form/two checks/no open dialog/no duplicate IDs. New `scripts/check-signup-form.test.tsx` covers the real React transitions with mocked session/no network via development-only jsdom. Five targeted tests and109 total website regressions pass; types/build34/SEO28 and desktop/390px browser checks pass. Evidence `.impeccable/review/signup-stability/`. No real account was created or Terms accepted by the agent; no backend/provider change or consumer publication. User-confirmed existing-account Google/Apple sign-in remains confirmed.


## Publication verification —15 November 2026

The release workflow now runs the browser regression suite alongside TypeScript, analytics and generated SEO/HTTP checks before uploading to the existing Azure Static Web App. It writes `/release.json` with the exact deployed commit, served with no-store and noindex headers for live verification. `/app` is the browser product entry point; the existing corporate `/`, features, support, privacy, terms and account-deletion routes remain public. A successful deployment is recorded separately after the workflow and live checks complete. Physical phone/laptop and new-account journeys remain user acceptance checks.


### Verified live publication —15 November 2026

Published to the existing Azure Static Web App as `fda43a0d0deaf7e6d747f6cb0471c284dd3b0702`: https://github.com/lauradouglas/flixie-corp/actions/runs/43713088843. The successful workflow ran109 browser regressions, TypeScript, analytics,34 rendered pages and28-URL SEO/HTTP checks. `/release.json` on the live HTTPS host returns this exact commit with no-store/noindex.36 live URLs, both store redirects, public corporate/legal/support/deletion pages and both association JSON resources passed verification. The root remains the corporate site; use https://www.flixie.co.uk/app for the browser product.

The prerequisite regional cinema API is live as `323f3c8980a731d01c788fc16cfe1b777fefbe75`: https://github.com/lauradouglas/FlixieBE/actions/runs/43712111175, with989 passing backend regressions. The native top12 response retains synopsis and score fields; live GB cinema membership and invalid-ID handling are verified. No migration or production fixture ran.

Anonymous live checks at1280px desktop and390px phone confirm enabled Google/Apple controls, exact native purple and no horizontal page overflow. The reported Join→search→guest save→Create account→Back journey now returns to one form, two checkboxes, zero dialogs and no duplicate IDs, with Terms unchecked. No real signup, Terms acceptance or real activity write was performed. Physical phone/laptop acceptance and new-account journeys remain for the user. Existing-account Google/Apple successes were previously confirmed by the user. The initial API CI helper typing issue was corrected before the successful release; Azure restart completed before the new endpoint was verified. No release message was sent.

## Prepared public browsing navigation and guest episode defaults — 15 November 2026

The user requested Home and a search bar always at the top of public pages,
using the Adrian Grenier page as the example, and visible episode details by
default when signed out. `PublicBrowseHeader.tsx` and
`public-browse-header.css` now own the shared sticky guest header in
`PublicTitleShell`, public `PersonPage` and guest `WebApp` branches. The wordmark
and labeled Home link point to `/`; Sign in/Join Flixie preserve the public
continuation. The search form uses native GET `/app/search` and input name `q`
before hydration, with the existing client search handler on connected routes.
Desktop keeps Home, full visible search and account actions in one row, including
the native GET form before hydration. The user's later IMDb phone reference
supersedes the initial expanded phone search. The existing phone/compact-landscape
selector shows native menu, wordmark, search icon, Sign in and Use app; at <=360px
the official F replaces the wordmark. The bounded scrollable menu exposes Home,
Films & TV, company/support links and Create an account. After hydration, search
disclosure reveals and focuses the 16px input; menu/search exclude each other and
Escape restores focus to the closed control. Route changes reset disclosures.
Phone targets remain at least 44px, and Use app follows existing `/download`.
Sticky `top: 0` and 160px public anchor clearance keep navigation available during
long detail pages. Signed-in bottom tabs, profile and compact member search are
unchanged.

`ShowEpisodesSection.tsx` and `showSeasons.ts` now default guests to checked
Show episode spoilers, with actual names, complete stills and descriptions
visible. Unchecking conceals unwatched details; checking restores them. Explicit
choices are keyed to the viewer, preserving signed-in unwatched protection on
account transitions. Watched episodes remain visible, progress eligibility is
unchanged and review spoiler disclosures remain separate. This supersedes the
unqualified unwatched-default wording in the earlier Favourites, show episodes
and Pick for Us implementation note; that earlier note remains historical.

The user corrected the footer requirement after phone inspection: use the app
theme, not fixed corporate charcoal. `src/web/app-footer.css` aliases the shared
footer's local background, card/lift, text/muted, line and accent variables to
existing `--fx-*` roles, with inherited light/dark color scheme. Corporate pages
retain their marketing footer. A companion span in `Footer.tsx` uses the exact
approved wordmark PNG as an alpha mask at 96x32, with two flat app-ink/brand-purple
colors meeting in the measured 64.33% gap. Letter shape and aligned bottoms are
unchanged; corporate pages keep the original image and hide the companion span.

Prepared verification: 112 focused web regressions, TypeScript, production build
with 34 prerendered pages and 28-URL SEO/HTTP checks pass. Local production-build
browser evidence verifies Adrian Grenier → Alien guest search, header top 0 at
scrollY 1000, compact phone menu/disclosed search without horizontal overflow,
and Newsroom guest names/stills/descriptions visible with reversible uncheck/check.
Standalone built-page fixtures with same-origin CSS/assets show footer background
equal to app background in light (rgb 243,237,252) and dark (rgb 21,21,34), with
an enlarged-text fixture without page overflow. Final independent disposition is
ship for local source/capture and mockup scope in
`final-theme-home-verdict.md`; its two responsive findings are resolved. The
mockup design still awaits the user's review. Captures and
contract/finish receipts are in `.impeccable/review/guest-homepage/`. No real-account
write, signup/Terms acceptance, backend or native change was performed. This
prepared extension is not yet live; the prior fda43a0 publication remains a
separate completed release until the current release receipt supersedes it.

The root-homepage proposal is separate and remains mockup-only in
`/Users/lauradouglas/.codex/visualizations/2026/11/14/01a1d9db-075d-7a70-b86f-92cf4af182ff/flixie-public-homepage.html`.
The user authorised this exploration, which includes movies/shows, clear sign-in/signup,
country-specific In cinemas, Features/About and legal/support/footer routes.
The proposed response to the user's location question is saved country for
members and an explicit country selector for guests; that mechanism is not
user-confirmed and requires agreement when implementing it. The artifact uses
public API cinema snapshots for GB/IE/US and
sends no account details. Its footer follows the app theme; an optional phone app
banner is a local design control, while the actual website retains existing
Safari app metadata. It does not implement root routing, saved-country integration,
precise geolocation, nearby venues or showtimes. Catalogue/cinema wiring, root
behavior and publication remain separate work; the mockup design awaits the
user's review. The durable scoped direction is
also recorded in `.impeccable/public-browse-brief.md`.


**Public browsing follow-up released — 15 November 2026:** Website commit `57388417a2bc6ed5d58f93e2ac39221b8bb54d86` deployed successfully through [Azure workflow 43720282308](https://github.com/lauradouglas/flixie-corp/actions/runs/43720282308). The app-themed connected footer, compact guest phone header/full desktop search and guest episode defaults are live. 112 focused checks, TypeScript, build34, SEO28 and HTTP/device/store checks passed; 36 live URLs and two store redirects verified against the exact release marker. Finish review: ship. No backend/native deployment, real-account write or notification. Root homepage remains a mockup awaiting user design approval; the user explicitly wants to review it before replacement/publication. Country selection is a proposed mechanism. No further homepage deployment is authorised by this receipt. Physical phone/laptop testing remains with the user.


## Public discovery root implemented — 15 November 2026

The user's later “implment new home” approves implementing the new public root,
including wee complete posters beside cinema titles. This explicitly supersedes
the earlier mockup-only/root-review status above. The5738841 live follow-up remains
historical; this implementation is local pending its new Azure release and exact
release receipt. No earlier publication receipt is rewritten as this release.

`PublicHome.tsx`, `public-home.css` and `publicDiscovery.ts` implement guest `/`.
`site.ts`/`views.ts` select the new root and preserve the original `HomeView` at
`/welcome` as Meet Flixie. Members entering `/` continue to their personal `/app`.
Features/About, FAQ/support, Privacy, Terms, deletion and both stores retain their
paths; the footer exposes Meet Flixie and the shared wordmark returns to `/`.

Actual `/movies/popular` and `/shows/popular` feeds show up to six films/four shows
initially, with reversible expansion to twelve each. Regional `/movies/now_playing`
shows three cinema cards initially and up to twelve expanded. Small complete 2:3
posters are64×96px desktop or56×84px phone. The cinema selector offers GB, IE, US,
AU, CA, NZ, DE, FR, IN and BR, defaults to GB and retains an explicit local browser
preference under `flixie-cinema-country`. It performs no GPS lookup or account
country update. Changes clear the old country immediately, reset expansion and
show selected-country loading/error/retry/empty states. Country listings and
Check local cinema showtimes do not imply nearby venues or actual showtimes.

`src/catalog/discovery.json` supplies a dated finite public film/TV snapshot in
server HTML, refreshed by the existing live popular routes after hydration.
`discoveryFilms` validates/bounds IDs and titles, accepts safe poster paths and
projects release dates; no account/owner, score or review fields are retained.
Failure retains the snapshot with its saved date and retry. Cinema is checked
live, with no static claim of current availability. Public transport sends no
bearer and uses `credentials: omit`/`cache: no-store`.
`scripts/sync-home-discovery.ts` explicitly refreshes only public film/TV fields,
requires HTTPS or loopback and preserves the previous snapshot if a feed is empty;
no scheduler, account fixture, backend/schema or metadata source was introduced.

Guest Save reuses the existing centred auth continuation. The picker and mood
links carry safe `next` intent into `/app?pick=…`; existing member/profile and
explicit Terms gates must settle before the existing picker opens. The root uses
inline `WebsiteAnalyticsChoice` in normal flow, preserving the existing consent
logic and choices rather than placing a bottom overlay over discovery.

The source preserves app light/dark roles, full artwork, current compact phone
header and themed footer. The scoped responsive fix replaces forced phone poster
columns with rem-based auto-fit, lets footer navigation groups wrap, and places
Pip's heading/art in flexible wrapping space. This resolves the review's narrow
200% reflow finding without shrinking text or changing global tokens.

Supplied checks passed116 regressions/types/build35 and29 sitemap/SEO URLs before
the reflow batch. Four focused cases, TypeScript, build35/SEO29 and analytics pass
after that batch; release CI will rerun the full116. Actual browser checks cover
GB→US→GB,12-film/show expansions, Save opening auth, signup's two checkboxes, mood
continuation, Meet Flixie's preserved page and wordmark return to root. Desktop1440,
tablet820 and dark phone390 captures are actual browser evidence. Light390 and
320px/200% are passive current-DOM fixtures, not interactive theme or OS text-size
verification. The reviewer scored the responsive finding resolved across all six
captures; current documentation now resolves the stale-status finding. Receipts:
`.impeccable/review/public-home-implementation/`. No physical-device acceptance,
completed real/new signup, Terms acceptance, completed new member-intent journey,
real-account write, backend/native change or new deployment is claimed here.


## Public discovery homepage released — 15 November 2026

This supersedes the implementation-pending status above. Website commit
`13fcdd1b4f90ff0b7cf6db73de364763c6e4da62` is live through
[Azure workflow43736973395](https://github.com/lauradouglas/flixie-corp/actions/runs/43736973395).
The exact no-store release marker,37 live URLs and two store redirects pass.
Production CI passed116 website regressions, TypeScript, analytics,35-page build
and29-URL sitemap/SEO/HTTP checks. The reviewer scored both named reflow and
documentation fixes resolved, with disposition ship. Actual live guest Home and
Meet Flixie were verified; all three64×96 cinema posters loaded. The valid live
full-page capture and immutable source ZIP are beside
`flixie-homepage-live-release-20261115.json` in the task artifact directory.
No backend/native release, real-account mutation or release notification occurred.
Local responsive captures cover desktop, tablet, phone and narrow200% text; no
physical-device or completed new-account registration claim is added. An extra live
phone capture was not completed after the browser connection became unavailable.


## Saved and detected country discovery — 15 November 2026

The user explicitly requests saved profile country for members, guest country
detection and the same region for popular movies/cinema instead of the backend US
default. This supersedes manual-GB/ten-country behavior;13fcdd1 remains the prior
homepage release. Current country source is complete locally, with new website
publication pending final review/backend readiness and its exact release receipt.

`browseCountry.ts` resolves members' saved profile country ahead of guest
preferences. A temporary manual page override resets on account/profile-country
changes without updating the profile. Guests' saved `flixie-cinema-country` wins
over first-party detection, cached successfully in the session for one hour.
Invalid/missing/failed detection visibly falls back toGB and keeps manual control.
All250 current choices are available, including UK/XI→GB aliases. The selector
sits above both movie/cinema feeds; saved/estimated/loading/unavailable hints and
a wrapping label/10rem select basis preserve clarity at narrow enlarged text.

Public movies now request `/movies/popular?region=…`, matching
`/movies/now_playing?region=…`. Region/ready keys clear old-country results and
ignore late replies; cinema expansion resets. TV remains `/shows/popular` without
regional claims. The finite movie SSR fallback and refresh script are explicitly
GB-only; a different-country failure shows its own error/retry instead of GB
titles. The public field projection and no-bearer/no-cookie transport remain.
Members retain root→personal `/app`, with Home/sidebar Explore films & TV opening
noindex `/app/explore` in their existing authenticated shell. Title providers,
cinema status and Watch options inherit this resolver and wait for readiness;
Watch options permits a temporary selection. Auth/Terms and privacy boundaries
remain unchanged.

The additive anonymous `/guest/country` estimates country inside the existing
Flixie backend. Bundled7.9MB country-only MMDB is public-domain PDDL-1.0 from
sapics/ip-location-db, with published SHA-256 verification/provenance in
`data/geoip/` and MIT maxmind reader. Azure uses its overwritten client-ip only
on Azure; other environments ignore forwarding headers and use socket IP.
Response contains country/source only with `private, no-store`/`noindex`. No GPS,
city/coordinates, third-party visitor lookup, IP logging or account write is added;
request address is used only in lookup memory for this purpose. Dataset refresh
is deliberate download/checksum/provenance/tests/reviewed release, not a runtime
download or scheduler. Parent-updated PrivacyView adds the factual country
paragraph and15November date; this documentation pass edits no policy.

Supplied checks pass120 website regressions/types/build35/SEO29 and993 backend
regressions/types/build, including compiled database path. Country/account/manual/
race/failure/transport checks use fictional accounts and controlled responses.
Desktop1440/phone390 show Ireland in the actual browser;320px/200% light is a
passive current-DOM fixture with serialized Ireland and eager artwork, not an
interactive OS/theme or physical-device test. The reviewer scored the country-row
fix resolved across all three rebuilt captures; documentation is reconciled for
its final verdict. Three unchanged detector
advisories remain documented; no additional detector pass is run here.

Backend993 CI checks passed and5e4985524b43481763f14b9f18e88cab2bf1f56b is deploying
through isolated workflow43743118572;
the release owner records readiness/live behavior and the new website SHA
separately. No schema/migration, production data job, main branch change, native
release, real-account update or release notification is asserted by this record.
Receipts: `.impeccable/review/country-discovery/`.


## Country-aware discovery released —15 November2026

Supersedes the pending-release status above. API5e4985524b43481763f14b9f18e88cab2bf1f56b
is live through workflow43743118572; its actual country response returns only
country/source, with private no-store/noindex. Website184deb7cd7940fab0782b31e726cae5dafd1f68b
is live through workflow43744358464.120 web and993 backend checks, types/build
and35-page/29-sitemap SEO/HTTP checks pass. Exact website marker,37 checked URLs,
two store redirects, member Explore noindex and the factual privacy paragraph
were verified. Actual guest browser automatically selectedGB and showed the same
United Kingdom labels on popular films/cinema, with6/3 cards and all cinema art.
Reviewer scored both named fixes resolved: ship. Receipts, immutable source ZIPs
and live capture: flixie-country-release-20261115.json in the task artifact folder.
No account settings/activity, native app, database schema/data job or release
notification changed. Real-member transitions remain covered by fictional
React/transport tests; no new real-account login or physical-device claim.


## Corporate colour consistency —15 November 2026

The user authorises matching the corporate side to the app palette. One shared
`src/theme.css` now owns native-derived light/dark ground, surfaces, text, border
and accent values. Corporate utility colours alias it; old warm charcoal
hardcodes in the marketing homepage are replaced with these roles. The header
keeps app dark chrome, primary CTAs use app purple/white, and every footer has
the same themed ground and single-image wordmark. Existing corporate type,
layout, imagery, copy, routes, legal text and store destinations stay intact.
This supersedes earlier statements that corporate colours/footer stay separate.
Source complete locally; final checks and publication recorded below.


## Website mobile and provider handoff —15 November 2026

Corporate colour consistency is published at7f008f246631a18644563b40487c00243ba6108d
through successful Azure workflow43747753737; notification job skipped.

User phone reports extend the current task: remove duplicated upper navigation
on mobile, keep own profile in the header, improve the saved button, and improve
Flixie's backdrop during Apple sign-in. Scoped CSS selectors now outrank older
shared chunk styles, preserve desktop navigation, toggle phone search, hide
header sign-out and avoid sticky touch hover. Saved title actions use native gold
#ffc857/dark ink#261735 with “In watchlist”; existing save/remove API behavior
stays. Share/favourite semantic colours survive chunk ordering. Narrow/enlarged
text action groups stack. AuthForm shows branded F/provider progress instead of
the form while waiting, then restores draft/error/button focus after cancellation.
Existing provider SDK/config/consent remain.122 checks/types/build35 pass with
fictional provider waiting/cancel/profile-loading tests and local compiled-CSS
phone light/dark, desktop and enlarged-text inspection. Automatic approval review
blocked starting live Apple auth; no actual external-provider/device retest claim.
Final publication recorded below.


## Published corporate/mobile/provider update —15 November 2026

Corporate palette7f008f2 and mobile/provider follow-up
d4a351d80ac1780ec5dc57fe46f92108b9cab927 are live. Follow-up workflow43749208954
succeeded, including122 web checks/types/build35/SEO29. Notification job skipped.
Exact release marker and37 public/legal/store URL checks pass. Live corporate
body/main/footer compute#151522, header#10111b, primary#7c4dff and themed footer
wordmark visible. Compiled-CSS fictional phone/member/provider checks retain the
limitations above. User explicitly chose the real Apple test on their iPhone; no
live Apple auth retry or credentials/consent submitted. Final scoped review: ship.
Durable receipt: flixie-mobile-corporate-release-20261115.json in the task artifact
folder, with immutable source ZIP and phone/corporate/provider preview images.

## Direct Apple web sign-in and provider buttons —15 November2026

The user supplied a physical iPhone screenshot identifying Firebase's white
“Continue to the app” helper, superseding the earlier assumption that only the
owned Flixie backdrop needed theming. They explicitly approved removing that
helper and standard Apple/Google buttons. AuthForm now uses official provider
artwork and scalable text; provenance is in public/web/providers/SOURCES.md.

Apple alone uses the official Apple JS SDK with popup/web_message mode, the
existing Services ID com.flixie.web and the already registered return URL
https://flixie-9a8eb.firebaseapp.com/__/auth/handler. SDK loading and cryptographic
nonce preparation happen before the click so signIn() keeps Safari user
activation. Each attempt has a single-use random state and SHA256-hashed nonce;
state/token structure are checked before Firebase signInWithCredential receives
the Apple ID token plus raw nonce. Firebase remains the identity authority. No
provider secrets, Firebase domain configuration, backend or native code changed.
There is no fallback through the old Firebase popup helper, token persistence,
manual identity linking, implicit Terms agreement or automatic profile creation.
Google retains the existing Firebase popup. Email and Google stay usable if the
Apple script fails; explicit retry and cancellation restore one form and focus.

128 browser regressions, TypeScript, build35, SEO29/HTTP and campaign checks pass.
An offline check of Apple's actual1.5.7 SDK intercepts window.open and confirms
response_mode=web_message, state/nonce and promise return to the original page;
it does not contact Apple or Firebase. Built-CSS fictional mobile/desktop and
large-text views verify the controls and cancellation. Real iPhone Apple/Firebase
credential exchange is reserved for the user's test, not claimed by simulations.
The Friends mobile redesign remains a separate three-option mockup comparison;
no Friends component/data/privacy behavior is changed by this release.

## Selected compact movie/show Friends section —15 November2026

User selected Compact list from the mobile comparison and requested implementation.
The real shared FriendsSection now has title/privacy, a clear average/rating-count
summary, watched/recommended totals and one aligned list on the page background.
Each user's actual AvatarLink/profileBadges and name/profile navigation remain.
No rating is shown for unrated friends and no review snippet is introduced.
Guest gating, account/title scope, backend privacy, loading, errors and empty state
remain unchanged. Readable desktop width is52rem; narrow/enlarged text reflows a
score below metadata instead of squeezing status words. Dividers are between rows.
128 existing browser regressions, TypeScript, build35 and SEO/HTTP checks pass;
built-CSS fictional phone/desktop, long-name,200% and guest/unrated states are
verified separately. Native source, backend, real user data and database seeds
are unchanged. Existing guarded local movie-opinion seeds remain available.

## Apple sign-in regression: restore verified Firebase flow —15 November2026

User physical testing reports that direct Apple JS SDK sign-in returns to the
sign-in page after Face ID/Apple confirmation. This supersedes that transport's
local-pass status above. Exact direct-flow failure code/stage is not captured;
the earlier complete Firebase Apple route had been verified by the user.

Apple and Google now both call Firebase signInWithPopup with their proper provider.
Remove the separate Apple SDK loader, prepared nonce/state/controller, credential
exchange and preparation-dependent UI. Keep the official branded buttons and
existing progress/form/focus recovery. Firebase remains responsible for OAuth,
identity, persistence and profile loading. No domain/secrets/account/native/backend
change or automatic identity linking/Terms acceptance is performed. A provider
credential rejection no longer asks the user to check their email password.

126 browser checks/types/build35 pass. Four new integration regressions exercise
the real AuthProvider/AccountGate with only the Firebase network boundary mocked:
existing Apple/Google member continuity, duplicate-click lock, cancellation/focus,
provider-specific error recovery and new-member explicit Terms. Tests for the
retired standalone SDK controller/preparation UI are removed because that flow is
removed. No real session is started and physical acceptance remains the user's test.
Restoring Firebase also restores its white transition page; that cosmetic issue
remains open and must not be reported as solved by this repair.

## Full-screen mobile tasks —15 November2026

User requested full-page mobile picking and rating/reviewing. Existing Sheet gains
an opt-in mobileFullScreen presentation, used by WatchLog and PickForUsDialog only.
These are full-viewport task views retaining native dialog focus/inert/cancel
behavior, not new browser routes. The header and actions remain in place while
the body scrolls; app ground, safe-area padding and square edges match the app.
visualViewport sizing handles keyboard height/offset at scale1 and clears on
larger layouts/pinch zoom/cleanup.680px phones and short coarse-pointer landscape
use this presentation; wider/tablet/desktop dialogs stay centred. Busy close,
single-save/checkpoint, privacy, recommendations and account semantics are intact.
The related Watch Plan composer/ranking/profile editors are not silently changed.

129 web regressions/types/build35/SEO29/HTTP/analytics pass. New tests exercise the
real picker/review components against fictional APIs: draft survives resizing,
one watch plus linked review saves, chosen mood/time reaches the returned film,
viewport listeners clean up and desktop/zoom sizing clears. Built-CSS local IAB
views verify390×850, short430px,1440px desktop and320px/200% light text; date/rating
reflow stays accessible. Real iPhone keyboard behavior remains user verification.

Flutter feasibility: the native repo includes web scaffold and web sign-in code,
but no complete browser build/compatibility audit was performed. Storage/push and
other mobile integrations need review before reuse. The user accepted matching
the app within the existing website for now. Public searchable HTML content stays;
no Flutter framework migration, native change or backend/schema/fixture write.

## Loading and placeholder audit — 16 November 2026

The user requested a whole-website pass, including the first load and correct
placeholders for each device size. Shared loading primitives now select the actual
content shape: film/TV grids, cinema rows, saved-film previews, diary/poster rows,
people/activity, Watch Plans, title/person details, profiles, episodes, cast,
photos, provider choices, avatars and forms. They reuse the destination grids and
breakpoints; episode stills remain landscape and film artwork remains full 2:3.
The decorative shapes are hidden from assistive technology, with a single readable
status and reduced-motion support. Pending Home friends/plans no longer briefly
claim that their data is empty.

A small official-F startup treatment renders before JavaScript on dynamic routes.
Prerendered public pages keep their actual content. If a view chunk fails, the
startup state provides an explicit retry; existing public HTML is retained.
Known title metadata and person filmography stay visible during their live refresh.
Posters reserve portrait dimensions, show a neutral loading surface, and recover
when their artwork source changes. Cached poster completion is checked after
hydration. Existing error/empty/retry, privacy, auth-draft, country and badge rules
remain in their original owners. No database seed or API change is needed: pending
state QA uses explicitly fictional local fixtures and holds requests in memory.

Verification: TypeScript; the website's 147 regression checks (including six new
loading regressions); production build with 206 prerendered pages; SEO and route
checks. Browser QA covered all 20 loading layouts at CSS widths 320, 390, 430,
820 and 1440, plus 844×390 landscape and 320px with 200% text. A further 36 pending
page checks exercised Home, Watchlist, diary, friends, plans, search, title, person,
profile, notifications, public discovery and startup at 390/820/1440. No horizontal
page overflow remained. These are browser viewport checks and fictional pending
fixtures, not physical-device or production-account tests. Reduced-motion behavior
is implemented in CSS, not a claim of an OS preference test.

Source/test preview artifacts are in `.impeccable/review/loading-states/`, including
`geometry.json`, `phone.jpg`, `startup.jpg`, and the development-only fixture.
Status: local implementation verified. The user authorised website publication on
16 November 2026. Release preparation preserves the newer weekly sitemap update;
the exact deployment receipt will be recorded after the workflow and live checks.
No native release or backend change is part of this work.

## Page reload correction —16 November 2026

The user's 3.95-second recording of `/shows/1413` exposed a defect missed by the
previous horizontal-overflow checks: the title layout wrapper also carried the
`fx-skeleton-title` text-bar class, so its entire height became2.5rem and its
poster/copy painted over the footer. Title/person wrapper classes are now distinct
from decorative block classes. A focused regression enforces that separation.
Public page bodies reserve the viewport and contain the pending content, keeping
the footer below the page. Skeletons wait160ms, then fade briefly; quickly completed
requests can render their content before placeholders appear. Reduced motion keeps
the delay and removes the fade/pulse.

Shared scoped browser-layout CSS now enters through the initial stylesheet in its
existing order, rather than depending on the later connected-app JavaScript chunk.
Generated-page checks require title, public-main and placeholder layout styles to
be linked before hydration. Metadata, public/private data, auth drafts, poster
proportions, API contracts and the current sitemap remain unchanged.

156 regressions, TypeScript, analytics,206-page build and SEO/HTTP checks pass.
Actual browser checks cover20 loader layouts at320/390/820/1440,844×390 landscape
and320/200%text (120 cases), asserting vertical main/footer containment as well as
horizontal overflow. The recorded title pending→loaded→reload path is exercised
with fictional in-memory data; real production login and physical-device behavior
are not claimed. Diagnostic recording frames remain local. Evidence:
`/private/tmp/flixie-page-load-review/geometry.json` and `fixed-phone.jpg`.

## Browser titles and flowing biographies —16 November 2026

User screenshots identify a generic “Open a Shared Title” browser tab and the
expanded biography disclosure interrupting Nolan's text mid-sentence. Film/show
pages now apply concise actual public titles such as `American Horror Story |
Flixie`, and person pages use `Christopher Nolan | Flixie`. The shell applies route
metadata before child detail metadata, preventing it from overwriting a resolved
title. An exact-path guard prevents late earlier-page responses from renaming the
current tab. The unresolved fallback is `Films & TV | Flixie`; indexing/canonicals
and the reviewed static catalogue remain unchanged.

Biography is one complete text passage, preserving its paragraph breaks and full
text in server HTML. Long biographies have a seven-line preview; expansion reveals
the entire passage and places Read less after it. Collapse and keyboard focus use
the same accessible button. Person layout CSS is included in the initial styles.
160 regressions, types, analytics,206-page build and SEO/route checks pass. Four new
user-action regressions cover tab ownership/navigation/late results and biography
expansion/collapse/short text. Browser checks at1440/820/390 and320px with200%text
confirm one flowing passage, disclosure after the full text and no page overflow.
No biography facts, account data, API behavior or native UI changes are included.

# Personal rating on title actions — 28 November 2026

The user requests their saved rating on the film/show page shown in the supplied
The Diplomat screenshot. Signed-in title pages now read the current owner's
rating independently of public title loading and show `Your rating · 8/10` on
the existing rate action. Unrated titles retain Rate or Rate & review. The
existing show editor and film watch/review flow remain available, and saved or
cleared ratings refresh with the app's revision. The community score stays
separate. Account/title changes discard obsolete reads; failed personal reads
offer a retry without blocking the page or its actions.

Uses the existing authenticated movie/show rating endpoints; no backend or
database change is needed. TypeScript, 24 focused UI/transport regressions and
the 228-page production build pass. Browser layout checks use fictional in-memory
accounts in `output/playwright/personal-rating-preview.html`; no database seed
or real rating write is involved. Implemented locally on
`codex/show-personal-title-rating`, based on website `d97e373`; publication is
not part of this request.

## Shared watchlist reads — 23 December 2026

For [issue #26](https://github.com/lauradouglas/flixie-corp/issues/26), Home
and Watchlist use the same account-scoped response for membership, the total,
dates and filters. A fresh visit to either page makes one detailed watchlist
request. Watch Soon still supplies priorities separately. Starting on a page
that only needs membership makes a basic request. Visiting Home or Watchlist
then enriches that membership once. The shell discards the snapshot when the
account changes or the library is refreshed.

When details fail, the basic read keeps the saved titles usable. A retry can
restore release dates and filters. The Picks index skips membership unless a
pending save needs it. An article still reads the watchlist once. Confirmed
saves and removals update its state locally, including watchlist-only collection
saves. Logging a watch can change membership, so that flow still refreshes it.

Run the connected navigation and update checks with
`node --import tsx --test scripts/check-watchlist.test.tsx scripts/check-picks-actions.test.tsx scripts/check-picks-session.test.tsx scripts/check-article-signup-ui.test.tsx`.

## Wider watchlist, search and filters — 28 November 2026

User requests the saved-title grid use the available width within a sensible
limit, with search and app-style filters. `Watchlist.tsx` owns the page and its
account-scoped controls; `watchlistSelection.ts` owns pure search, filtering,
sorting and metadata merging. The collection uses up to 1600px within the
existing 1920px app shell, with full portrait posters and 44px removal targets.
At 1800px it shows nine columns instead of the previous six-column/940px cap;
phones retain two columns, with a one-column reflow at narrow/enlarged text sizes.

Search, films/TV and sorting sit above a collapsible filter panel: genre, year,
minimum community rating, maximum film/episode length, release and watch status.
Counts, clear, no-match feedback, stable missing-value sorting and account reset
keep the collection understandable. Current base membership wins over detail
enrichment so removed films never reappear from obsolete reads.

Filter details use the compatible backend `includeDetails=true` contract described
in FlixieBE's `docs/website-watchlist-filters.md`. No schema change is needed.
Older backends keep search/type/title sorting usable with honest retry feedback;
backend support must be released before enabling advanced filters in production.
The guarded local fictional account/fixtures have been seeded and checked through
the actual service. Browser preview data stays in memory and is not published.

36 focused website checks, 18 backend checks, both type checks and the 228-page
production build pass. Browser widths 320/390/820/844/1800/2560, including doubled
root text, show no page overflow. A user-reported cut-off preview was caused by
a forced 1800px testing viewport in a 1737px Chrome window. The final handoff uses
native window sizing and was resized between 1000px and 1723px with expanded
filters contained. Combined Horror + alien search gives four results; Clear
restores all 60 fixture titles. The user authorised publication of both the rating and watchlist changes on 28
November 2026. The website release preserves the newer Avengers catalogue at
0fb6158 and follows the compatible watchlist API release. Exact deployment
receipts and live checks are recorded after the workflows complete.
# Website signup and selected-film continuation — 5 December 2026

The user approved the homepage, film-page and December-guide mockups and asked
for implementation. Home now explains the Watchlist benefit and uses “Start my
watchlist”; guest film pages lead with saving, and guides explain making a
shortlist. Existing discovery, country selection, ratings and social features
remain connected. No production publication is part of this change.

`src/web/signupJourney.ts` owns one selected film/show per browser tab. It keeps
only the media reference, display title, safe poster, release date and safe
internal return route, for two hours. Closing auth, changing auth mode, navigation
and reload retain the selection. Explicit clearing, expiry and account-bound
cleanup discard it. Storage failure leaves a memory-only flow usable. Pending
saves wait for the account profile and Watchlist, bind to that identity, avoid
already-saved writes and block duplicate taps. A failed save retains an explicit
retry; account success and save success are separate outcomes. A confirmed
profile creation is retained through a failed profile lookup, so retry does not
create another profile or leave an endless loading screen.

Server-rendered save links carry `save=movie:<id>` or `save=show:<id>` to the auth
page. Public title data is resolved before showing the form. URL state alone
never authorises a Watchlist write for an already signed-in member: they must
confirm the save. A visible contextual auth submission also confirms the save.
No title text or arbitrary return URL is trusted from query parameters.

Optional PostHog events use the existing anonymous, consent-gated integration:

| Event | Trigger |
| --- | --- |
| `website_join_cta_clicked` | Explicit join or guest save CTA |
| `website_signup_viewed` | Registration form becomes available |
| `website_signup_started` | Valid registration submission or chosen provider |
| `website_signup_completed` | New Flixie profile is created and loaded |
| `website_signin_completed` | Explicit authentication loads an existing profile |
| `website_intent_completed` | Selected save succeeds, or is already saved |
| `website_intent_failed` | Selected save fails; retry remains available |
| `website_first_action_completed` | First successful Watchlist addition within 24 hours of signup, in this tab |

Only controlled `entry_point`, `intent`, `auth_method`, `action`, `reason` and
`outcome` labels accompany conversion events, plus consented campaign labels.
No film title/ID, account identifier, form input, raw error or full URL is sent
with these events. Passive auth restoration/token refresh is not a signup or
sign-in completion. Consent-off events are dropped, including while the SDK
loads. The first-save measurement marker is stored only with consent and cleared
on revocation. Functional selection retention does not depend on analytics.
Session replay, autocapture, person profiles and account identification remain
disabled. Consent and Privacy Policy copy describe the new measurement.

Local review: `npm run build`, then `node scripts/preview-signup-fixture.mjs`.
This binds only to `127.0.0.1:4197`, renders the real website components, and
replaces Firebase/API/analytics I/O with fictional local state. New-member,
returning-member and failed-save controls are confined to this fixture; none is
part of the deployed site. `demo@example.invalid` and any fictional password
work in the fixture. No production seed, real-account creation or deployment is
needed. Focused journey coverage is in `scripts/check-signup-journey.test.tsx`.


## In-place episode progress — 5 December 2026

Episode names, stills and descriptions now start visible for members and guests.
The viewer can uncheck Show unwatched episode details to hide unwatched titles,
artwork and synopses; watched episodes stay visible. Explicit choices reset across
account/show boundaries. Review spoilers and native app defaults are independent.

The episode section retains its loaded catalogue on revision/retry, rather than
replacing it with loading placeholders. Confirmed progress writes patch the row
and watched count immediately, then the parent revision refreshes data once.
Reads begun before a confirmed write are cancelled; account/show changes remount
the section and ignore late writes. Errors offer recovery alongside retained rows.
Action widths reserve space across Mark watched, Saving… and Watched.

Run `node --import tsx --test scripts/check-show-episodes.test.tsx
scripts/check-website-library.test.ts scripts/check-mobile-title.test.tsx
scripts/check-loading-states.test.tsx` and `npm run lint`. For a local-only visual
review, `node scripts/preview-show-episodes-fixture.mjs` serves the real section at
http://127.0.0.1:4199 with fictional data, 700ms writes and 1800ms refreshes; all
API I/O is replaced. The fixture uses a labelled generic cinema image and does not
write to a database or real account. The user authorised website publication on
5 December 2026; the exact release receipt is recorded after deployment.

## Watch Plan invitations

The Watch Plans hub offers a single film, a poll and a people/date-first start.
Title and Pick for Us actions keep the selected film. Long Watch Plan tasks fill
the visible phone viewport and stay centred on larger screens. The phone header
keeps a single close control, with the receipt action retained after creation.
The organiser can choose a title, manage links,
invite current friends and confirm agreed details. Participants can vote,
propose a change, agree, decline, deliberately rejoin, export a calendar event
and save their own viewing. Leaving a date blank has no implied time.

`/app/plans?invite=1` receives the secret only as a fragment. It is removed
from the address bar at mount. The reply, votes, revision and account binding
can survive refresh for 30 minutes in the same tab. Storage-disabled browsing
keeps the live in-memory flow. Opening or authenticating never submits a reply.
The user reviews their account and confirms. A suggested date opens the editor
after joining. The final proposal requires a separate save. Guest preview hides
the exact venue, message, other people and diary. A linked decline remains
limited until rejoining. Closing or saving clears the saved intention.

The API must support v2 reads, future links and actor-bound writes before this
client is enabled. The sibling backend browser test drives the actual web
components against guarded local PostgreSQL with a simulated signed-in profile.
The existing noindex rule for app pages covers the invitation route.

Already seen starts with a quick rating for today. The viewer can change the
date, leave it unknown, add a note or set cinema attendance before saving.
Log my watch keeps the existing detailed editor and starts without a date.
Only the viewer’s diary is updated. Shared viewings move from planning to
individual logging. Watching separately preserves the other viewers’ plans.

Both ticket links and shortlist entries open the matching movie. The ticket
and shortlisted films use the title page's trailer validation and player.
The player loads only on request. Unavailable artwork keeps its accessible
description without repeating the title in the narrow poster slot.
