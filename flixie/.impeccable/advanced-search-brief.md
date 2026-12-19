# Website Advanced Search — existing Search extension

Mode: Operate. User asks for the same approved native two-person search on the
website, covering films and TV, actors and crew. This is a code-led extension
of the existing Flixie world. There is no new visual identity or image comp.
Keep DESIGN.md and .impeccable/design.json unchanged.

Search gains an Advanced entry and empty-state helper. The task has two editable
people, a protected searchable picker and Find shared titles. Results show full
portrait posters, media/year, both people's roles, local media filters and real
title navigation. The example pair resolves actual catalogue people by name.
Empty and error outcomes are distinct. Back restores the pair and filter.

Use existing colours, Manrope, controls, focus rings, Sheet modal centring and
native HTML dialog behaviour. New paragraph copy is .875rem (14px at default,
28px with doubled root text). No new shipping raster. Existing posters remain
2:3 and contain-fitted. A neutral icon covers absent person artwork.

Validation: Node24.24.0, all71 focused functional checks (zero failures/skips) and TypeScript pass. Client/SSR build,
242 prerendered pages and Azure Free hosting budget pass using existing local
snapshots. Detector ran once on changed UI and returned []. Browser evidence
uses real ConnectedApp screens with fictional transport in bounded same-origin
frames because the in-app viewport override was unreliable. Base widths390,
320,768 and844 match scroll widths; desktop1440 is also captured. Positive TV
credit is explicitly fictional. No real-account writes, live-catalogue or
physical-browser/device acceptance is claimed. No website deployment authorised.

Independent finish review first returned fix for the320px/doubled-text picker
heading. The scoped correction explicitly overrides the UA dialog max-width
and places brand/close above full-width heading text below420px. All ten named
views were recaptured, opened and found valid; the reviewer scored that single
material fix resolved, disposition ship. It confirms the correction at its
scope, not physical-device/production acceptance. The dialog is288px wide in
a320px viewport, top16/bottom624 with279px scrolling body; document and dialog
scroll widths equal their client widths. Focus remains on the person input.
Documentation comparison: docs/advanced-search-design-review.md.


Per-entry scroll history updates are bounded during scrolling; title clicks save
the latest position before navigation. The final regression checks this route
transition and restored pair/scroll, bringing the focused total to71.
