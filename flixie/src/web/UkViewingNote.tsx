import { ukViewingGuide } from '../editorial/ukViewing';
import type { Film } from './models';

export function UkViewingNote({ film, country }: { film: Pick<Film, 'id' | 'kind'>; country: string }) {
  const guide = country === 'GB' ? ukViewingGuide(film) : undefined;
  if (!guide) return null;
  return <p className="fx-provider-overview-note">
    {guide.note}{' '}<a className="fx-underlined" href={guide.watchUrl}>{guide.linkLabel}</a>
  </p>;
}
