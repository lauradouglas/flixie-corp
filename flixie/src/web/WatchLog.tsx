import { useEffect, useRef, useState, type FormEvent } from "react";
import { Check, ChevronDown, LockKeyhole, ThumbsDown, ThumbsUp, Users } from "lucide-react";
import { ApiError } from "./api";
import { useSession } from "./auth";
import { FilmMeta, Poster, Sheet } from "./components";
import { errorMessage } from "./hooks";
import type { Film } from "./models";
import { navigate } from "./routing";
import { signupJourney, signupOwner } from "./signupJourney";
import { saveWatchDraft, WatchDraftError, type WatchDraft, type WatchCheckpoint } from "./watchLogSubmission";
import { WatchRatingOptions } from "./WatchRatingOptions";
import { WatchCompanions } from "./WatchCompanions";
import { localCalendarDay } from "./watchPlanCreation";
import "./watch-log.css";
import "./watch-log-editor.css";

function initialDraft(initialRating?: number,initialDate?:string): WatchDraft {
  return {
    date: initialDate || localCalendarDay(), noDate: false, companions: [], externalName: "",
    rating: initialRating ?? null, recommended: null, notes: "", cinema: false,
    reviewTitle: "", reviewBody: "", spoilers: false, includeReview: true,
  };
}

