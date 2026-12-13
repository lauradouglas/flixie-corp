import { discoveryFilms } from '../../src/web/publicDiscovery';

/** A missing optional TV endpoint must not re-date the saved chart or block movie releases. */
export function keepSavedTV(status: number, showsOnly: boolean, saved: {
  shows: unknown[];
  showsUpdatedAt?: string;
  showsSource?: string;
}) {
  if (!showsOnly || status !== 404 || saved.showsSource !== 'weekly-trending') return false;
  const date = saved.showsUpdatedAt;
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date) return false;
  return saved.shows.length > 0 && discoveryFilms(saved.shows, 'show').length === saved.shows.length;
}
