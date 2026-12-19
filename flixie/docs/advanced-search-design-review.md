# Advanced Search design review

Scoped outcome: **ship**, following the independent finish review's resolution
of its sole material responsive finding. The initial review accepted the rest
of the incumbent composition; the follow-up scores that single fix. This is an
ordinary, code-led extension of the existing Search surface under the
[approved brief](../.impeccable/advanced-search-brief.md).
It creates no replacement visual world or design tokens. `DESIGN.md` and
`.impeccable/design.json` remain unchanged.

The finished `SearchPage.tsx`, `AdvancedSearchPage.tsx`, `sharedTitles.ts` and
`advanced-search.css` retain bundled Manrope, the existing theme roles, controls,
focus treatment and official Flixie branding. Two editable people lead to full
film/TV cast-and-crew credit intersections; results show each person's roles,
media/year and complete, contain-fitted 2:3 posters. All/Films/Shows filters stay
local. The example resolves the catalogue's actual person IDs by name; title
links and Back use the existing routes and history restoration. Empty, filtered
empty and failed reads have separate recovery actions. Behaviour and fixture
details are in [advanced-search.md](advanced-search.md).

New paragraph copy and role descriptions use `.875rem` with 1.5 line height:
14px at the default root and 28px with doubled root text. Headings and controls
retain their semantic incumbent roles. The canonical design record still lists
a `1.125rem` body role; that pre-existing record difference is reported here,
without changing it or overriding the user's explicit 14px requirement for this
surface.

The picker reuses `Sheet`'s centered native HTML dialog, protected modal focus,
Escape/close handling, scroll lock and focus restoration. Its body scrolls within
a viewport-bounded frame. The initial finish review requested a fix for the
320px/200% heading's within-word wrapping. The final CSS explicitly overrides
the user-agent dialog maximum width; through 420px it places branding and Close
on the first row and gives the heading/description the full second row. The
reviewer accepted all ten recaptures, scored that finding resolved and returned
**ship**; see the [finish-review receipt](../.impeccable/review/advanced-search/finish-review.md).
This does not widen the review to unrelated surfaces.

This documentation pass inspected source and all ten supplied captures in
[the review folder](../.impeccable/review/advanced-search/):

- `desktop-entry.jpg`, `desktop-results.jpg`, `desktop-picker.jpg` — 1440px desktop.
- `mobile-form.jpg`, `mobile-results.jpg`, `mobile-picker.jpg` — 390px phone layout.
- `tablet-large-dark.jpg`, `tablet-large-light.jpg` — 768px with doubled root text.
- `small-large-picker.jpg` — 320px with doubled root text; corrected heading reflow.
- `landscape-picker.jpg` — 844px landscape; centered dialog and reachable controls.

Supplied Node 24.24.0 validation records 71 focused checks passing, none failed
or skipped, plus TypeScript. Client/SSR builds, 242 prerendered pages and the
18.80MB Azure Free hosting budget pass against existing local snapshots. The
normal build's public-feed refresh was not performed. The scoped detector ran
once before the mechanical responsive fix and returned `[]`; it was not rerun.
This documenter read the supplied logs and evidence without rerunning checks,
browser journeys, captures or the detector.

The browser evidence uses the real `ConnectedApp` and `FlixieApi` transport/parser
with fictional HTTP public-data responses, fake people IDs and an explicitly
named **Fictional Shared Series** positive TV match. Bounded same-origin frames
provided the recorded layout dimensions when viewport override was unreliable.
These checks establish fixture behaviour, not live-catalogue completeness,
physical-device acceptance, real mobile keyboards, hardware screen-reader use
or actual OS text enlargement. No real-account writes or new shipping raster
assets were introduced. Implementation remains local on
`codex/website-advanced-search`; deployment is not authorised by this review.

Canonical SHA-256 values match before and after this documentation pass:

- `DESIGN.md`: `ebf8296a9614a94ef55cd49a66d2de6943cff2554d748b15982bb8124174fd94`
- `.impeccable/design.json`: `c11110e26fe05a9f92de005c58227a06bd07afee8bfecf7d54c2b88f5df744d6`
