# Useful movie catalogue expansion — 28 November 2026

User request: expand useful indexable movie pages, retain all exclusions, stay on existing hosting, and give Interstellar particular attention. Prepared locally; deployment not requested in this turn.

Added 21 complete public movie records: Dunkirk, Tenet, Following, Insomnia, Gravity, Arrival, Contact, 2001: A Space Odyssey, Moon, Blade Runner, Blade Runner 2049, The Martian, Ad Astra, First Man, The English Patient, Eternal Sunshine of the Spotless Mind, Memories of Murder, La Haine, The Truman Show, Ex Machina and Her. Sunshine was already published and is not duplicated.

178 → 199 movies, 201 → 222 indexable sitemap URLs. All previous movie URLs and TV records retained; all 25 explicit user exclusions retained unchanged. The 200-movie ceiling and bounded weekly popular refresh remain unchanged. New records passed the existing public metadata validator; only anonymous public detail reads were used, with no scores, reviews, people or private activity copied into the snapshot.

Related-film selection is shared by the prerendered title shell and hydrated page. Space films and Nolan films offer relevant published neighbours, including Interstellar; other titles use genre overlap. Only existing catalogue pages can appear, no self-links or duplicate cards, with four choices where available. This adds useful crawlable links without promising rankings or changing noindex for generic dynamic shells.

Build measured 16,871 routing bytes / 18,000 internal guard (20 KB hosting ceiling), 17,859,218 bytes / 200,000,000 internal storage guard, and 314 files / 12,000 internal file guard, including release-marker reservation. Existing hosting guards remain fail-closed; no plan upgrade or new service. Further major catalogue expansion should revisit routing architecture rather than blindly raising the cap.

Focused tests cover retention, exclusions, incomplete metadata, capacity, budget overflow, related Interstellar links and prerendered related-film anchors.
