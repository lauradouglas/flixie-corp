import { useState } from 'react';
import { ArrowRight, Award, CalendarDays, Sparkles, Trophy } from 'lucide-react';
import { useSession } from './auth';
import { Avatar, ErrorState, Link, Poster, Sheet } from './components';
import { useLoad } from './hooks';
import { personPath, titlePath } from './routing';
import { diaryDateLabel } from './diaryDates';
import type { UserProfile } from './userProfiles';
import type { Film } from './models';
import { statsFor, tasteLabel, type AnnualStats, type ownerMilestones } from './profileStatsData';

const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const runtime = (minutes: number) => (minutes ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : '–');
function Metrics({ items }: { items: [string, number | string][] }) {
  return (
    <dl className="fx-metrics">
      {items.map(([key, value]) => (
        <div key={key}>
          <dt>{key}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Chart({ values, labels, open }: { values: number[]; labels: string[]; open?: (index: number) => void }) {
  const max = Math.max(...values, 1);
  return (
    <div className="fx-stat-chart">
      {values.map((value, index) => {
        const content = (
          <>
            <small>{value || ''}</small>
            <i aria-hidden="true" style={{ height: Math.max(2, (96 * value) / max) }} />
            <span>{labels[index]}</span>
          </>
        );
        return open ? (
          <button
            key={index}
            aria-label={`${labels[index]}, ${value} watches. Open Diary`}
            onClick={() => open(index)}
          >
            {content}
          </button>
        ) : (
          <div key={index} aria-label={`${labels[index]} out of 10, ${value} ratings`}>
            {content}
          </div>
        );
      })}
    </div>
  );
}

function FilmRows({ rows }: { rows: { film: Film; rating: number | null; watches?: number }[] }) {
  return (
    <div className="fx-stat-films">
      {rows.map(({ film, rating, watches }) => (
        <Link key={film.id} to={titlePath(film.id, film.kind)}>
          <Poster film={film} />
          <strong>{film.title}</strong>
          <span className={rating ? 'fx-score' : ''}>{rating ? rating + '/10' : watches + ' watches'}</span>
        </Link>
      ))}
    </div>
  );
}

function Breakdown({
  title,
  rows,
  people = false,
}: {
  title: string;
  rows: AnnualStats['genres'];
  people?: boolean;
}) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <section className="fx-stat-group">
      <h3>{title}</h3>
      {!rows.length && <p className="fx-muted">Not enough logged data yet.</p>}
      {rows.map((row, i) => (
        <div className="fx-stat-line" key={row.name + i}>
          {people && row.id ? <Link to={personPath(row.id)}>{row.name}</Link> : <span>{row.name}</span>}
          <strong>
            {row.average !== null ? row.average.toFixed(1) + '/10 · ' + row.count + ' ratings' : row.count}
          </strong>
          <progress aria-label={row.name} max={row.average !== null ? 10 : max} value={row.average ?? row.count} />
        </div>
      ))}
    </section>
  );
}

type Milestones = ReturnType<typeof ownerMilestones>;
function Achievement({ row }: { row: Milestones['items'][number] }) {
  return (
    <div className="fx-achievement">
      {row.earned ? <Trophy size={21} /> : <Award size={21} />}
      <div>
        <strong>{row.title}</strong>
        <p>{row.description}</p>
        {row.earned ? (
          <small>Earned {row.earnedAt && diaryDateLabel(row.earnedAt)}</small>
        ) : (
          <>
            <progress aria-label={row.title} max={row.target || 1} value={row.progress} />
            <small>
              {row.progress} of {row.target}
            </small>
          </>
        )}
      </div>
    </div>
  );
}
function MilestoneView({ data, retry }: { data: Milestones; retry: () => void }) {
  const [open, setOpen] = useState(false),
    [group, setGroup] = useState(''),
    [filter, setFilter] = useState('All');
  const rows = (filter === 'Earned' ? data.earned : filter === 'Up next' ? data.next : data.items).filter(
    (r) => !group || r.group === group,
  );
  return (
    <section className="fx-stat-group">
      <div className="fx-month-bar">
        <h3>Milestones</h3>
        <button className="fx-text-button" onClick={() => setOpen(true)}>
          View all milestones <ArrowRight size={16} />
        </button>
      </div>
      {data.earned[0] && <Achievement row={data.earned[0]} />}
      {data.next[0] && <Achievement row={data.next[0]} />}
      {data.pending && (
        <button className="fx-text-button" onClick={retry}>
          Refresh collection progress
        </button>
      )}
      {open && (
        <Sheet title="Milestones" onClose={() => setOpen(false)}>
          <p className="fx-muted">{data.earned.length} earned · Earned milestones are visible to friends</p>
          <div className="fx-stat-controls">
            <select aria-label="Milestone status" value={filter} onChange={(e) => setFilter(e.target.value)}>
              {['All', 'Earned', 'Up next'].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
            <select aria-label="Milestone category" value={group} onChange={(e) => setGroup(e.target.value)}>
              <option value="">All categories</option>
              {[...new Set(data.items.map((r) => r.group))].map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          </div>
          {rows.map((row) => (
            <Achievement key={row.id} row={row} />
          ))}
          {!rows.length && <p>No milestones here yet.</p>}
        </Sheet>
      )}
    </section>
  );
}

function Wrapped({ data, profile, close }: { data: AnnualStats; profile: UserProfile; close: () => void }) {
  const featured = [...new Map([...data.top, ...data.repeats].map((r) => [r.film.id, r.film])).values()].slice(
    0,
    4,
  );
  return (
    <Sheet wide title={data.year + ' Wrapped'} onClose={close}>
      <div className="fx-wrapped">
        <div>
          <Avatar person={profile} />{' '}
          <span>
            {'@'}
            {profile.username}
          </span>
        </div>
        <div className="fx-rank-grid">
          {featured.map((f) => (
            <Link key={f.id} to={titlePath(f.id, f.kind)} aria-label={f.title}>
              <Poster film={f} />
            </Link>
          ))}
        </div>
        <h2>
          {data.watches} {data.watches === 1 ? 'watch' : 'watches'}
        </h2>
        <p>
          {data.unique} unique films · {runtime(data.minutes)} estimated time
        </p>
      </div>
      {data.top[0] && (
        <>
          <h3>Your standout</h3>
          <FilmRows rows={data.top.slice(0, 1)} />
        </>
      )}
      {data.repeats[0] && (
        <>
          <h3>Most watched again</h3>
          <FilmRows rows={data.repeats.slice(0, 1)} />
        </>
      )}
      {data.genres[0] && <Breakdown title="Top genres" rows={data.genres} />}
      {data.directors[0] && <Breakdown title="Top directors" people rows={data.directors} />}
      {!data.watches && <p>Log a film to start this year’s Wrapped.</p>}
    </Sheet>
  );
}

export function ProfileStats({
  profile,
  openDiary,
}: {
  profile: UserProfile;
  openDiary: (month: string) => void;
}) {
  const { api, user } = useSession();
  const now = new Date(),
    currentYear = now.getUTCFullYear();
  const [year, setYear] = useState(currentYear),
    [wrapped, setWrapped] = useState(false),
    [allRatings, setAllRatings] = useState(false);
  const key = 'stats:' + user!.id;
  const annual = useLoad(key + ':' + year, (s) => statsFor(api, user!, s).annual(year || currentYear));
  const lifetime = useLoad(key + ':lifetime', (s) => statsFor(api, user!, s).lifetime());
  const milestones = useLoad(key + ':milestones', (s) => statsFor(api, user!, s).milestones());
  const data = annual.data,
    insight = data?.insights,
    all = lifetime.data;
  const firstYear = Math.min(
    Number(profile.createdAt.slice(0, 4)) || currentYear,
    ...(all?.years.map(([y]) => y) ?? []),
    currentYear,
  );
  const years = Array.from({ length: currentYear - Math.max(1900, firstYear) + 1 }, (_, i) => currentYear - i);
  const label = tasteLabel(profile.genres);
  const peak = data?.months.indexOf(Math.max(...data.months));
  const length = year === currentYear ? now.getUTCMonth() + 1 : 12;
  return (
    <div className="fx-profile-stats">
      <div className="fx-month-bar">
        <h2>Film watching</h2>
        <div className="fx-stat-controls">
          <select aria-label="Stats year" value={year} onChange={(e) => setYear(Number(e.target.value))}>
            <option value={0}>All time</option>
            {years.map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
          {!!year && data && (
            <button className="fx-button" onClick={() => setWrapped(true)}>
              <Sparkles size={16} />
              {year} Wrapped
            </button>
          )}
        </div>
      </div>
      <div className="fx-stats-columns">
        <div>
          {annual.error && <ErrorState message={annual.error} retry={annual.retry} />}
          {annual.loading && <p role="status">Loading your stats…</p>}
          {data && year !== 0 && (
            <>
              <Metrics
                items={[
                  ['Watches', data.watches],
                  ['Unique films', data.unique],
                  ['Estimated time', runtime(data.minutes)],
                ]}
              />
              {insight && year === currentYear && (
                <button className="fx-stat-month" onClick={() => openDiary(now.toISOString().slice(0, 7))}>
                  <CalendarDays size={19} />
                  <span>
                    This month{' '}
                    <strong>
                      {insight.monthFilms} films · {insight.monthEpisodes} episodes
                    </strong>
                  </span>
                  <ArrowRight size={18} />
                </button>
              )}
              <section className="fx-stat-group">
                <h3>Monthly watches</h3>
                <Chart
                  values={data.months.slice(0, length)}
                  labels={monthNames}
                  open={(index) => openDiary(`${year}-${String(index + 1).padStart(2, '0')}`)}
                />
                {!!data.watches && peak !== undefined && (
                  <p className="fx-muted">
                    Most active in {monthNames[peak]} · {data.months[peak]} watches
                  </p>
                )}
              </section>
              {insight && (
                <section className="fx-stat-group">
                  <h3>Your viewing · {year}</h3>
                  <Metrics
                    items={[
                      ['Episodes', insight.episodes],
                      ['Shows', insight.shows],
                      ['Watch plans', insight.plans],
                    ]}
                  />
                  <div className="fx-month-bar">
                    <span>{insight.first} first watches</span>
                    <span>{insight.rewatches} rewatches</span>
                  </div>
                  <progress
                    aria-label="First watches"
                    value={insight.first}
                    max={insight.first + insight.rewatches || 1}
                  />
                  <Link className="fx-text-button" to="/app/plans">
                    View Watch Plans <ArrowRight size={16} />
                  </Link>
                </section>
              )}
              {!!data.top.length && (
                <section className="fx-stat-group">
                  <h3>Highest rated · {year}</h3>
                  <FilmRows rows={data.top} />
                </section>
              )}
              {!!data.repeats.length && (
                <section className="fx-stat-group">
                  <h3>Most watched again</h3>
                  <FilmRows rows={data.repeats} />
                </section>
              )}
              <Breakdown title={'Top genres · ' + year} rows={data.genres} />
              <Breakdown title={'Top directors · ' + year} people rows={data.directors} />
              {insight && (
                <>
                  <Breakdown title="Films by decade" rows={insight.decades} />
                  <Breakdown title="Original languages explored" rows={insight.languages} />
                </>
              )}
              {wrapped && <Wrapped profile={profile} data={data} close={() => setWrapped(false)} />}
            </>
          )}
          {!year && all && (
            <>
              <Metrics
                items={[
                  ['Films watched', profile.stats?.films ?? all.movies.length],
                  ['Total runtime', runtime(all.minutes)],
                  ['Avg rating', all.average?.toFixed(1) ?? '–'],
                ]}
              />
              <section className="fx-stat-group">
                <h3>Films by year</h3>
                <p className="fx-muted">
                  Based on the dates in your watched library. Choose a year for individual watches.
                </p>
                {all.years.map(([y, n]) => (
                  <button
                    className="fx-stat-month"
                    key={y}
                    onClick={() => setYear(y)}
                    disabled={!years.includes(y)}
                  >
                    {y}
                    <strong>{n} films</strong>
                    <ArrowRight size={15} />
                  </button>
                ))}
                <Link className="fx-text-button" to="/app/watchlist?view=watched">
                  Watch history <ArrowRight size={16} />
                </Link>
              </section>
            </>
          )}
        </div>
        <div>
          {milestones.loading && <p role="status">Loading milestones…</p>}
          {milestones.error && <ErrorState message={milestones.error} retry={milestones.retry} />}
          {milestones.data && <MilestoneView data={milestones.data} retry={milestones.retry} />}
          {lifetime.error && <ErrorState message={lifetime.error} retry={lifetime.retry} />}
          {lifetime.loading && <p role="status">Loading your ratings…</p>}
          {all && (
            <section className="fx-stat-group">
              <div className="fx-month-bar">
                <h3>Your ratings · All time</h3>
                {!!all.ratings.length && (
                  <button className="fx-text-button" onClick={() => setAllRatings(true)}>
                    See all {all.ratings.length}
                  </button>
                )}
              </div>
              <Metrics
                items={[
                  ['Film ratings', all.ratings.length],
                  ['Average', all.average?.toFixed(1) ?? '–'],
                  ['Reviews', profile.stats?.reviews ?? '–'],
                ]}
              />
              {insight && (
                <Chart
                  values={insight.distribution}
                  labels={Array.from({ length: 10 }, (_, i) => String(i + 1))}
                />
              )}
              <FilmRows rows={all.ratings.slice(0, 3)} />
              {allRatings && (
                <Sheet title="Film ratings" onClose={() => setAllRatings(false)}>
                  <FilmRows rows={all.ratings} />
                </Sheet>
              )}
            </section>
          )}
          {label && (
            <section className="fx-stat-group">
              <h3>Your taste</h3>
              <strong>{label}</strong>
              <p className="fx-muted">{profile.genres.join(' · ')}</p>
            </section>
          )}
          {insight && <Breakdown title="Highest-rated genres · All time" rows={insight.rated} />}
        </div>
      </div>
    </div>
  );
}
