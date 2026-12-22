# Flixie mobile web performance, 22 December 2026

The largest gain was on Grey’s Anatomy. With the new website and the compact credits response, episodes appeared **1.46 seconds earlier** and the initial load used **48% fewer bytes**. The benefits on Home and Interstellar were smaller and consistent across the five runs. First contentful paint was 24–28 ms later on all three pages.

## What appeared on screen

Each cell shows the median of five fresh guest visits in Chrome under simulated mobile conditions. Times are milliseconds from navigation until the indicated content appeared in the DOM. [All individual runs](./mobile-web-performance-2026-12-22.csv) include the website-only comparison.

| Page and milestone | Before | After | Time saved |
| --- | ---: | ---: | ---: |
| Home, first interactive save button | 3,453 | 3,133 | 320 |
| Home, cinema listings | 3,929 | 3,664 | 265 |
| Interstellar, watchlist button | 3,109 | 2,790 | 319 |
| Interstellar, viewing options ready | 3,607 | 3,296 | 311 |
| Grey’s Anatomy, watchlist button | 3,235 | 3,027 | 208 |
| Grey’s Anatomy, viewing options ready | 3,652 | 3,436 | 216 |
| Grey’s Anatomy, first episode | 4,784 | 3,329 | 1,455 |
| Grey’s Anatomy, first cast link | 5,778 | 3,027 | 2,751 |

First contentful paint moved from 1,096 to 1,124 ms on Home, 952 to 980 ms on Interstellar and 892 to 916 ms on Grey’s Anatomy. Those small differences are worth checking on real phones. The measurements do not establish a change in production Core Web Vitals.

## Cold load

Response bodies are measured in decimal kB with gzip for HTML, JavaScript, styles and JSON. Counts cover API calls received by the replay server through initial network idle. Totals include local static resources. Remote artwork and third-party requests were blocked for repeatability.

| Page | API calls | API kB | JavaScript kB | Total kB | Reduction |
| --- | ---: | ---: | ---: | ---: | ---: |
| Home | 6 → 5 | 10.7 → 9.4 | 310.7 → 242.4 | 547.4 → 477.9 | 12.7% |
| Interstellar | 7 → 5 | 30.5 → 16.2 | 311.0 → 253.0 | 573.0 → 500.9 | 12.6% |
| Grey’s Anatomy | 7 → 5 | 410.1 → 12.2 | 311.0 → 253.0 | 950.0 → 494.1 | 48.0% |

## What changed

- [#35](https://github.com/lauradouglas/flixie-corp/issues/35) moved the full film and person catalogues out of the shared browser bundle. The entry script went from 794,027 to 581,442 bytes before compression and from 233,761 to 164,108 bytes with gzip. A person page carries one person’s snapshot. On Anne Hathaway’s page, the HTML and shared entry together went from 242,056 to 182,359 compressed bytes. Prerendering still generates 242 pages. The 215 individual fallback files bring the static build from 18.83 to 19.41 MB.
- [#30](https://github.com/lauradouglas/flixie-corp/issues/30) shares concurrent public catalogue requests and retains up to 32 fresh results for at most 30 seconds, subject to the response cache policy. Country and query parameters remain part of the key. Account reads, writes, country detection, reviews and searches stay outside that cache. Home refreshes Picks once and uses the weekly TV route. The previous TV route returned HTTP 404, so the baseline displayed saved titles.
- [#32](https://github.com/lauradouglas/flixie-corp/issues/32) replaced two show metadata reads with one season index plus a request for the selected season. The recorded series had 23 seasons and 467 episodes. The initial credits response contains ten of 3,280 cast members. Photos and reviews wait until their sections approach the screen or a visitor follows a jump link. Signed-in progress is merged from the current account’s private index.

## Follow-up actions

Opening **All options** on Interstellar went from two extra API calls to zero. Visiting Anne Hathaway and returning with Back went from six calls to one. The remaining call fetched photos for the first time as the browser returned to the cast section. Across the whole film journey, API calls fell from 17 to eight. Viewing options on Back returned in 111 ms, down from 331 ms, including the automated browser’s waiting time.

On Grey’s Anatomy the visit through season two, photos and reviews went from seven to eight requests and from 952.2 to 514.7 kB. The extra request loads season two separately. Selecting **Show more cast** then requested the full credits and brought the new total to 829.1 kB. The preview reduces the initial transfer. The backend still obtains full credits upstream.

## Release dependency

Release the compatible backend change first to obtain the full reduction. The new site can read the existing full credits response if the backend ignores the preview flag. The backend retains the full default for older clients and identifies missing catalogue shows for the existing verified member import.

| Grey’s Anatomy | Original | Website only | Website and backend |
| --- | ---: | ---: | ---: |
| Initial body bytes | 950,017 | 807,748 | 494,078 |
| API body bytes | 410,144 | 325,856 | 12,186 |
| First episode, ms | 4,784 | 3,438 | 3,329 |
| First cast link, ms | 5,778 | 5,102 | 3,027 |
| Viewing options, ms | 3,652 | 3,524 | 3,436 |

## How to interpret and repeat the comparison

1. Build the website at `4711275` and on `codex/mobile-web-performance` with the same catalogue and published Picks inputs. Run the Vite client build, SSR build, prerenderer and hosting budget check for each. The local build used Node 24.8.0, below the package’s declared minimum of 24.12.0.
2. Serve the built files locally with the generated routing rules. Replay the same recorded public Flixie responses, with GB as the guest country, empty reviews and analytics declined. Return the recorded 404 for the original TV trend URL. Use the full credits for the original and website-only variants. For the combined version, project the same full response through `showCreditsPreview` from backend commit `aefe30b` on `codex/web-season-preview`.
3. Use Playwright with headless Chrome 159.0.8154.113, a 393 × 852 touch viewport, device pixel ratio 3 and Android user agent. Apply 4× CPU throttling, 150 ms latency, 1.6 Mbit/s download and 750 kbit/s upload through Chrome DevTools Protocol. Start with a clean browser context per visit. Retain the same context for interactions within that journey.
4. Repeat each journey five times per variant, with five additional show visits for the website-only case. On `/`, wait for the interactive save buttons and cinema cards. On `/movies/157336`, wait for availability, open All options, dismiss it, visit `/people/1813` and navigate back. On `/shows/1416`, wait for the first episode and availability, select season two, then follow the photos and reviews links. Capture the full journey before expanding cast, then verify at least 30 cast links appear.
5. Record first contentful paint from the browser and the other initial milestones with a DOM mutation observer. Count served body bytes excluding headers and transport overhead. The CSV leaves unmeasured or inapplicable events blank.

This is a controlled signed-out browser comparison. Live API processing time, CDN behavior, external artwork, signed-in performance and physical phone behavior can differ. Account transitions and episode progress were covered by focused automated tests. A separate browser check covered ten routes at 320, 844 and 768 CSS pixels wide, including sign-in, catalogue, detail and static pages.

## Verification

The benchmark used fixed editorial content with 242 pages and 235 sitemap URLs. During the subsequent PR checks, two fixes preserved a guest title during sign-in and cancelled abandoned searches before a replacement request started. The full website suite passed all 338 tests, and the [backend change](https://github.com/lauradouglas/FlixieBE/pull/197) passed all 1,194 backend tests. The timed runs above predate those fixes.

Type checking, the production build, the hosting budget, SEO and HTTP routing checks, and analytics checks passed. Refreshing published articles and TV data in the standard build produced 248 pages, 241 sitemap URLs and a 612,259-byte entry script. Vite still warns above 500 kB before compression. The website check now fails if that script grows beyond 625 kB.
