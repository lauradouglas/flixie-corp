# More useful Home watchlist preview — 14 December 2026

The user requested more titles in “Waiting in your watchlist”, with Watch soon
and titles coming out soon first. The preview now includes up to 12 current saved
films/TV titles instead of four, in the existing compact horizontal row. Explicit
Watch soon choices lead in their saved selection order. Other known future
release dates follow, earliest first; remaining titles keep the library order.
“Upcoming” follows the existing app/watchlist meaning of a future calendar date;
there is no arbitrary 30/60-day cutoff. These are catalogue dates, not proof of
regional cinema, streaming or subscription availability.

Cards keep full portrait art, working save/remove controls, complete wrapping
names and the full Watchlist link. Watch soon and upcoming-date hints explain
the order. Previous/next controls disable at the row's edges, support keyboard
focus and respect reduced-motion preferences. Native horizontal scrolling and
keyboard arrow scrolling remain. Sparse lists use only actual saved titles.
The separate one-to-three featured “Saved for another night” cards retain their
existing purpose and limit; a priority title can also appear in the larger row.

Basic watchlist responses omit release dates. Home therefore reads the existing
authenticated `watchlistDetails` endpoint once per owner/revision, as Watchlist
already does. It returns cached database fields; no per-title metadata/provider
scan or new backend endpoint is introduced. Details enrich current library
membership, so a stale Watch soon/detail response cannot restore a removed row.
Film and TV identities remain distinct even when numeric IDs match. Missing or
invalid dates are not promoted. A date-read failure keeps basic saved titles
visible with a scoped retry; independent Home feeds continue to settle normally.

## Validation and reproduction

All 292 website regressions, TypeScript, analytics privacy, production/SSR builds
and SEO/HTTP/deep-link checks pass. Added focused checks cover the 12-item cap,
Watch soon order, nearest upcoming dates, same-day/invalid/missing/ISO dates,
film/TV ID collisions, immutable input order, stale membership, in-place removal
and refill, scoped retry, browse arrows and previous-account detail isolation.
The existing sign-in fixture now supplies the added metadata read without
changing its no-guest-flash assertions.

The final browser pass covers 1800×1100, 1440×1000, 768×1024 light, 451×1052,
390×844, 320×720 with doubled text, and 844×390 landscape. All contain 12 distinct
cards in the expected order, with complete 2:3 artwork, no document overflow,
working previous/next and native keyboard scrolling, and a reachable final card.
Fictional metadata failure/retry and actual Home remove/refill were exercised.
No missing fixture methods or JavaScript exceptions. The required design scan
returned zero findings. No real account data was modified.

Run `npm run build`, then `node scripts/preview-responsive-fixture.mjs` from
`flixie/`, using the pinned Node 24.24 runtime. Open `/app?priority` for a fictional
library whose basic response lacks dates, with Watch soon titles deliberately
later in library order and three invented upcoming dates. `/app?priority&dateError`
fails its first detail read for retry testing. This explicit fixture scenario
substitutes dates; screenshots are not assertions about real film releases.
Save/remove changes stay in local memory. Stop the localhost preview with Ctrl-C.

Output remains within Azure Free limits: 248 prerendered pages, 241 sitemap URLs,
17,815 routing bytes, 353 files and approximately 19.08 MB. Existing design-context
schema/sidecar drift and build chunk/saved-TV advisories were not changed by this
feature. Optional `init`/`document` own design-record refresh; no redesign or
design-document migration was required.
