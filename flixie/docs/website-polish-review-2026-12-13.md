# Website polish review — 13 December 2026

The user requested a wider pass for places that could feel cuter, then supplied
Watch options as an example and clarified that single diary-calendar posters
look too small. This is refinement of the existing Manrope, purple, full-poster
Flixie interface. Existing account, privacy, availability and save behavior stay
in their owning features.

## Changes

- **Watch options:** full portrait artwork and title in the persistent header;
  compact provider links in two columns when space permits and one on phones;
  clear subscription/free, rent and buy groups with counts. The country control,
  cinema evidence, empty/error/retry states and TMDB/JustWatch cost disclosure
  remain. Whole-row links retain named accessible labels and now share the
  overview's exact-title HTTPS TMDB link validation. Missing or failed logos
  have a provider-initial fallback. Desktop/tablet dialogs remain centred;
  the body scrolls within the viewport while Close stays accessible.
- **Diary calendar:** single posters use 70% of the cell's available inline
  space, up to 64px, instead of the fixed 36px desktop/24px phone cap. Existing
  two/three-layer stacks and exact total counts remain. The complete 2:3 art is
  contained. At 1440px the fixture single poster measures 54px, up from 36px;
  at 390px it measures 31px, up from 24px. Narrower enlarged-text cells fit the
  available width rather than forcing overflow.
- **Friends and Home activity:** small complete posters make film activity
  recognisable at a glance. Existing text/title links, dates, ratings and each
  member's own avatar border remain. Artwork is decorative to assistive tools.
- **Notifications:** unread surfaces use the existing 12px corner treatment
  and a compact tinted Unread badge. Read state, destinations, read/unread
  actions and account ownership are unchanged. Separators remain between rows.

## Review coverage and results

Initial desktop/phone review covered signed-in Home, Watchlist, Diary, Friends,
Watch Plans, Profile, Notifications, Search, Sign in, Join and a movie template.
Additional desktop/phone review covered public Home, Films, Features, FAQs,
About, Contact, Download, person and show templates. Existing poster-led
Watchlist, Plans, search/profile grids and public Home already carry the desired
identity; no broad replacement was warranted. Text-led informational pages keep
their reading layout. This is a template review, not a manual review of all 239
prerendered pages or every account state.

Changed views were checked together at 1440×1000 dark, 768×1024 light,
390×844 dark, 320×720 with doubled root text, and 844×390 landscape. The final
38-view batch had no horizontal document overflow, clipped options body,
missing fixture methods or JavaScript exceptions. Dialogs were centred at all
five sizes; long content scrolled inside them. Calendar selection retained all
1, 2, 3, 4 and 9 entries, with up to three visible stack layers. Country changes
updated all provider-link locales and Escape dismissed the dialog. Empty/error
browser states and failed-logo fallback were checked. No real accounts were
used or modified.

Validation: 288 website regressions; TypeScript; campaign analytics; browser and
SSR builds; SEO/HTTP/deep-link checks. The final dialog regression also covers a
failed logo, country changes, empty availability, invalid links, retry and close.
239 prerendered pages, 232 sitemap URLs and Azure hosting budget pass. The
required mechanical design scan returned zero findings. Existing build chunk
size and scheduled TV-snapshot fallback advisories are unrelated to this patch.

Reproduce with `npm ci`, `npm run build`, then
`node scripts/preview-responsive-fixture.mjs` in `flixie/`. The preview binds to
127.0.0.1:4203 and uses fictional data with live account writes blocked.
`/app/diary?stacked` covers 1/2/3/4/9 watches; `/movies/348?empty` and
`/movies/348?optionError` exercise Watch options empty/error states. Stop the
preview with Ctrl-C. Review screenshots and raw logs are temporary local QA
artifacts, not website assets.

Impeccable reported legacy PRODUCT.md schema, a stale DESIGN sidecar and an
unset build-path preference. These pre-existing records were left intact;
`init` and `document` own their optional refresh. No design-document migration
or replacement visual world is part of this request.
