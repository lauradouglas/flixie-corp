# Watchlist / Watched and Profile history

The Watchlist destination starts with a Watchlist / Watched switch. Its separate
visible heading/introduction is removed. Saved-title filters and Help me choose
remain. The complete watched collection includes titles no longer saved to
Watchlist and legacy watched titles without individual diary entries.

Watched loads lazily and stays mounted while switching, retaining query, media
type and sort independently of the saved view. Films and shows remain distinct,
including matching numeric IDs. Unknown dates sort last. Show dates say Added to
watched; film dates/ratings use Date unsure and No rating when absent.

Compact rows keep full 2:3 posters, titles, dates and inline personal ratings.
Repeat counts open separate dated viewings in the shared responsive dialog.
Single/legacy films retain history through their ellipsis action menu. Existing
film logging, show rating, title navigation and spoiler-aware review reading are
reused. Only own Profile gets a Watch history shortcut beneath identity/actions,
opening `/app/watchlist?view=watched`. Desktop dialogs remain centred.

Three existing authenticated reads supply movie/show membership and individual
film watches. Membership is authoritative; removed watches do not inflate the
count. Reads pass cancellation and check the current Firebase identity before
and after awaiting responses. Account changes discard the old state and filters;
foreign-owner rows or invalid responses fail rather than becoming a false empty
history. No backend, schema or production-account mutation is required.

## Local checks and preview

```sh
npm run check:watch-history
npm run lint
npm run check:web
npm run build
npm run check:seo
npm run preview:watch-history
```

The loopback preview uses the actual connected shell and fictional Casey with
their own OG avatar border. Alien has two viewings and a spoiler-marked review;
Memento has no date/rating. Interstellar, a long Spider-Man title and a show with
the same numeric ID as Alien cover unsaved membership and media identity.
Writes and live API fallback are disabled. The preview reuses existing local
Alien/Interstellar artwork from the sibling app workspace and a website Memento
poster; missing artwork remains represented. `/__device?width=390&height=844`,
`light=1`, `large=1`, and `fixture=empty|error` support responsive/state review.
For another checkout layout, point `FLIXIE_APP_FIXTURE_ROOT` at the native app;
otherwise missing optional artwork uses the accessible fallback.

All 323 website regressions, including twelve history checks, TypeScript,
campaign/privacy, the production build, hosting budgets, SEO and HTTP checks pass.
The first desktop pass found cramped fallback titles and unstyled input/select
controls; both were corrected together. The sort control also keeps a minimum
readable width and reflows on narrow screens with doubled text. Desktop/dark,
390px/light phone, the centred rewatch dialog and enlarged-text Profile handoff
were inspected in the real browser. No hardware-browser claim is made. Final visual/deployment receipts follow
in the release record. No production fixture or real-account write is used.
