# Flixie Picks

Public routes are `/picks` and `/picks/:slug`, available without signing in.
FlixieBE PostgreSQL EditorialPost is the authority. Staff write and save private
drafts in Admin → Flixie Picks, then explicitly publish a server-resolved snapshot.
Saving a draft preserves the live version; archive withdraws it from the public
API without deleting the writing. The approved rewatch post is the first entry.

## Picks on movie and TV pages

On phones, tablets and desktop, matching articles appear below **Where to
watch**. The featured card opens the leading guide. Other matching articles
stay available as links below it. If nothing matches, the section disappears.

Every title selected in a published post qualifies, including titles beyond
the four cover posters. In Admin, **Set as subject** can also link a movie
or series without recommending it. On each title page, guides about that
specific title come first, then other mentions. Both groups use newest
publication first.

The initial HTML includes crawlable links from the published snapshot.
Visible pages refresh anonymously from `/picks/links/shows` or
`/picks/links/movies` on arrival and when returning to the tab. The two
ID lists are independent. An empty response clears withdrawn links, while
a failed request leaves the last working links available.

## Live content and static SEO

`src/editorial/publishedPicks.ts` reads anonymous `/picks?page=1` summaries and
`/picks/:slug` details. Browser refreshes bypass stale browser response caches;
an authoritative 404 removes an old article instead of reviving bundled content.
Readers open newly published posts through the live API. Every published article
also gets a static HTML document at its canonical URL on the next website build.
Azure serves `picks/<slug>/index.html` directly. The initial HTML includes the
article, film links, publication dates, canonical URL and BlogPosting metadata.
The hub links to the articles, and the sitemap records the last publication edit.

Each article supplies its own browser data in the HTML. The hub supplies cover
summaries and Home shows up to five. Publishing more articles leaves the shared
browser entry independent of the archive. The SEO check compares the sitemap
directly with every slug and modification date in the build's published feed.
It also checks the full article data, canonical markup and links from the hub.

The production workflow checks the public feed against the deployed sitemap
hourly. It rebuilds for additions, publication changes and withdrawals. A failed
API read stops a production build before deployment. Development builds can
reuse the last local snapshot or the checked-in fixture. Generated data lives
under `.generated/` so publishing an article does not modify a tracked file
during the weekly movie catalogue refresh.

Between publication and the static update, an unbuilt URL can return the custom
404 document. The browser still opens the live article through the public reader.
After the website refresh, archived and unknown slugs return 404 and are absent
from the sitemap. Google determines when to crawl and index a published URL.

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

**Choose titles from this post** saves up to three titles at a time. If a
request fails, the website waits for the other requests in that batch to
finish before offering a retry. The retry skips confirmed titles and reuses
each outstanding watch's draft ID and rating. Changing account stops later
batches and discards the old account's selections.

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
