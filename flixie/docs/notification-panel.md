# Website notification panel

The member bell opens a right-hand panel at widths of 641px and above. The
current page remains mounted with its route, filters and scroll retained.
Phones keep the Notifications page. A direct wide-screen inbox URL opens over
Home; closing it returns to `/app`. Shrinking an open panel keeps access through
the phone inbox page. This panel is the explicit user-requested exception to
the website's usual centred dialog presentation.

`Notifications.tsx` owns the shared inbox, bell and panel composition;
`notifications.css` owns its scoped presentation. `ConnectedApp` owns responsive
presentation and account/route-bound opening. Existing `Sheet` provides native
dialog focus protection, scroll lock, Escape/backdrop dismissal and focus return.
The list scrolls separately from its heading/filters. Reduce Motion skips entry
animation. Rows use the existing Avatar with the actual sender profileBadges.
Titles/messages wrap; row, action and empty/error paragraph copy uses the existing
14px step (`.875rem`), with paragraph leading of `1.5`. Sender names, timestamps
and the filter count keep their compact `.75rem` roles. Separators only appear
between entries. The panel is `100dvh` high and `min(30rem, calc(100% - 32px))`
wide: 480px at a normal 16px root, growing with text enlargement while retaining
at least 32px of background context. Controls retain 44px minimum targets.

Read operations reuse the existing account-bound APIs. Only acknowledged writes
update the visible read state and unread count. A separate bell revision avoids
reloading the background library. Paging, refresh, errors/retry, native-only
destinations and empty filters remain. Account changes close private panel
content and unmounted requests cannot publish their completion.

## Local preview

From `flixie/` in the isolated implementation checkout, with Node 24.12.0 or
later (the completed checks used native Node 24.24.0):

```sh
npm ci
npx vite build
npm run preview:notifications
```

Open `http://127.0.0.1:4219/app/watchlist` and click the bell. The preview uses
only fictional Alex/Maya/Robin accounts and in-memory writes. It disables live
fetch and real sign-in. No database seed or production account is involved.
Title artwork comes from the existing public catalogue. The fixtures include
The Odyssey, Alien, Spider-Man and Obsession references, a mix of read/unread
rows, a native-only destination and a second page. `?empty=1` gives an empty
inbox; `?light=1` and `?large=1` cover light appearance and doubled root text.
`?error=1` makes the first bell read fail; opening the panel retries independently.
To inspect the panel's load-error and recovery state, open
`http://127.0.0.1:4219/app/watchlist?inboxError=1`, wait for the bell and then open
it. The first panel read fails; **Try again** loads the in-memory inbox. Combine
`&large=1` to check the enlarged error. Use `?empty=1&large=1` for the enlarged
empty state. Reloading resets all fixture reads/writes.

For a fixed-size responsive frame, `/__device?width=768&height=1024` accepts the
`light`, `large`, `empty` and `error` flags. It chooses Watchlist above 640px and
the inbox page below that width. The `inboxError` fixture must use the direct
`/app/watchlist` URL above; the frame helper does not forward that flag.

## Checks and evidence

```sh
npm run check:notifications
node --import tsx --test scripts/check-notification-panel.test.tsx scripts/check-web-social-picker.test.ts scripts/check-mobile-navigation.test.tsx scripts/check-page-presentation.test.tsx
npm run lint
npx vite build
npx vite build --ssr src/entry-server.tsx --outDir .ssr
```

The focused combined run passes 30 cases. It covers opening/closing without
replacing/reloading background content, focus return, unread filtering, failed
writes/retry, mark all/unread/refresh, current-route destinations, direct entry,
Escape/backdrop dismissal, responsive transitions, paging/empty/read failures
and account-switch/late-completion isolation, alongside the existing transport,
privacy, navigation and member-shell regressions. TypeScript and client/SSR
compilations pass. These are the completed implementation checks recorded in
`verification.md`, not additional runs by the documentation pass. The existing
client chunk-size advisory remains. `npm run build` was not used: that command
also refreshes editorial/discovery data; this verification compiled the client
and SSR separately with existing local data.

Browser evidence is under `.impeccable/review/notification-panel/`: desktop
1440×900, tablet 768×1024 in dark/light/doubled text, phone 390×844, small phone
320×640 with doubled text, landscape 844×390 and its last loaded row. The
metrics record matching scroll/client widths and 14px → 28px scaling. Viewport
captures intentionally verify the fixed panel and independently scrolling list.
The initial independent `finish-review.md` found one material issue: inherited
empty/error paragraph sizes escaped the intended compact role. The scoped
correction is now in `notifications.css`; `typography-fix-metrics.json` records
14px/21px at normal text and 28px/42px at doubled text. The adjacent `verdict.md`
scores that issue resolved and returns **ship for the scored fix only**; it also
confirms all nine original recaptures remain valid and no regression from the
fix is visible. The initial full review's scope and limits still apply.

No physical-device or production acceptance is claimed. The Impeccable detector
ran once; its two off-ramp 13px action-size advisories were corrected to 14px.
No shipping raster was added/replaced. `DESIGN.md`, `.impeccable/design.json` and
shared tokens are unchanged: this is an ordinary extension of the incumbent
identity. The panel placement, local type treatment and review reconciliation
are documented here and in `.impeccable/notification-panel-brief.md`; see
`.impeccable/review/notification-panel/documentation.md` for the system comparison
and pre-existing documentation drift left outside this task.

The implementation is on `codex/website-notification-panel-20261219`, based on
website `6816fed`. The user approved production deployment on 19 December 2026
after viewing the local preview. This supersedes the initial local-only scope.
Release preparation passes all 311 website regressions, TypeScript and analytics
checks. The existing PR/Azure workflow performs the standard production build
and SEO/HTTP checks; its public article/discovery steps read anonymous APIs and
write local build inputs only. Slack release notifications remain disabled.
Publication is complete only when the production workflow succeeds and both
domains serve its exact `release.json` commit and the new notification assets.
No native-app/backend release or real-account notification mutation is included.
