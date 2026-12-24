# Person-page presentation — 13 December 2026

The user approved the Christopher Nolan desktop/mobile concepts and requested
implementation. The person page now uses the approved portrait-and-biography
composition in the existing React website.

The implementation keeps the real catalogue/API content and original actions:
favourite membership with receipt/readback and account isolation, facts/IMDb,
complete biography access, merged credit roles, combined filters/sort,
24-credit pagination, photo disclosure and the keyboard-accessible centred
lightbox, store links, attribution and the existing website footer/navigation.
No generated mockup artwork or hard-coded screenshot counts are shipped.

Desktop uses a bounded portrait beside the name, facts and biography; phones
place facts/biography below the portrait/name row. A complete-sentence compact
preview replaces visual line clipping on narrow containers, and Read full
biography shows the exact original copy in the same paragraph. Additional
preview text is a separate non-duplicated span hidden on narrow containers. The
remaining biography is retained once in the same paragraph, hidden until the
reader expands it, preserving the existing complete-markup regression guarantee.
Meaningful role/title text remains visible and wraps on phones.

Known for shows three portrait posters at normal phone widths, and reflows to
two at narrow/enlarged sizes. Credits use six columns at the captured desktop,
three at tablet and two on phones. Poster image boxes retain strict 2:3 proportions
with contain fitting. Photos remain full portrait thumbnails. Filmography and
Photos are real section anchors with an active destination marker.

Existing Manrope, semantic light/dark colours, responsive reading sizes, official
brand assets, personal avatar borders, member sidebar/bottom navigation, public
header and download component are reused. No global design token is changed.
The larger person heading is scoped to this surface: a fluid 1.75–2.75rem size
implements the approved composition. The design detector recorded that one
intentional advisory against the older documented type ramp; no hard finding.
The incumbent DESIGN.md and its token sidecar remain unchanged.

## Local verification

- TypeScript passes.
- 26 focused person-page/search/favourite regression checks pass, none skipped.
  The new presentation checks are registered in the existing check:web command.
- Production browser and SSR builds pass; 239 prerendered pages, 232 sitemap URLs.
- SEO/HTTP, feature/download/deep-link and analytics checks pass.
- Azure Free guards pass: 17,377 routing bytes, 342 files, 18.76 MB.
- Chromium layout measurements: 1440×1000, 820×1180, 430×932, 390×844,
  320×700, 900×450, 320×700 at a 32px root, and 1100×750 at a 32px root.
  No horizontal overflow, overflowing controls or incorrect poster ratios.
  Current person content continues to use the existing responsive reading sizes.
- Light appearance, guest, sparse metadata and a long fictional display name
  were also inspected without horizontal overflow or page alerts.
- Browser favourite remove/re-add succeeds with exactly two fictional writes.
  Biography and photo keyboard interaction results are recorded locally.
- Final screenshots and measured results are in
  .impeccable/review/person-presentation/. Full-page phone captures include the
  existing fixed bottom navigation at the first viewport boundary; separate
  viewport screenshots show its actual placement.

The existing weekly-TV preparation endpoint returned 404 during build and kept
its saved selection dated 11 December 2026. No public catalogue file changed.
Vite's existing large-chunk warning remains. Physical Safari/iOS/Android and
screen-reader output were not tested; layout checks are desktop Chromium with
representative dimensions and root text enlargement.

## Review locally

Worktree: /Users/lauradouglas/.codex/worktrees/website-person-page-20261213/flixie-corp
Branch: codex/website-person-page-20261213

Run `node scripts/preview-person-page-fixture.mjs` from `flixie/`. The fixture
compiles the current styles directly. Open http://127.0.0.1:4275/people/525.
Add `?guest=1`, `?sparse=1`, `?long=1` or `?noHighlights=1` for
variants. It uses saved public person metadata and a fictional local account;
all API/authentication I/O is local memory. No real user record is mutated.

Status: implemented locally for review. No production publication, backend or
native app change is part of this work.

## Responsive layout for guests and members — 24 December 2026

The public snapshot, guest page and member page now show Known for before
Filmography. Guests can follow the same title links. Watchlist buttons remain
specific to members. People without highlights get the entire profile row.

At 68rem of content width and above, three posters sit beside the biography.
Between 54rem and 68rem the page pairs each small poster with its title and
roles in a right-hand column. On smaller screens the highlights follow the
profile. Narrow phones also use compact rows to leave room for longer titles.
Text enlargement can trigger the same reflow without changing the viewport.

With the fixture open in Playwright, run
`playwright-cli run-code --filename=scripts/check-person-layout.js` to check
the layouts for both audiences, biography controls, section links and empty
state. The focused person presentation tests also check public HTML before
the connected page loads.
