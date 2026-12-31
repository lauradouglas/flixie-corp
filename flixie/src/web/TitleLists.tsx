import { useRef, useState } from 'react';
import { ListPlus, Plus } from 'lucide-react';
import { useSession } from './auth';
import { Sheet, ErrorState } from './components';
import { useLoad, errorMessage } from './hooks';
import { listActions, titleLists, titleKey, type ListDraft } from './listManagement';
import type { Film } from './models';
import { ListEditor } from './MyLists';

export function TitleLists({ film, notify, compact = false }: { film: Film; compact?: boolean; notify: (message: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="fx-button fx-add-to-lists" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <ListPlus size={compact ? 22 : 18} aria-hidden="true"/>
        {compact ? 'List' : 'Add to list'}
      </button>
      {open && (
        <Picker
          film={film}
          close={() => setOpen(false)}
          saved={() => {
            setOpen(false);
            notify('Lists updated');
          }}
        />
      )}
    </>
  );
}

function Picker({ film, close, saved }: { film: Film; close: () => void; saved: () => void }) {
  const { user, api } = useSession();
  const data = useLoad('lists:' + user!.id + ':' + titleKey(film), (s) => titleLists(api, user!, film, s));
  const [create, setCreate] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const [changes, setChanges] = useState<Map<string, boolean>>(new Map());
  const lock = useRef(false);
  const actions = listActions(api, user!);
  async function commit(draft?: ListDraft) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      if (draft) await actions.save(draft, undefined, film);
      else
        for (const { row } of data.data || []) {
          const add = changes.get(row.id);
          if (add === undefined) continue;
          if (add) await actions.add(row, [film]);
          else await actions.remove(row, film);
          // A later list may fail. Keep confirmed changes out of any retry.
          data.updateData((rows) => rows.map((item) => (item.row.id === row.id ? { row, includes: add } : item)));
          setChanges((previous) => {
            const next = new Map(previous);
            next.delete(row.id);
            return next;
          });
        }
      saved();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Sheet
      title={create ? 'New list' : 'Add to lists'}
      description={film.title}
      onClose={close}
      dismissible={!busy}
      className="fx-list-sheet"
    >
      {error && <p role="alert">{error}</p>}
      {create ? (
        <ListEditor
          busy={busy}
          save={commit}
          cancel={() => {
            setCreate(false);
            setError('');
          }}
        />
      ) : data.loading ? (
        <p role="status">Checking your lists…</p>
      ) : data.error ? (
        <ErrorState message={data.error} retry={data.retry} />
      ) : (
        <>
          {data.data?.map(({ row, includes }) => (
            <label className="fx-list-person" key={row.id}>
              <input
                type="checkbox"
                checked={changes.get(row.id) ?? includes}
                disabled={busy}
                onChange={(e) => {
                  const next = new Map(changes);
                  if (e.target.checked === includes) next.delete(row.id);
                  else next.set(row.id, e.target.checked);
                  setChanges(next);
                }}
              />
              {row.name}
            </label>
          ))}
          {!changes.size && (
            <button className="fx-text-button" onClick={() => setCreate(true)}>
              <Plus size={16} />
              New list
            </button>
          )}
          <div className="fx-stat-controls">
            <button className="fx-button" onClick={close} disabled={busy}>
              Cancel
            </button>
            <button className="fx-button fx-primary" onClick={() => commit()} disabled={busy || !changes.size}>
              {busy ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </>
      )}
    </Sheet>
  );
}
