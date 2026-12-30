import { useState } from 'react';
import { useSession } from './auth';
import { Sheet } from './components';
import { useMemberAction } from './memberActions';
import { object, type MediaKind } from './models';

type ReviewText = { title: string; body: string; containsSpoilers: boolean };
export function EditReview({
  kind,
  review,
  saved,
  close,
}: {
  kind: MediaKind;
  review: ReviewText & { id: string };
  saved: (update: ReviewText) => void;
  close: () => void;
}) {
  const { api } = useSession(),
    action = useMemberAction();
  const [title, headline] = useState(review.title),
    [body, write] = useState(review.body),
    [containsSpoilers, mark] = useState(review.containsSpoilers);
  const change = { title: title.trim(), body: body.trim(), containsSpoilers };
  return (
    <Sheet presentation="modal" title="Edit review" dismissible={!action.busy} onClose={close}>
      <div className="fx-visit-editor">
        <form
          className="fx-memory-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (!change.body) return;
            action.run(async () => {
              const row = object(
                await api.request('/users/me/reviews/' + kind + '/' + encodeURIComponent(review.id), {
                  method: 'PATCH',
                  body: change,
                }),
              );
              if (
                row.id !== review.id ||
                row.mediaType !== kind ||
                row.body !== change.body ||
                row.title !== change.title ||
                row.containsSpoilers !== containsSpoilers
              )
                throw Error('Your edit could not be confirmed. Please reload this review.');
              saved(change);
              close();
            });
          }}
        >
          <label>
            Review title
            <input value={title} maxLength={150} onChange={(e) => headline(e.target.value)} />
          </label>
          <label>
            Review
            <textarea
              required
              rows={6}
              maxLength={5000}
              value={body}
              onChange={(e) => write(e.target.value)}
            />
          </label>
          <label className="fx-watch-check">
            <input type="checkbox" checked={containsSpoilers} onChange={(e) => mark(e.target.checked)} />
            Contains spoilers
          </label>
          {action.error && <p role="alert">{action.error}</p>}
          <button disabled={action.busy || !change.body} className="fx-button fx-primary">
            Save review
          </button>
        </form>
      </div>
    </Sheet>
  );
}
