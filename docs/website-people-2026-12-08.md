# Website people and layout changes — 8 December 2026

User-requested scope: person favourites; actor/filmmaker search; wider biographies;
store badges beside download copy; a persistent desktop sidebar with lower links
at its bottom and footer after the content on the right. Source is isolated on
`codex/website-people-favourites-20261208`. The user subsequently requested
production deployment in the same chat on 8 December 2026; release verification
is pending through the existing Azure workflow.

Existing public `/search` accepts `all`, `movie`, `tv` and `person`; person results
preserve catalogue IDs, validated portraits, departments and known-for names.
Search filters and pagination are independent of title-only search consumers.
Existing person routes/metadata and noindex app search remain. No backend change.

Favourite state is private `/profiles/me` data verified against the opening owner.
POST/DELETE `/people/:id/favorite/:userId` uses the native account-owned endpoint,
validates its owner/person receipt and rereads membership before success. Duplicate
clicks are locked. Failed saves offer reload, guests sign in, and unmounted/changed
accounts ignore late completions. You profiles refresh through the existing shared
revision. No person count/ranking limit is invented and no database migration or
production fixture is needed.

Local preview: after `npm ci` and `npm run build`, run
`node scripts/preview-people-fixture.mjs` and open
`http://127.0.0.1:4201/people/204` or `/app/search?q=all`.
The real ConnectedApp, person/search/profile components and FlixieApi are used;
account reads/writes are fictional in-memory transport. Global service fetch is
disabled. Public TMDB metadata/artwork and existing catalogue titles are used;
example credits are explicitly fictional. No real account credentials or writes.
The preview exposes `window.peopleFixture` for deterministic delayed/failing saves.

Verification: focused people/search/favourites/profile/loading/navigation tests,
TypeScript and production build/hosting budgets. Browser checks and final counts
are recorded after verification. Official store artwork provenance lives beside
the assets. Native Flutter changes, Patrol, deployment and production data changes
are outside this task.


Final verification: 68 unique focused regression cases passed across runs,
including search-to-person-to-favourite, add/remove, duplicate clicks, failures,
account changes, route navigation and footer availability. TypeScript is clean.
Production build, SEO and HTTP/association/deep-link/download checks passed:
235 rendered pages, 228 sitemap URLs, 17,377 routing bytes, 338 files and 18.62 MB
within the existing Azure Free limits. The existing large-chunk build advisory
remains; no hosting change or deployment was performed.

Actual browser checks used the real shell and API client with fictional account
I/O. Add/remove and People filtering worked; both official badges loaded beside
copy at 1,600px. At the page bottom, sidebar top and header bottom were both77px,
with the note bottom978px in a1,000px viewport and the footer in the right column.
Final1,600/820/390/320px layouts had matching document/viewport widths;320px with
32px root text uses one hero column and keeps the favourite control within the
viewport. The earlier matrix also covered1,100px, phone landscape and short
laptops. Layouts were visually reviewed in dark mode and initial desktop light.
A local preview-server rebuild issue was corrected by copying its base styles
and reading files before sending headers; missing assets now return404 without
terminating the server. No production runtime issue was involved.

Evidence: `flixie/.impeccable/review/people-search-favourites/evidence/` contains
screenshots, focused logs, build output and `checks.json`. The fixed-viewport
browser is closed and a regular Chrome preview tab replaces it for user resizing.


## Deployment authorised — 8 December 2026

The user explicitly requested “deploy it please” after reviewing the local result.
Publish this complete patch through the existing repository workflow, preserve
release notifications disabled, and verify the exact production revision and
public controls. This extends the earlier local-only authorisation. No backend
or native release, production account mutation or migration is required.
