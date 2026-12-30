import { EditReview } from './EditReview';
import { useState } from 'react';
import { SmilePlus, Ellipsis } from 'lucide-react';
import { useSession } from './auth';
import { object, text, type Film, type TitleReview } from './models';
import { Sheet } from './components';
import { useMemberAction } from './memberActions';
const reactions = {
  agree: '👍',
  hot_take: '🌶️',
  love: '❤️',
  funny: '😂',
  hmm: '🤔',
  interested: '👀',
  surprised: '😮',
  dislike: '👎',
  like: '👏',
  angry: '😡',
  crying: '😭',
  fire: '🔥',
};
const reasons = [
  'HARASSMENT',
  'HATE_SPEECH',
  'SEXUAL_CONTENT',
  'VIOLENCE',
  'SPAM',
  'IMPERSONATION',
  'OTHER',
];
export default function ReviewActions({
  review,
  film,
  refresh,
}: {
  review: TitleReview;
  film: Film;
  refresh: () => void;
}) {
  const { api, user } = useSession(),
    task = useMemberAction();
  const [mode, setMode] = useState(''),
    [reason, setReason] = useState(''),
    [details, setDetails] = useState('');
  const [counts, setCounts] = useState<Record<string, unknown>>(review.reactions ?? {}),
    [mine, setMine] = useState(review.myReaction);
  if (!user || !review.id) return null;
  const own = review.person.id === user.id,
    kind = film.kind.toUpperCase(),
    id = encodeURIComponent(review.id);
  function open(next: string) {
    task.clear();
    setMode(next);
  }
  function react(key: string) {
    task.run(async () => {
      const result = object(
        await api.request('/users/' + kind + '/' + film.id + '/review/' + id + '/react', {
          method: 'POST',
          body: { reactionType: mine === key ? null : key, userId: user.id },
        }),
      );
      if (!result.reactions) throw Error('Could not confirm this reaction.');
      setCounts(object(result.reactions));
      setMine(text(result.myReaction));
      setMode('');
    });
  }
  function confirm() {
    task.run(
      async () => {
        if (mode === 'delete') {
          await api.request('/users/' + user.id + '/reviews/' + kind + '/' + id, { method: 'DELETE' });
          setMode('');
          refresh();
        } else if (mode === 'block') {
          await api.request('/safety/blocks', {
            method: 'POST',
            body: { userId: user.id, blockedUserId: review.person.id },
          });
          // A block invalidates people, activity, cached profiles and title reviews together.
          window.location.reload();
        } else if (mode === 'report' && reason) {
          await api.request('/safety/reports', {
            method: 'POST',
            body: {
              reporterId: user.id,
              reportedUserId: review.person.id,
              targetType: kind + '_REVIEW',
              targetId: review.id,
              reason,
              details: details.trim(),
            },
          });
          setMode('');
        }
      },
      mode === 'report' ? 'Review reported.' : '',
    );
  }
  const button = (key: string, emoji: string) => (
    <button
      type="button"
      className="fx-button"
      key={key}
      aria-label={key.replaceAll('_', ' ')}
      aria-pressed={mine === key}
      disabled={task.busy || own}
      onClick={() => react(key)}
    >
      {emoji} {Number(counts[key]) || ''}
    </button>
  );
  return (
    <>
      <div className="fxt-line">
        {Object.entries(reactions)
          .filter(([key]) => Number(counts[key]) > 0)
          .map(([key, value]) => button(key, value))}
        {!own && (
          <button type="button" className="fx-text-button" onClick={() => open('react')}>
            <SmilePlus size={17} />
            React to review
          </button>
        )}
        <button
          type="button"
          className="fx-text-button"
          aria-label="Review options"
          onClick={() => open('options')}
        >
          <Ellipsis />
        </button>
        {task.notice && <small role="status">{task.notice}</small>}
        {!mode && task.error && <p role="alert">{task.error}</p>}
      </div>
      {mode === 'edit' ? (
        <EditReview kind={film.kind} review={review} saved={refresh} close={() => open('')} />
      ) : (
        mode && (
          <Sheet
            title={
              {
                options: 'Review options',
                react: 'React to review',
                report: 'Report review',
                block: 'Block user?',
                delete: 'Delete review?',
              }[mode]
            }
            onClose={() => open('')}
            dismissible={!task.busy}
          >
            <div className="fxt-stack">
              {task.error && <p role="alert">{task.error}</p>}
              {mode === 'react' ? (
                <div className="fxt-line">
                  {Object.entries(reactions).map(([key, value]) => button(key, value))}
                </div>
              ) : mode === 'options' ? (
                own ? (
                  <>
                    <button className="fx-button" onClick={() => open('edit')}>
                      Edit review
                    </button>
                    <button className="fx-button fxt-danger" onClick={() => open('delete')}>
                      Delete review
                    </button>
                  </>
                ) : (
                  <>
                    <button className="fx-button" onClick={() => open('report')}>
                      Report review
                    </button>
                    {review.person.id && (
                      <button className="fx-button fxt-danger" onClick={() => open('block')}>
                        Block user
                      </button>
                    )}
                  </>
                )
              ) : (
                <>
                  {mode === 'report' ? (
                    <>
                      <label>
                        Reason
                        <select value={reason} onChange={(e) => setReason(e.target.value)}>
                          <option value="">Choose a reason</option>
                          {reasons.map((r) => (
                            <option key={r} value={r}>
                              {r.slice(0, 1) + r.slice(1).toLowerCase().replaceAll('_', ' ')}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Details (optional)
                        <textarea
                          maxLength={1000}
                          value={details}
                          onChange={(e) => setDetails(e.target.value)}
                        />
                      </label>
                    </>
                  ) : (
                    <p>
                      {mode === 'block'
                        ? 'Block @' +
                          review.person.username +
                          ' and hide their activity? You can unblock them in Settings.'
                        : 'This removes your review of ' + film.title + '. Your watch stays in your diary.'}
                    </p>
                  )}
                  <div className="fxt-line">
                    <button className="fx-button" disabled={task.busy} onClick={() => open('')}>
                      Cancel
                    </button>
                    <button
                      className="fx-button fxt-danger"
                      onClick={confirm}
                      disabled={task.busy || (mode === 'report' && !reason)}
                    >
                      {mode === 'block'
                        ? 'Confirm block'
                        : mode === 'delete'
                          ? 'Confirm deletion'
                          : 'Send report'}
                    </button>
                  </div>
                </>
              )}
            </div>
          </Sheet>
        )
      )}
    </>
  );
}
