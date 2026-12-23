# Shared-title Advanced Search

The user requested the native Advanced Search on the website on 19 December
2026. The feature extends Search at `/app/search?advanced=1`. It is available
without signing in. This implementation does not publish the website.

Choose two distinct actors, directors or other filmmakers, then **Find shared
titles**. The person picker searches the existing public catalogue, supports
paging, retries, submission and debounced typing, excludes the other selected
person, and preserves the pair on cancellation. Its native HTML dialog traps
focus, focuses the input and restores focus on close. Desktop/tablet use the
existing centred dialog presentation.

Results compare both people's complete cast and crew lists from the public
`/people/:id/credits` endpoint. Matching uses media type plus ID, because film
and show IDs can overlap. The existing parser deduplicates repeated jobs and
now retains available duplicate metadata and maximum popularity. Cast and crew
roles are displayed for both people. All supplied credit types count, including
self, archive and thanks; narrower role filters remain a future choice. The
known-for selection is never used to establish a match.

**All / Films / Shows** filters run locally. A filtered empty result can return
to all matches; a pair with no matches can change people. Failed reads have an
explicit retry and never become a successful empty result. Changing a person
after searching refreshes the pair. Request cancellation and generation-owned
`useLoad` state prevent obsolete results from appearing. Title links use the
existing film/show detail pages. Per-history-entry state restores the selected
people, media filter and scroll position after Back; the credit lists refresh.

**Try this pair** uses the TMDB IDs for Robert Pattinson (11288) and Christopher
Nolan (525) to request both credit lists directly. The catalogue credits
determine the result count and titles. Choosing someone else still uses the
public person search.

## Local checks and preview

Use Node >=24.12.0, as required by this website. Run:

```sh
npm ci
npm run lint
npm run check:advanced-search
```

The new tests are also included in `npm run check:web`. Focused regression
coverage executes the real React components and API parsers against fictional
HTTP responses: movie/show identity collisions, cast/crew deduplication,
metadata fallback, known-for exclusion, incomplete pairs, selection/cancellation,
paging, retries, stale responses, filter recovery, Back restoration and focus.
Existing search, person favourites, person pages, public header, loading and
routing checks are included in the scoped verification.

For a safe interactive preview, build the website and run:

```sh
npm run build
npm run preview:advanced-search
```

Open `http://127.0.0.1:4206/app/search`. The loopback-only fixture uses the real
website views and API transport/parser with simulated credits, existing
public film artwork and **Fictional Shared Series** for a positive TV match.
It disables live API fallback and rejects writes; it needs no database seed,
real account or credentials. `?advanced=1&fixture=films-only`, `fixture=empty`
and `fixture=error` exercise recovery. A bounded `/__device?width=390&height=844`
preview supplies genuine iframe layout dimensions; `light=1` and `large=1`
exercise light colour scheme and doubled root text size. These are browser
fixtures, not physical-device or live-catalogue acceptance.

The local production client/SSR build and prerender were checked against the
existing checked-in discovery/editorial snapshots, without refreshing those
unrelated feeds. The normal build command still performs its established
public refresh. Final focused counts, visual review and limitations are
recorded in `.impeccable/advanced-search-brief.md` and the task review evidence.
