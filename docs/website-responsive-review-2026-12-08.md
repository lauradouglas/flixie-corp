# Website responsive review and favourite correction — 8 December 2026

User scope: check the rest of the website at changing screen widths, repair the
reported person-favourite 404 and improve the oversized button. Continue the
previously authorised website deployment through the existing Azure workflow.
No backend/native release or production account mutation.

## Changes

The person heart is a compact 44 px minimum target beside the name, with neutral
outline,18 px heart and existing saved tint. It wraps where needed. Error/reload
feedback follows the facts rather than stretching the name/action row. Favourite
reads use authenticated GET /users/:id, the existing native owner-library contract,
with the native favoritePeople field. Owner ID and external identity must match;
only deduplicated valid person IDs leave the projection. The old /profiles/me
alias returned 404 in the user's production screenshot. Add/remove still use
POST/DELETE /people/:id/favorite/:userId with receipt and membership confirmation.

Generic phone dialogs previously used 20 px body padding with 24 px negative header
margins, creating 4 px internal horizontal overflow. One shared responsive inset
now controls both; dialog width is explicitly bounded to the viewport. Existing
centred desktop/tablet and phone-specific presentations remain.

## Browser coverage

Chrome with the real App, ConnectedApp and view components, deterministic fictional
member data, disabled analytics/auth and no live account requests. Existing
public catalogue artwork may load.38 page types and 18 dialog/action states:

- Home, explore, watchlist, diary, friends, Watch Plans, own/friend profiles, inbox,
  search and film/show/person details.
- Public home/welcome/catalogue, features, all nine feature pages, About, FAQs,
  Contact, Privacy, Terms, download,404, Picks, two distinct articles, sign-in/join.
- Filters, calendar, friend search/removal, profile activity/reviews/edit, avatars
  and borders, favourite ranking/add-title picker, recommendation picker, Watch
  Plan details, movie/show rating, provider options, favourite saved/error states.

477 measured combinations passed. Widths 320,390,820,900,1100,1440 and 2560 px;
short landscape 900×450;320 px and 1100 px with 32 px root text (200%). Checked document
width, viewport bounds, internal button clipping, dialog bounds/header overflow,
missing fixture APIs and page errors. Intentional horizontal carousels retain
scroll access. Final visuals include normal/saved/error hearts, light/dark,
large phone text, mobile edit profile and tablet picker. At page bottom, sidebar
remains beneath the measured sticky header at 1440/1100/820 px, with Pip/links
inside the viewport and footer confined to the right column. Phone uses its
existing navigation.

These are representative content/state checks, not a claim that every possible
user string, browser or loaded remote account was exercised. Signed-in add/remove
is covered by the real API client using fictional transport; no real production
favourite was changed.

## Repeatable local check

After npm ci and npm run build in flixie/:

```sh
node scripts/preview-responsive-fixture.mjs
```

Open http://127.0.0.1:4203/app with playwright-cli (headless installed Chrome), then:

```sh
playwright-cli --session review run-code --filename=scripts/check-responsive-layout.js
```

The checker throws on failed cases. The preview exposes window.responsiveFixture
and supports ?member=1, ?long=1 and ?favouriteError=1. Generated preview files live
in the OS temporary directory, outside compiler inputs. Fake favourite mutations
are in memory only; unsupported API calls fail visibly.

## Release checks

255 website regression tests passed, including owner identity/list projection,
add/remove, failed reads/writes, duplicate clicks and account changes. TypeScript,
analytics privacy checks, production build, SEO and HTTP/deep-link/download checks
passed.235 prerendered pages;228 sitemap URLs;17,377 routing bytes;338 deployed
files;18.62 MB within the existing Azure Free budget. Existing large-chunk advisory
remains. Final deployment receipt will be appended after the exact live revision
is verified. Release notifications remain disabled.

Ignored local evidence: flixie/.impeccable/review/responsive-20261208/.
