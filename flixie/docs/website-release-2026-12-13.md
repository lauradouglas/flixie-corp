# Website release — 13 December 2026

The user requested deployment of all pending website changes, then asked for a
refinement of the watch/review dialog. The release combines the prepared website
features on the current production base, preserving the newer viewing-options
work already merged into main. It does not release the native app or backend.

## Included changes

- Approved person-page composition: responsive portrait, facts and biography,
  compact Known for, complete credit roles and filters, photo browsing and the
  existing favourite actions. Full biography markup and expansion are retained.
- Cinematic movie and show pages, with real artwork, full portrait posters,
  retained providers/social/actions and reversible episode progress. Episode
  details default to visible, with the existing account-scoped choice to hide.
- Article title choices through signup/sign-in and confirmation: Watchlist or
  watched with an optional score, preserving existing records and retry state.
  Home shows up to five recent articles in a compact horizontal shelf.
- Watchlist removals update the current collection in place after confirmation,
  without reloading the whole collection or losing filters.
- Web signup events include a controlled `signup_platform=web` dimension only
  when analytics consent permits capture; existing PII filtering is retained.
- The pending Demon Slayer: Infinity Castle UK viewing guide and metadata are
  included, retaining generic metadata for all other titles. The official
  [release announcement](https://demonslayer-anime.com/hta/news/?id=70816)
  supports the stated Crunchyroll availability and territory exclusions.
- The watch/review dialog now has an actual poster header, watch/review columns
  on wider screens, one column on narrow screens, and consistent numeric 1–10
  choices. Header/footer remain available around a scrollable body. It stays
  centred on every device, including the visual viewport when a keyboard opens.
  Date, recommendation, companions and their badge borders, private notes,
  spoiler choices, validation and checkpointed save/retry behavior are retained.

No generated mockup images, screenshot counts, fictional account data or
preview bundles are included in the production dependency graph. The existing
Manrope theme, semantic colours, Flixie branding and hosting limits remain.

## Verification

- TypeScript, all 285 website regressions (none skipped), analytics consent/PII
  checks, client and SSR builds, SEO/HTTP/deep-link/download checks pass.
- Build produces 239 prerendered pages and 232 sitemap URLs. Azure Free guards
  pass at 17,377 routing bytes, 344 files and 18.83 MB.
- Modal browser measurements cover desktop/laptop, tablet, 390px and 320px
  phones, landscape and a doubled root text size. Controls do not overflow and
  the modal is centred; enlarged header text remains scroll-accessible.
- A fictional local save verifies validation before any write, draft retention
  through resizing, one watch plus one linked review, and private-note isolation.
  Existing failure/retry/account-isolation regressions remain in the suite.
- The full-suite biography assertion was preserved by retaining complete source
  text once in the paragraph. The article rating test now checks all numeric
  choices, the exact selected score and clearing, replacing its old star-count
  expectation while retaining the save and membership assertions.
- Original person, cinematic title and article implementations include rerunnable
  local fixtures and their focused responsive/behavior evidence.

Local preparation evidence is under
`build/verification/website-release-20261213/` and
`.impeccable/review/watch-modal/`. Publication uses the repository's existing
PR checks, Azure preview and main deployment workflow with an exact live
`release.json` revision check. The release-notification variable remains false.

## Existing warnings and limits

The weekly TV preparation endpoint returns 404 and retains the saved selection
dated 11 December 2026; the public catalogue is unchanged. Vite reports its
existing large-chunk advisory. The unchanged dependency lock has npm audit
findings (14 production-tree findings: 3 moderate, 9 high and 2 critical); no
dependency upgrade or security-clean claim is part of this presentation release.

The incumbent design-document schema/token sidecar has existing drift; no
global token or document migration is included. Physical Safari/iOS/Android and
screen-reader output were not tested. Local account writes are isolated from
real users and production verification is read-only.

## Source integration

Prepared against `f04b04337d5554535a535d2bc66f2d06d76cf0df`. Includes the article
branch through `14b7c2a`, the in-place removal fix from `3a6e54d`, the UK guide
from `755d40f`, and the local approved person/cinematic/signup-reporting patches.
Stale duplicate Home snapshots and the obsolete initial-site Copilot plan were
not reapplied. Historical local-only statements in the individual feature
reports describe their earlier review stage; the user's later deployment
request authorises this combined website release.