export function WatchLog({ film, initialRating, initialDate,onClose, onSaved }: {
  film: Film;
  initialRating?: number;
  initialDate?:string;
  onClose: () => void;
  onSaved: (includedReview: boolean,date?:string) => void;
}) {
  const { api, user } = useSession();
  const [draft, setDraft] = useState(() => initialDraft(initialRating,initialDate));
  const [checkpoint] = useState<WatchCheckpoint>(() => ({ draftId: crypto.randomUUID(), actorUid: user?.externalId ?? "", owner: user?.id ?? "", movieId: film.id, watchEntryId: null }));
  const [busy, setBusy] = useState(false), [watchSaved, setWatchSaved] = useState(false);
  const [uncertain, setUncertain] = useState(false), [error, setError] = useState("");
  const [invalidField, setInvalidField] = useState("");
  const active = useRef(true), submitting = useRef(false);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  useEffect(() => {
    if (!busy && invalidField) { document.getElementById(invalidField)?.focus(); setInvalidField(""); }
  }, [busy, invalidField]);
  const change = <K extends keyof WatchDraft>(key: K, value: WatchDraft[K]) => {
    setDraft(previous => ({ ...previous, [key]: value }));
    if (!uncertain) setError("");
  };
  const hasReview = draft.includeReview && Boolean(draft.reviewBody.trim() || draft.reviewTitle.trim());
  const close = () => checkpoint.watchEntryId ? onSaved(false) : onClose();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!user || submitting.current || uncertain) return;
    submitting.current = true; setBusy(true); setError("");
    try {
      const result = await saveWatchDraft(api, checkpoint, draft, () => {
        // The watch has a receipt even if the optional review later needs a retry.
        signupJourney().recordLog(signupOwner(checkpoint.actorUid, checkpoint.owner));
        if (active.current) setWatchSaved(true);
      });
      if (active.current) onSaved(result.includedReview,draft.noDate?undefined:draft.date);
    } catch (failure) {
      if (!active.current) return;
      if (failure instanceof WatchDraftError) {
        setError(failure.message);
        setInvalidField(failure.field);
      } else if (!checkpoint.watchEntryId && failure instanceof ApiError && (failure.status === 0 || failure.status >= 500)) {
        setUncertain(true);
        setError("We couldn’t confirm whether your watch was saved. Check your diary before logging again. Your review has not been submitted.");
      } else {
        setError((checkpoint.watchEntryId ? "Your watch entry is saved. Your review hasn’t been confirmed. You can retry the review. " : "") + errorMessage(failure));
      }
    } finally {
      submitting.current = false;
      if (active.current) setBusy(false);
    }
  }

  if (!user) return null;
  return <Sheet title={`Your take on ${film.title}`} description={<FilmMeta film={film} />}
    presentation="modal" className="fx-watch-editor" headerArtwork={<div className="fx-watch-cover"><Poster film={film} /></div>}
    mobileFullScreen dismissible={!busy} onClose={close}>
    <form className="fx-watch-form" onSubmit={submit} noValidate aria-busy={busy}>
      <div className="fx-watch-content">
        {watchSaved && <p className="fx-watch-status" role="status">Your watch entry is saved. Finish your review below.</p>}
        <fieldset className="fx-watch-entry" disabled={busy || watchSaved || uncertain}>
          <legend>Watch entry</legend>
          <div className="fx-watch-date">
            <span>Watched on</span>
            <div className="fx-watch-date-options">
              <label className="fx-watch-check"><input type="checkbox" checked={draft.noDate} onChange={e => change("noDate", e.target.checked)} />No date</label>
              {!draft.noDate && <input id="fx-watch-date" aria-label="Watched on" type="date" max={localCalendarDay()} value={draft.date} onChange={e => change("date", e.target.value)} />}
            </div>
          </div>
          <fieldset className="fx-watch-rating">
            <legend><span>Your rating</span><output className="fx-watch-score" aria-live="polite" aria-label={draft.rating ? `${draft.rating} out of 10` : "No rating"}>{draft.rating ?? "—"}<small>/10</small></output></legend>
            <WatchRatingOptions name="watch-rating" rating={draft.rating} onChange={value => change("rating", value)} />
            <div className="fx-watch-scale">
              <button className="fx-text-button" type="button" onClick={() => change("rating", null)}>Clear rating</button>
            </div>
          </fieldset>
          <div className="fx-watch-recommend">
            <p id="fx-recommend-label">Would you recommend it?</p>
            <div role="group" aria-labelledby="fx-recommend-label">
              <button id="fx-recommend-yes" className="fx-watch-choice" type="button" aria-pressed={draft.recommended === true} onClick={() => change("recommended", draft.recommended === true ? null : true)}><ThumbsUp size={16} aria-hidden="true" />Yes</button>
              <button className="fx-watch-choice" type="button" aria-pressed={draft.recommended === false} onClick={() => change("recommended", draft.recommended === false ? null : false)}><ThumbsDown size={16} aria-hidden="true" />No</button>
            </div>
          </div>
          <label className="fx-watch-check fx-watch-cinema"><input type="checkbox" checked={draft.cinema} onChange={e => change("cinema", e.target.checked)} />Watched at the cinema</label>
          <WatchCompanions selected={draft.companions} externalName={draft.externalName}
            onChange={(companions, externalName) => setDraft(previous => ({ ...previous, companions, externalName }))} />
          <details className="fx-watch-private">
            <summary><LockKeyhole size={16} aria-hidden="true" />Add a private diary note<ChevronDown size={16} aria-hidden="true" /></summary>
            <label className="fx-sr-only" htmlFor="fx-watch-notes">Private diary note</label>
            <textarea id="fx-watch-notes" value={draft.notes} onChange={e => change("notes", e.target.value)} maxLength={2000} rows={3} placeholder="What do you want to remember?" />
            <p>Only you can see this note.</p>
          </details>
        </fieldset>
        <fieldset className="fx-watch-review" disabled={busy || uncertain}>
          <legend>Review<span>Optional</span></legend>
          <div className="fx-watch-field-label"><label htmlFor="fx-review-title">Review title</label></div>
          <input id="fx-review-title" type="text" value={draft.reviewTitle} onChange={e => change("reviewTitle", e.target.value)} maxLength={150} placeholder="Give your review a title" disabled={!draft.includeReview || busy || uncertain} />
          <div className="fx-watch-field-label fx-watch-body-label"><label htmlFor="fx-review-body">Your review</label></div>
          <textarea id="fx-review-body" value={draft.reviewBody} onChange={e => change("reviewBody", e.target.value)} maxLength={5000} rows={4} placeholder="What did you think?" disabled={!draft.includeReview || busy || uncertain} aria-describedby="fx-review-help" />
          <div className="fx-watch-review-options">
            <label className="fx-watch-check"><input type="checkbox" checked={draft.spoilers} onChange={e => change("spoilers", e.target.checked)} disabled={!draft.includeReview || busy || uncertain} />Contains spoilers</label>
            <label className="fx-watch-check"><input type="checkbox" checked={draft.includeReview} onChange={e => change("includeReview", e.target.checked)} />Include this review</label>
          </div>
          <p className="fx-watch-help" id="fx-review-help"><Users size={16} aria-hidden="true" />{draft.includeReview ? "Review sharing follows your profile’s privacy settings. Add a rating and recommendation to include a review." : "This review won’t be included. Your diary note stays private."}</p>
        </fieldset>
      </div>
      {error && <p className="fx-watch-error" role="alert">{error}</p>}
      <footer className="fx-watch-footer">
        <button className="fx-text-button" type="button" onClick={close} disabled={busy}>{watchSaved ? "Finish without review" : "Cancel"}</button>
        {uncertain ? <button className="fx-button fx-primary" type="button" onClick={() => { onClose(); navigate("/app/diary"); }}>Check diary</button> :
          <button className="fx-button fx-primary" type="submit" disabled={busy}><Check size={17} aria-hidden="true" />{busy ? "Saving…" : watchSaved ? hasReview ? "Save review" : "Done" : hasReview ? "Save watch & review" : "Save watch"}</button>}
      </footer>
    </form>
  </Sheet>;
}
