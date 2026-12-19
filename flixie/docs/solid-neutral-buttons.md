# Solid neutral secondary buttons

The user selected **Solid neutral** on 19 December 2026 after reviewing three
working secondary-button variations and rejecting the purple outlined option.
This approved choice updates the shared connected-website button system within
the existing Flixie identity. The source diff in `src/theme.css` and
`src/web/web.css` is authoritative; [DESIGN.md](../DESIGN.md) holds the canonical
tokens and `.impeccable/design.json` holds the corresponding state specimens and
minimum sizing.

Generic `.fx-button` secondary actions use the following rules. Pixel type sizes
describe the default 16px browser root; the rem labels still enlarge with text.

| Property | Approved shared secondary rule |
|---|---|
| Resting surface / ink | `fx-lift` / `fx-ink` |
| Border / corners | 1px transparent border / 10px corners |
| Label | `.875rem` (14px), weight 600, line height 1.4 |
| Padding / minimum height | 11px 16px / 44px; wrap and grow as needed |
| Enabled hover | `fx-secondary-hover`, with `filter: none` |
| Hover token branches | Light `#e2d9eb`; dark `#37394e` |
| Navigation icons | Direct left/right arrow and chevron icons on non-primary buttons use `fx-purple` |
| Focus | Existing 3px readable-purple outline with 3px offset |

Primary buttons explicitly retain brand purple and white text, 1rem (16px),
weight 700, line height 1.375, a 48px minimum height, 12px 24px padding and 12px
corners. Their hover remains the existing native primary shade with
`filter: none`. The shared soft variant inherits the new secondary label,
padding and 44px minimum while preserving its purple ink, lifted surface, 12px
corners and state treatment. Saved, semantic film-title actions and bespoke
controls retain their scoped overrides. Text actions, choice chips, provider
branding and corporate CTAs continue to own their existing styles.

The implementation preserves wrapping, focus, disabled and active behavior.
The existing action and flow checks were used for this reversible CSS change;
no new test harness or test cases were introduced.

Verification below is reported by the parent implementation agent. This
documentation pass inspected the source and existing design records; it did
not rerun tests, builds, the browser or the detector, and did not independently
inspect the captures.

- 98 focused existing checks passed, with zero failures or skips; TypeScript
  passed.
- The client/SSR build passed with 242 prerendered pages and the 18.80MB budget
  check passing, using existing local data snapshots.
- Isolated fictional I/O covered Search and the person-picker task at 1440px
  desktop and 390px phone widths, plus 320px with 200% document text. A dialog
  secondary action was visible at 1280×720.
- Parent DOM measurements found a resting secondary label at 14px/600, a 44px
  control height, dark fill `#292b3e` and ink `#f5f7fa`. At 200% document text,
  the label reached 28px without horizontal overflow. Keyboard focus showed
  the existing 3px outline.
- An actual hover probe matched `:hover`, computed dark fill `#37394e` and
  `filter: none`. A separate disabled Find shared titles primary button
  retained 16px/700 and a 48px height.
- Dialog Cancel closed the dialog without saving.
- The detector ran once and reported advisory palette/radius/type drift in
  existing `web.css` declarations outside the edited button block. This task
  does not broaden into repairs of that pre-existing documentation drift.

The supplied captures are in
[`.impeccable/review/solid-neutral-buttons/`](../.impeccable/review/solid-neutral-buttons/):
`desktop-dark.jpg`, `desktop-focus.jpg`, `mobile-dark.jpg`,
`small-large-light.jpg`, `dialog-secondary.jpg` and the targeted hover crop
`secondary-hover.jpg`.

The fresh finish reviewer scored the canonical persistence fix resolved, found
no documentation regressions and returned **ship** for that scored fix. Its prior
scoped visual review remains unchanged; this does not add runtime checks or
recaptures. Verification is local and scoped: it does not establish behavior on physical devices, production publication,
real account writes or a native-app button change. No API, auth, stored-state or navigation changes belong to this
update.
