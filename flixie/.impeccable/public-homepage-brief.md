# Public discovery homepage — 15 November 2026

Mode: Operate. The user approved the existing mockup for implementation with
“implment new home”, after requesting wee posters beside In cinemas titles.
Earlier mockup-only notes remain historical. Preserve the existing Azure website,
backend, app palette, authentication, corporate content and public review links.

THESIS: Let visitors browse real films, shows and regional cinema releases before
signing up, with an immediate route into their Flixie account.
OWN-WORLD: The approved mockup and existing DESIGN.md: Manrope, native purple,
app light/dark grounds, one approved wordmark, complete 2:3 posters, compact
phone menu/search/Sign in/Use app and themed shared footer.
STORY: Root guests discover titles, choose a cinema country, save through the
existing sign-in continuation, or explore Features/About/legal/support. Members
enter their existing personal /app home. Existing marketing Home remains at
/welcome; existing corporate/legal destinations retain their URLs.
FIRST VIEWPORT: Short Your next good watch introduction and account actions,
six popular-film posters, then three compact cinema cards with small full
posters, then popular shows and Pick for us. Desktop rows reflow on phone and
large text; navigation stays reachable and desktop dialogs remain centred.
FORM: Implementation of the user-approved existing-world mockup. No new visual
world, concept roll or generated comp; its own approved source is the reference.

Use existing anonymous /movies/popular, /shows/popular and regional
/movies/now_playing feeds. Include finite, explicitly projected public discovery
snapshots in server HTML, refresh in the browser, and do not statically claim
current cinema availability. Cinema shows loading, empty and retry states and
clears old-country results immediately on selection. Never send an account or
bearer for discovery. Film/TV sample rows in the old mockup were hand-picked;
the implementation uses actual popular feeds. Cinema order comes from the
existing regional popularity order and is not nearby venue/showtime data.

## Implemented behavior and current status

Initially show up to six films, four shows and three cinema entries, with
reversible expansion to twelve for each feed. Wee cinema posters retain the
complete artwork at64×96px desktop or56×84px phone. Popular data is projected to
valid ID/title, safe poster path and release date only; the dated finite snapshot
is in server HTML, refreshes live and remains with its date/Try again on failure.
`scripts/sync-home-discovery.ts` explicitly refreshes that public film/TV snapshot;
it is not a scheduled job and retains the previous file for an empty feed.

Cinema defaults to GB, with an explicit local browser preference across GB, IE,
US, AU, CA, NZ, DE, FR, IN and BR. It uses neither GPS nor an account-country
write. Previous-country results clear immediately and expansion resets on change;
loading, error/retry and empty states remain visible. Do not statically claim
current cinema availability or nearby venues/showtimes. Anonymous discovery
requests omit cookies and bearer credentials.

Guest saves reuse the existing centred authentication continuation. Pick for us,
Make me laugh and Get hooked carry safe intent into the existing signed-in picker
only after authentication/profile and explicit Terms gating. Root analytics
choices remain inline with existing consent logic. At narrow enlarged text,
poster shelves use rem-based auto-fit, footer groups wrap and Pip heading/art
share flexible space. Preserve all existing global tokens.

Released as13fcdd1b4f90ff0b7cf6db73de364763c6e4da62 via Azure43736973395.
Exact marker,37 URLs and two store redirects verified. Production CI passed116
checks, TypeScript, analytics, build35/SEO29. Both named review fixes resolved;
disposition ship. The earlier5738841 release did not publish this root.
Earlier mockup-only notes are explicitly superseded by the user's implementation
approval. Supplied116 checks/types/build35/SEO29 passed before responsive fixes;
four focused checks, types, build35/SEO29 and analytics pass after the reflow batch,
with the full suite to rerun in release CI. Actual browser checks cover country
changes, film/TV expansion, Save/auth with two signup checkboxes, mood continuation
and Meet Flixie/wordmark navigation. Light390 and320px/200% captures are passive
current-DOM fixtures; do not claim interactive theme/OS-text-setting operation,
physical-device acceptance, completed new signup or member-intent execution.
The reviewer has scored the narrow reflow fix resolved; the documentation handoff
reconciles the remaining stale-current-status finding.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance


## Header A, aligned Picks and weekly TV — 11 December 2026

Current source extends the approved Home in the same Operate mode and visual
world. The user selected header mockup A and requested implementation/deployment,
a 460px maximum search, short rounded active markers below labels, and matching
neighbouring Picks card heights/actions. Navigation and compact behavior are
recorded in `public-browse-brief.md`; retain search/auth/profile behaviors and
all existing official and complete portrait film artwork. Home Picks use
same-row stretch and flexible copy to align metadata/actions; stacked rows keep
natural heights. This does not approve a new palette, type or editorial radius.

The additional more-current-TV request supersedes `/shows/popular`, the pinned
November first-four and the shared TV/film snapshot date described above. The
row is now “Popular TV this week” with “Weekly trends from TMDB.” Anonymous
`/shows/trending` supplies up to twelve TMDB weekly attention titles in live
chart order; initially show four, expandable to twelve. Adult/news/talk records
are excluded, the response projects public fields, and the backend caches for
fifteen minutes. Live empty is authoritative. On failure retain the saved TV
selection with its own date and Try again. Production builds refresh TV only,
keeping the film selection and film date unchanged; this is not a scheduler.

TV is global weekly attention, not UK-specific popularity or selected-country
viewing availability. The distinction was explained to the user; there is no
request to change chart scope. The existing country selector continues films
and cinema. Old first-air years may correctly appear in a currently trending
chart. Browser requests add no credential.

Supplied final local review returns ship with no material findings, and records
260 website regressions, TypeScript, production build/hosting, SEO/HTTP and
analytics passing. Twelve recorded size/theme/text states include 320–1720px,
landscape, 200% document text and light/dark. Evidence, captures and finish
review: `navbar-a-implementation/` in the 11 December chat artifact directory.
Backend production workflow 48799428766 is still running; website deployment is
pending. Prior release receipts remain historical and do not certify this
extension as live. Documentation adds no runtime verification or new raster.
