# Calendar, inbox and title-friends follow-up — 13 December 2026

The user asked that a calendar poster stack plus its amount match the height of
a single poster. They also supplied the Notifications error despite HTTP 200,
and requested a nicer title-page friends section.

## Result

Calendar artwork now groups posters and the exact ×count inside one common
height. Stack artwork reserves room for the scalable count, gap and rear layers.
Single artwork retains the larger portrait treatment. All covers keep their full
2:3 proportions; two/three visible layers and exact totals remain. Narrow layouts
adapt the artwork width, and a minimum area keeps count text and artwork usable
when text is enlarged. Selecting a day continues to show every watch.

Title friends has a compact summary surface with the average, rating provenance
and watched/recommended counts together, a 44rem reading limit, and small gold
rating badges beside member rows. Real unrated states remain unrated. Member
profile links, each member's own badge border and private visibility remain.
The late cinematic width override was removed so the reading limit applies.

Notifications failed because `inboxItem` reused a route-ID expression that rejects
colons and limits IDs to 100 characters. The deployed backend legitimately creates
`private-invite:…`, `space:…` and `community:list-invite:…` keys, which can be longer.
One such row threw “These notifications could not be loaded” for the whole page.
A backend-shaped fictional transport test reproduced that exact failure before
the fix. Notification IDs are now bounded opaque strings, up to the backend's
512-character cursor bound, with control characters rejected. They are passed
back in JSON read actions; the narrower route-ID rules are unchanged. Exact
owner validation, closed-item filtering, safe destinations and spoiler filtering
remain. No backend change or production inbox access was required.

## Verification

- All 289 website tests pass, plus TypeScript, campaign analytics, browser/SSR
  production builds and SEO/HTTP/deep-link checks. The new regression verifies
  colon/long IDs through real inbox transport and mark-read serialization, avatar
  badges, invalid IDs and rejected foreign-owner rows.
- Fictional browser confirmation covers 1800×1100, 1440×1000, 768×1024 light,
  the user's 451×1052 size, 390×844, 320×720 with doubled text, and 844×390.
  Calendar counts 1/2/3/4/9 retain every selected row. Stack-plus-count areas
  match the single artwork area within a pixel; all image boxes retain 2:3
  proportions. No horizontal overflow, clipped artwork or runtime exception.
- At 1800px the shared height is 96px: the single cover is 64px wide and the
  three-layer front cover is approximately 43px wide, leaving room for ×count.
  At 390px the shared area is approximately 53px. Enlarged text can need extra
  vertical room around a complete single cover to keep the count readable.
- Title friends retains two distinct avatar borders, one actual rating and one
  watched-only person. Long names wrap. The fictional inbox loads both namespaced
  rows; marking its unread item read updates the Unread filter to “all caught up”.
- The required design detector returned no findings. Initial local screenshots
  exposed stale base CSS from the previous build; the preview was refreshed from
  the final production build before confirmation.

Run `npm run build`, then `node scripts/preview-responsive-fixture.mjs` from
`flixie/`. Use `/app/diary?stacked`, `/app/notifications` and
`/movies/348?member&long`. `&noRatings` and `&empty` cover title-friends alternatives.
The preview binds only to localhost and uses fictional data. Explicit read actions
mutate only its in-memory rows, never a live account. Stop it with Ctrl-C.
