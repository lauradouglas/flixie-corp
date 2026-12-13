# Cinematic movie and show pages — 13 December 2026

## Scope and finished presentation

The user selected movie option 03, Cinematic split, followed by the matching show desktop concept, and requested all existing content on mobile with practical watched controls. This is an extension of Flixie’s existing Manrope, navy, purple and lilac browser design. It changes no native Flutter UI, backend contract or production release.

The desktop hero puts the title, metadata, actions, synopsis, people links and community rating beside genuine landscape catalogue artwork and a separate complete 2:3 poster. The landscape fades into the existing page ground; missing or failed landscape art leaves that ground visible. It never enlarges a portrait poster into a backdrop. The lower desktop layout uses a broad content column beside viewing services and community content. Movie friends remain in the main column; show friends sit with reviews. Section links are honest in-page anchors.

The same content reflows through tablet, phone, short landscape and enlarged text. The poster/title share the normal phone heading, the primary action has its own row, and secondary controls wrap. Narrower text-relative widths stack further. Episode descriptions and watched controls gain their own rows when the working column is narrow. Cast, artwork, friends, public reviews, provider information, related titles, official download artwork and footer remain available. Horizontal content rails stay scrollable without widening the document.

The source lives in `src/web/cinematic-title.css`, `pages.tsx` (`TitlePage`), `PublicTitleShell.tsx`, `TitlePresentation.tsx`, `TitleSections.tsx` and `ShowEpisodesSection.tsx`. Public first HTML and the hydrated guest view share the title presentation.

## Episode and artwork behaviour

- Each selected season starts with two complete episode rows. **View all** expands the complete season; the same control can restore the two-row preview.
- Saving watched or unwatched progress retains the expanded season, its selected season, usable rows and focus. Selecting a different season resets the preview to two rows.
- Saves remain reversible and account/show scoped, lock duplicate submissions, respect unaired episodes and details-only specials, reconcile uncertain results, retain useful rows after failure, and expose retry/status feedback. Guest tracking opens sign-in.
- Viewer-specific spoiler choices remain independent of progress. Episode details are visible by default, as in the existing page. Turning off **Show unwatched episode details** hides unwatched names/images/descriptions behind the existing explicit disclosure while watched details remain visible.
- Gallery images no longer reset their loaded state on mount after a cached image’s load event. Existing per-photo keys, loading feedback, unavailable-artwork treatment and image-viewer controls remain.

Private friend context stays private, public reviews retain spoiler disclosure, and each member’s actual badge border is retained. Existing rating, watchlist, favourite, share, account and provider behaviour remains in its existing owner.

## Design-system reconciliation

Compared the finished CSS/components with `src/theme.css`, `DESIGN.md` and `.impeccable/design.json`. The implementation reuses `--fx-bg`, `--fx-surface`, `--fx-line`, `--fx-muted`, `--fx-brand`, `--fx-purple`, `--fx-gold` and `--fx-danger`; the inherited Share role remains semantic blue. The bundled Flixie Manrope, official branding, complete portrait posters and individual avatar borders remain authoritative.

These are intentional title-page roles, not new global tokens:

| Scoped role | Implemented treatment |
| --- | --- |
| Hero title | Fluid `clamp(2rem, 3.2vw, 3.25rem)`, 1.1 line height; compact layout uses `clamp(1.5rem, 4.6vw, 2.5rem)`, 1.15 line height. The inherited Manrope family and strong weight remain. |
| Reading and compact copy | Synopsis is 1rem/1.65 on wider layouts and .875rem on compact layouts; metadata, action labels and episode summaries use .875rem roles. These local roles do not replace the existing site body ramp. |
| Hero poster and controls | Complete contain-fit poster; .625rem corners and a `0 .75rem 2rem #0006` poster shadow support the photographic composition. Controls retain at least 2.75rem targets, increasing to 3rem in the compact action grid. |
| Layout and motion | Local 70rem/62rem container transitions, narrower 22rem/18rem action/hero reflow and 34rem/15rem episode reflow. One .65s artwork-brightness arrival runs only when reduced motion is not requested. |

`DESIGN.md` and `.impeccable/design.json` are preserved. Existing Impeccable context reports legacy `PRODUCT.md` schema, a sidecar older than `DESIGN.md`, and an unset config `buildPath`. Those records predate this composition and were not repaired. A separately requested `init` owns the product-schema refresh; `document` owns a sidecar refresh; a future explicit build-path choice owns that config change.

## Local fictional preview

From this website worktree, use the existing installed dependencies (`npm ci` if needed). Keep the current client and SSR build available. The fixture directly imports `.generated/published-picks.json` and copies `dist/assets/index-*.css`; it cannot start from source alone when these generated files are absent. The normal build creates the published-picks cache; the existing narrow preparation command is `node scripts/sync-picks.mjs` if that cache is missing. That command reads public editorial data and uses the retained local snapshot fallback outside CI.

To rebuild the checked-in catalogue without running a catalogue/discovery sync:

