import { FlixieApi, type MovieWatchInput, type MovieReviewInput } from "./api";

import { localCalendarDay } from "./watchPlanCreation";

export interface WatchDraft {
  date: string;
  noDate: boolean;
  companions: string[];
  externalName: string;
  rating: number | null;
  recommended: boolean | null;
  notes: string;
  cinema: boolean;
  reviewTitle: string;
  reviewBody: string;
  spoilers: boolean;
  includeReview: boolean;
}
export interface WatchCheckpoint {
  draftId: string;
  actorUid: string;
  owner: string;
  movieId: number;
  watchEntryId: string | null;
}
export class WatchDraftError extends Error {
  constructor(message: string, readonly field: string) { super(message); }
}
export function prepareWatchDraft(movieId: number, draft: WatchDraft): {
  watch: MovieWatchInput;
  review: MovieReviewInput | null;
} {
  let watchedAt: string | null = null;
  if (!draft.noDate) {
    const now = new Date();
    const date = new Date(draft.date + "T12:00:00");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.date) || !Number.isFinite(date.getTime()) || localCalendarDay(date) !== draft.date)
      throw new WatchDraftError("Choose a watch date or select No date.", "fx-watch-date");
    if (draft.date > localCalendarDay(now))
      throw new WatchDraftError("Choose today or an earlier date.", "fx-watch-date");
    watchedAt = new Date(Math.min(date.getTime(), now.getTime())).toISOString();
  }
  if (draft.rating !== null && (!Number.isInteger(draft.rating) || draft.rating < 1 || draft.rating > 10))
    throw new WatchDraftError("Choose a rating between 1 and 10.", "fx-rating-1");
  if (draft.notes.length > 2000) throw new WatchDraftError("Keep your private note under 2,000 characters.", "fx-watch-notes");
  const title = draft.reviewTitle.trim(), body = draft.reviewBody.trim();
  let review: MovieReviewInput | null = null;
  if (draft.includeReview && (title || body)) {
    if (!body) throw new WatchDraftError("Add your review text, or untick Include this review to save only the watch.", "fx-review-body");
    if (title.length > 150) throw new WatchDraftError("Keep your review title under 150 characters.", "fx-review-title");
    if (body.length > 5000) throw new WatchDraftError("Keep your review under 5,000 characters.", "fx-review-body");
    if (draft.rating === null) throw new WatchDraftError("Choose a rating to include your review.", "fx-rating-1");
    if (draft.recommended === null) throw new WatchDraftError("Choose Yes or No for the recommendation to include your review.", "fx-recommend-yes");
    review = { title, body, rating: draft.rating, recommended: draft.recommended, containsSpoilers: draft.spoilers };
  }
  return {
    watch: { movieId, watchedAt, rating: draft.rating, recommended: draft.recommended, notes: draft.notes, watchedAtCinema: draft.cinema,
      ...(draft.companions.length ? { companionIds: draft.companions } : {}),
      ...(draft.externalName.trim() ? { externalCompanionName: draft.externalName.trim() } : {}),
    },
    review,
  };
}

/** The checkpoint survives review failures. A retry upserts that watch's review. */
export async function saveWatchDraft(
  api: FlixieApi,
  checkpoint: WatchCheckpoint,
  draft: WatchDraft,
  onWatchSaved: () => void = () => {},
) {
  const { watch, review } = prepareWatchDraft(checkpoint.movieId, draft);
  api.assertIdentity(checkpoint.actorUid);
  if (!checkpoint.watchEntryId) {
    const receipt = await api.log(checkpoint.owner, watch, checkpoint.draftId);
    checkpoint.watchEntryId = receipt.id;
    onWatchSaved();
  }
  api.assertIdentity(checkpoint.actorUid);
  if (review) await api.addMovieReview(checkpoint.owner, checkpoint.movieId, checkpoint.watchEntryId, review);
  return { includedReview: review !== null };
}
