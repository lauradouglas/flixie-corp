# Flixie Picks

Public routes are `/picks` and `/picks/:slug`, available without signing in.
FlixieBE PostgreSQL EditorialPost is the authority. Staff write and save private
drafts in Admin → Flixie Picks, then explicitly publish a server-resolved snapshot.
Saving a draft preserves the live version; archive withdraws it from the public
API without deleting the writing. The approved rewatch post is the first entry.

## Live content and static SEO

`src/editorial/publishedPicks.ts` reads anonymous `/picks?page=1` summaries and
`/picks/:slug` details. Browser refreshes bypass stale browser response caches;
an authoritative 404 removes an old article instead of reviving bundled content.
Readers support new slugs immediately through the shared noindex reader; no
website rebuild or app-source change is needed for public API availability.

`scripts/sync-picks.mjs` runs before builds and refreshes the checked-in published
snapshot from the public API. Set FLIXIE_PICKS_API_URL=http://127.0.0.1:3000 for
local builds. API failure preserves the prior snapshot and prints a warning;
authoritative empty results remove old entries. Four recent posts receive full
prerendered BlogPosting pages and actual publication dates within Azure Free's
routing budget. Other post slugs use the live reader. Full static content and
search metadata reflect the last website build, including after edits/archive;
automatic rebuild-on-publish is not configured. Plan a normal website build when
updating crawler-visible content. Generic unknown/new paths return a200/noindex
shell, while the public API returns genuine404 for unpublished/archived slugs.

The app's old JSON is a provenance/test fixture, not the content authority. The
eight approved full posters remain under public/picks/posters; existing post
artwork is retained when writing is republished. Movie and show references have
explicit media kinds and real detail paths. Missing artwork uses the incumbent
poster fallback. Site-owned artwork becomes an absolute URL inside shared account
editors so it is not accidentally interpreted as a TMDB path.

## Actions and boundaries

Watchlist uses the existing authenticated API/library and prevents duplicate
writes. Movie Rate & review reuses WatchLog; TV uses the existing overall rating
form with optional review. Private notes, recommendations, spoiler handling and
watch identity remain with their existing owners. Guest sign-in resumes only the
chosen action and preserves the article; account changes discard private editors
and old results. Public reading remains independent of sign-in.

Safe auth continuation permits validated Picks slugs and section fragments,
rejecting external/traversal destinations. Branding, Manrope, header/footer,
consent and centred website rating/review dialogs stay with the incumbent site.
The app-association file is unchanged until a distributed native version supports
the routes. Hosting remains the existing Azure Static Web Apps deployment.

## Checks and local preview

Run npm run lint, focused check-flixie-picks / check-picks-actions /
check-published-picks / check-watch-log tests, npm run build and npm run check:seo.
Existing Azure file/storage/routing guards remain in force. Fixtures are fictional;
local browser checks create/save/publish/archive a named local post, leaving it
archived. Admin and native share the same local API/database. No production
migration, deployment or native store release occurs during these checks.