```sh
npm exec vite -- build
npm exec vite -- build --ssr src/entry-server.tsx --outDir .ssr
node scripts/prerender.mjs
node scripts/check-hosting-budget.mjs
```

Start the dedicated fixture:

```sh
node --import tsx scripts/preview-cinematic-title-fixture.mjs
```

It listens only on `127.0.0.1:4207`. Use:

- [Show, fictional member with rating and populated social content](http://127.0.0.1:4207/shows/76331?member&rated&populated)
- [Movie, fictional member](http://127.0.0.1:4207/movies/1003596?member)
- [Show, guest](http://127.0.0.1:4207/shows/76331?guest&populated)
- [Show, long content and doubled root text](http://127.0.0.1:4207/shows/76331?member&large&long)
- [Show, missing backdrop](http://127.0.0.1:4207/shows/76331?member&noart)
- [Show, first progress save fails for retry testing](http://127.0.0.1:4207/shows/76331?member&saveError)
- [Show, complete watched progress](http://127.0.0.1:4207/shows/76331?member&complete)

Options can be combined. `rated` supplies a personal rating, `populated` supplies fictional friends/reviews, and `light` selects the existing light theme. These are deterministic UI fixtures, not account credentials.

The fixture caches public title/credits/images/seasons/offers in `.impeccable/review/cinematic-movie/public-titles.json`; a first or incomplete cache may require public catalogue reads. Accounts, relationships, reviews and mutations are fictional and kept in memory. Mutations require the exact fictional owner; rendered live fetches and non-read network methods are blocked, and authentication/analytics are replaced. Reloading resets fictional edits. No production account data is written.

After source changes, rebuild the fixture with `--build-only`, then reload the page. The existing loopback server serves the rebuilt temporary files:

```sh
node --import tsx scripts/preview-cinematic-title-fixture.mjs --build-only
```

Rebuild the client/SSR first when the shared compiled base styles change. The fixture is review tooling and is not included in the published site.

## Focused validation and evidence

The implementation handoff records **68 focused tests passing**, TypeScript passing, the production Vite client and SSR builds passing, **239 prerendered pages / 232 sitemap URLs**, and passing hosting-budget, SEO and local HTTP checks. Hosting output was 342 files / 18.79 MB / 17,377 routing bytes. Vite retains its existing advisory for a chunk above 500 kB. Documentation work did not rerun these checks or broaden them to the full regression suite.

Focused test command:

```sh
node --import tsx --test scripts/check-mobile-title.test.tsx scripts/check-show-episodes.test.tsx scripts/check-loading-states.test.tsx scripts/check-provider-overview.test.ts scripts/check-community-rating.test.tsx scripts/check-signup-journey.test.tsx scripts/check-web-app.test.ts
npm run lint
```

The recorded build sequence above deliberately bypassed catalogue/discovery synchronisation; `node scripts/check-seo.mjs` and `node scripts/check-http.mjs` supplied the SEO/HTTP checks.

Evidence checked for this documentation:

- `.impeccable/cinematic-title-brief.md`: user selection, direction contract, content and behaviour promises.
- `.impeccable/review/cinematic-movie/finish-review.md`: independent manual source/capture review and exact remaining finding.
- `.impeccable/review/cinematic-movie/final-titles/metrics.json`: all 15 cases start at document top, report no horizontal page overflow, contain-fit posters, one provider section and a loaded first gallery image.
- `.impeccable/review/cinematic-movie/final-titles/episode-interactions.json`: expansion survives progress saving, new seasons reset to two rows, failed-save retry recovers, and guest tracking opens sign-in.
- `.impeccable/review/cinematic-movie/final-titles/`: 15 full-page movie/show captures covering 1440px desktop, the supplied 1280px show width, 768px tablet, 390px phone, 320px phone, 844px landscape, doubled text, guest and missing-backdrop states. The finish reviewer opened and validated all 15; this documentation pass relies on that reviewed set and the metrics rather than recapturing.
- `.impeccable/review/cinematic-movie/detector.json` and `.impeccable/build/state.json`: retained detector advisories and unresolved automated workflow state.

The documentation comparison also checked the actual source files, theme and incumbent design records listed above, plus `scripts/preview-cinematic-title-fixture.mjs`, `scripts/sync-picks.mjs` and the package build scripts. This evidence does not independently establish production API/authentication, physical-device behaviour or live motion performance.

## Review limitation retained

The finish review’s exact disposition is **fix**, solely for missing automated workflow proof. Within the supplied source and valid 15-capture set, its manual comparison found no material missing or contradicted UI element and prescribed no UI change, rebuild or skill-tool investigation.

The separate QUALITY BAR card is absent. `.impeccable/build/state.json` remains at open SPEC: the helper measured the movie headline as small body text and never completed the font-ranking gate. Plates/hero remain pending, and hero reproduction plus hero/final comp-diff artifacts are absent. No gate was forced. The automated comp-led workflow is incomplete; the manual review is not an automated fidelity pass, and this documentation does not close that gap or authorise deployment.
