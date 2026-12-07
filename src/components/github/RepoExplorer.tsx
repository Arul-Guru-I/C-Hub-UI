import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import api from '../../services/api';
import type {
  GithubOrgsResponse, GithubRepo, GithubPRItem, OwnerAnalytics, RepoAnalytics, WeeklyCount,
} from '../../services/api';
import { ChevronRightIcon, RefreshIcon } from '../ui/Icons';
import './RepoExplorer.css';

// ── helpers ──────────────────────────────────────────────────────────────────

const SERIES = 'var(--color-primary-light)';

const langColor: Record<string, string> = {
  JavaScript: '#f7df1e', TypeScript: '#3178c6', Python: '#3572a5',
  Java: '#b07219', 'C++': '#f34b7d', Go: '#00add8', Rust: '#dea584',
  HTML: '#e34c26', CSS: '#563d7c', Shell: '#89e051',
};

function timeAgo(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (d <= 0) return 'today';
  if (d === 1) return 'yesterday';
  if (d < 30) return `${d}d ago`;
  const m = Math.floor(d / 30);
  return m < 12 ? `${m}mo ago` : `${Math.floor(m / 12)}y ago`;
}

const fmt = (n: number | null | undefined) => (n == null ? '—' : n.toLocaleString());

function errorDetail(err: unknown, fallback: string): string {
  const d = (err as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  return typeof d === 'string' ? d : fallback;
}

const weekLabel = (iso: string) =>
  new Date(iso + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

const scoreColor = (s: number) =>
  s >= 75 ? 'var(--color-success)' : s >= 50 ? 'var(--color-warning)' : 'var(--color-danger)';

// ── small building blocks ────────────────────────────────────────────────────

const Stat: React.FC<{ label: string; value: React.ReactNode; hint?: string }> = ({ label, value, hint }) => (
  <div className="rx-stat">
    <span className="rx-stat__value">{value}</span>
    <span className="rx-stat__label">{label}</span>
    {hint && <span className="rx-stat__hint">{hint}</span>}
  </div>
);

const Panel: React.FC<{ title: string; note?: string; children: React.ReactNode; className?: string }> = ({ title, note, children, className }) => (
  <section className={`rx-panel card ${className ?? ''}`}>
    <header className="rx-panel__head">
      <h3>{title}</h3>
      {note && <span className="rx-panel__note">{note}</span>}
    </header>
    {children}
  </section>
);

const tooltipStyle = {
  background: 'var(--color-surface-2)',
  border: '1px solid var(--color-border)',
  borderRadius: 8,
  fontSize: 12,
  color: 'var(--color-text-primary)',
};

const WeeklyBars: React.FC<{ data: WeeklyCount[]; unit: string }> = ({ data, unit }) => {
  const rows = data.map(w => ({ week: weekLabel(w.week_start), count: w.count }));
  const total = data.reduce((s, w) => s + w.count, 0);
  if (total === 0) return <div className="rx-empty">No {unit} in the last 12 weeks.</div>;
  return (
    <div style={{ height: 200 }} role="img" aria-label={`${total} ${unit} over the last 12 weeks`}>
      <ResponsiveContainer>
        <BarChart data={rows} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" />
          <XAxis dataKey="week" stroke="var(--color-text-muted)" fontSize={11} tickLine={false} axisLine={false} interval={1} />
          <YAxis stroke="var(--color-text-muted)" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
          <Tooltip
            cursor={{ fill: 'var(--color-surface-3)' }}
            contentStyle={tooltipStyle}
            labelFormatter={l => `Week of ${l}`}
            formatter={(v) => [v, unit]}
          />
          <Bar dataKey="count" fill={SERIES} radius={[4, 4, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

/** Horizontal magnitude bars as plain HTML — one hue, value labels in text ink. */
const HBarList: React.FC<{ rows: { label: string; value: number; display: string; dot?: string }[] }> = ({ rows }) => {
  const max = Math.max(1, ...rows.map(r => r.value));
  return (
    <ul className="rx-hbars">
      {rows.map(r => (
        <li key={r.label} className="rx-hbar" title={`${r.label}: ${r.display}`}>
          <span className="rx-hbar__label">
            {r.dot && <span className="rx-dot" style={{ background: r.dot }} />}
            {r.label}
          </span>
          <span className="rx-hbar__track"><span className="rx-hbar__fill" style={{ width: `${(r.value / max) * 100}%` }} /></span>
          <span className="rx-hbar__value">{r.display}</span>
        </li>
      ))}
    </ul>
  );
};

const PRList: React.FC<{ prs: GithubPRItem[]; showRepo?: boolean }> = ({ prs, showRepo }) => {
  if (prs.length === 0) return <div className="rx-empty">No pull requests yet.</div>;
  return (
    <ul className="rx-list">
      {prs.map(pr => (
        <li key={`${pr.repo ?? ''}#${pr.number}`} className="rx-list__row">
          <span className={`rx-state rx-state--${pr.state}`}>{pr.state}</span>
          <a className="rx-list__main" href={pr.html_url} target="_blank" rel="noopener noreferrer">
            <span className="rx-list__title">{pr.title}</span>
            <span className="rx-list__sub">
              {showRepo && pr.repo ? `${pr.repo.split('/')[1]} ` : ''}#{pr.number} · {pr.author ?? 'unknown'} · updated {timeAgo(pr.updated_at)}
            </span>
          </a>
          {pr.ai_score != null && (
            <span className="rx-score" style={{ color: scoreColor(pr.ai_score) }} title="CHub AI review score">
              {pr.ai_score}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
};

// ── Org / account view ───────────────────────────────────────────────────────

type RepoSort = 'pushed' | 'name' | 'stars' | 'issues';

const OwnerView: React.FC<{
  owner: string;
  personal: boolean;
  avatarUrl?: string | null;
  description?: string | null;
  onOpenRepo: (repo: string) => void;
}> = ({ owner, personal, avatarUrl, description, onOpenRepo }) => {
  const [data, setData] = useState<OwnerAnalytics | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('');
  const [sort, setSort] = useState<RepoSort>('pushed');

  const fetchData = useCallback((refresh: boolean) => {
    api.github.getOwnerAnalytics(owner, personal, refresh)
      .then(d => { setData(d); setError(''); })
      .catch(err => setError(errorDetail(err, 'Could not load analytics.')))
      .finally(() => setLoading(false));
  }, [owner, personal]);

  useEffect(() => { fetchData(false); }, [fetchData]);

  const load = (refresh: boolean) => { setLoading(true); setError(''); fetchData(refresh); };

  const repos = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const list = (data?.repos ?? []).filter(r =>
      !q || r.name.toLowerCase().includes(q) || r.description?.toLowerCase().includes(q) || r.language?.toLowerCase().includes(q));
    const by: Record<RepoSort, (a: GithubRepo, b: GithubRepo) => number> = {
      pushed: (a, b) => (b.pushed_at ?? '').localeCompare(a.pushed_at ?? ''),
      name: (a, b) => a.name.localeCompare(b.name),
      stars: (a, b) => b.stargazers_count - a.stargazers_count,
      issues: (a, b) => b.open_issues_count - a.open_issues_count,
    };
    return [...list].sort(by[sort]);
  }, [data, filter, sort]);

  // Top 7 languages, the rest folded into "Other"
  const langRows = useMemo(() => {
    const langs = data?.languages ?? [];
    const top = langs.filter(l => l.language !== 'Other').slice(0, 7);
    const rest = data ? data.totals.repos - top.reduce((s, l) => s + l.repos, 0) : 0;
    const rows: { label: string; value: number; display: string; dot?: string }[] =
      top.map(l => ({ label: l.language, value: l.repos, display: `${l.repos}`, dot: langColor[l.language] }));
    if (rest > 0) rows.push({ label: 'Other / none', value: rest, display: `${rest}`, dot: undefined });
    return rows;
  }, [data]);

  return (
    <div className="rx-view">
      <div className="rx-head">
        {avatarUrl
          ? <img src={avatarUrl} alt="" className="rx-head__avatar" />
          : <span className="rx-head__avatar rx-head__avatar--ph">{owner.charAt(0).toUpperCase()}</span>}
        <div className="rx-head__text">
          <h2>{owner}</h2>
          <p>{personal ? 'Personal account' : description || 'Organisation'}</p>
        </div>
        <div className="rx-head__actions">
          <a className="btn btn-ghost btn-sm" href={`https://github.com/${owner}`} target="_blank" rel="noopener noreferrer">Open on GitHub</a>
          <button className="btn btn-ghost btn-sm" onClick={() => load(true)} disabled={loading} aria-label="Refresh analytics">
            <RefreshIcon size={13} /> {loading ? 'Loading…' : 'Refresh'}
          </button>
        </div>
      </div>

      {error && <div className="gh-error card">{error}</div>}
      {loading && !data && <div className="rx-loading">Crunching {owner}'s numbers…</div>}

      {data && (
        <>
          <div className="rx-stats">
            <Stat label="Repositories" value={fmt(data.totals.repos)} hint={`${data.totals.public} public · ${data.totals.private} private`} />
            <Stat label="Active (30 days)" value={fmt(data.totals.active_repos_30d)} hint="repos with a push" />
            <Stat label="Open PRs" value={fmt(data.pull_requests.open)} />
            <Stat label="Merged PRs (30 days)" value={fmt(data.pull_requests.merged_30d)} />
            <Stat label="Open issues" value={fmt(data.totals.open_issues)} hint="includes PRs" />
            <Stat
              label="AI review avg"
              value={data.ai_reviews.average_score != null ? `${data.ai_reviews.average_score}` : '—'}
              hint={`${data.ai_reviews.reviewed_prs} PRs reviewed by CHub`}
            />
          </div>

          <div className="rx-grid">
            <Panel
              title="PRs opened per week"
              note={`${fmt(data.pull_requests.opened_12w)} in 12 weeks${data.pull_requests.weekly_truncated ? ' · chart shows latest 100' : ''}`}
            >
              <WeeklyBars data={data.pull_requests.weekly_opened} unit="PRs opened" />
            </Panel>
            <Panel title="Repositories by language">
              {langRows.length ? <HBarList rows={langRows} /> : <div className="rx-empty">No repositories.</div>}
            </Panel>
            <Panel title="Top PR authors" note="last 12 weeks">
              {data.pull_requests.top_authors.length === 0 ? <div className="rx-empty">No PRs in the last 12 weeks.</div> : (
                <ul className="rx-people">
                  {data.pull_requests.top_authors.map(a => (
                    <li key={a.login}>
                      {a.avatar_url ? <img src={a.avatar_url} alt="" /> : <span className="rx-people__ph" />}
                      <a href={`https://github.com/${a.login}`} target="_blank" rel="noopener noreferrer">{a.login}</a>
                      <span className="rx-people__n">{a.prs} PR{a.prs === 1 ? '' : 's'}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
            <Panel title="Recent pull requests">
              <PRList prs={data.pull_requests.recent} showRepo />
            </Panel>
          </div>

          <section className="rx-repos">
            <div className="rx-repos__bar">
              <h3>Repositories <span className="rx-count">{repos.length}</span></h3>
              <input className="form-input rx-input" placeholder="Filter repos…" value={filter}
                onChange={e => setFilter(e.target.value)} aria-label="Filter repositories" />
              <select className="form-input rx-input rx-input--sm" value={sort}
                onChange={e => setSort(e.target.value as RepoSort)} aria-label="Sort repositories">
                <option value="pushed">Recently pushed</option>
                <option value="name">Name</option>
                <option value="stars">Stars</option>
                <option value="issues">Open issues</option>
              </select>
            </div>
            {repos.length === 0 ? (
              <div className="rx-empty">{filter ? 'No repos match your filter.' : 'No repositories.'}</div>
            ) : (
              <div className="gh-repo-grid">
                {repos.map(r => (
                  <button key={r.id} className="gh-repo-card rx-repo-card" onClick={() => onOpenRepo(r.name)}>
                    <div className="gh-repo-card__top">
                      <span className="gh-repo-card__name">{r.name}</span>
                      <span className={`gh-repo-card__vis ${r.private ? 'gh-repo-card__vis--private' : 'gh-repo-card__vis--public'}`}>
                        {r.private ? 'Private' : 'Public'}
                      </span>
                    </div>
                    {r.description && <p className="gh-repo-card__desc">{r.description}</p>}
                    <div className="gh-repo-card__meta">
                      {r.language && (
                        <span className="gh-repo-card__lang">
                          <span className="gh-repo-card__lang-dot" style={{ background: langColor[r.language] ?? 'var(--color-text-muted)' }} />
                          {r.language}
                        </span>
                      )}
                      {r.stargazers_count > 0 && <span className="gh-repo-card__stat">★ {r.stargazers_count}</span>}
                      {r.open_issues_count > 0 && <span className="gh-repo-card__stat">● {r.open_issues_count} open</span>}
                      {(r.pushed_at || r.updated_at) && (
                        <span className="gh-repo-card__stat gh-repo-card__stat--muted">Pushed {timeAgo(r.pushed_at ?? r.updated_at)}</span>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};

// ── Repo view ────────────────────────────────────────────────────────────────

const RepoView: React.FC<{ owner: string; repo: string; personal: boolean; onBack: () => void }> = ({ owner, repo, personal, onBack }) => {
  const [data, setData] = useState<RepoAnalytics | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback((refresh: boolean) => {
    api.github.getRepoAnalytics(owner, repo, personal, refresh)
      .then(d => { setData(d); setError(''); })
      .catch(err => setError(errorDetail(err, 'Could not load repository analytics.')))
      .finally(() => setLoading(false));
  }, [owner, repo, personal]);

  useEffect(() => { fetchData(false); }, [fetchData]);

  const load = (refresh: boolean) => { setLoading(true); setError(''); fetchData(refresh); };

  const r = data?.repo;
  const totalPRs = data ? (data.pull_requests.open ?? 0) + (data.pull_requests.merged ?? 0) + (data.pull_requests.closed_unmerged ?? 0) : 0;
  const mergeRate = data && totalPRs ? Math.round(((data.pull_requests.merged ?? 0) / totalPRs) * 100) : null;
  const commits12w = data?.weekly_commits?.reduce((s, w) => s + w.count, 0) ?? null;

  return (
    <div className="rx-view">
      <nav className="rx-crumbs" aria-label="Breadcrumb">
        <button onClick={onBack}>{owner}</button>
        <ChevronRightIcon size={12} />
        <span aria-current="page">{repo}</span>
      </nav>

      <div className="rx-head">
        <div className="rx-head__text">
          <h2>{repo}</h2>
          <p>{r?.description || (loading ? '' : 'No description')}</p>
          {r && (
            <div className="rx-tags">
              <span className={`gh-repo-card__vis ${r.private ? 'gh-repo-card__vis--private' : 'gh-repo-card__vis--public'}`}>{r.private ? 'Private' : 'Public'}</span>
              <span className="rx-tag">branch: {r.default_branch}</span>
              {r.created_at && <span className="rx-tag">created {new Date(r.created_at).toLocaleDateString()}</span>}
              {r.topics.map(t => <span key={t} className="rx-tag rx-tag--topic">{t}</span>)}
            </div>
          )}
        </div>
        <div className="rx-head__actions">
          {r && <a className="btn btn-ghost btn-sm" href={r.html_url} target="_blank" rel="noopener noreferrer">Open on GitHub</a>}
          <button className="btn btn-ghost btn-sm" onClick={() => load(true)} disabled={loading} aria-label="Refresh analytics">
            <RefreshIcon size={13} /> {loading ? 'Loading…' : 'Refresh'}
          </button>
        </div>
      </div>

      {error && <div className="gh-error card">{error}</div>}
      {loading && !data && <div className="rx-loading">Loading {repo} analytics…</div>}

      {data && r && (
        <>
          <div className="rx-stats">
            <Stat label="Commits (12 weeks)" value={fmt(commits12w)} hint={data.commit_stats_pending ? 'GitHub is still computing' : undefined} />
            <Stat label="Open PRs" value={fmt(data.pull_requests.open)} />
            <Stat label="Merged PRs" value={fmt(data.pull_requests.merged)} hint={mergeRate != null ? `${mergeRate}% of all PRs` : undefined} />
            <Stat label="Open issues" value={fmt(data.open_issues)} />
            <Stat label="Contributors" value={fmt(data.contributors.length)} hint={data.contributors.length >= 10 ? 'top 10 shown' : undefined} />
            <Stat
              label="AI review avg"
              value={data.ai_reviews.average_score != null ? `${data.ai_reviews.average_score}` : '—'}
              hint={`${data.ai_reviews.reviewed_prs} PRs reviewed by CHub`}
            />
          </div>

          <div className="rx-grid">
            <Panel title="Commits per week" note="last 12 weeks">
              {data.weekly_commits
                ? <WeeklyBars data={data.weekly_commits} unit="commits" />
                : <div className="rx-empty">GitHub is still computing commit stats for this repo. Refresh in a minute.</div>}
            </Panel>
            <Panel title="Languages" note="share of code">
              {data.languages.length === 0 ? <div className="rx-empty">No language data.</div> : (
                <HBarList rows={data.languages.slice(0, 8).map(l => ({
                  label: l.language, value: l.percent, display: `${l.percent}%`, dot: langColor[l.language],
                }))} />
              )}
            </Panel>
            <Panel title="Top contributors" note="by commits">
              {data.contributors.length === 0 ? <div className="rx-empty">No contributors yet.</div> : (
                <HBarList rows={data.contributors.map(c => ({
                  label: c.login, value: c.contributions, display: `${c.contributions}`,
                }))} />
              )}
            </Panel>
            <Panel title="Recent pull requests">
              <PRList prs={data.pull_requests.recent} />
            </Panel>
            <Panel title="Recent commits" className="rx-panel--wide">
              {data.recent_commits.length === 0 ? <div className="rx-empty">No commits.</div> : (
                <ul className="rx-list">
                  {data.recent_commits.map(c => (
                    <li key={c.sha} className="rx-list__row">
                      <code className="rx-sha">{c.sha}</code>
                      <a className="rx-list__main" href={c.html_url} target="_blank" rel="noopener noreferrer">
                        <span className="rx-list__title">{c.message || '(no message)'}</span>
                        <span className="rx-list__sub">{c.author ?? 'unknown'} · {timeAgo(c.date)}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        </>
      )}
    </div>
  );
};

// ── Explorer: org submenu + content ──────────────────────────────────────────

const RepoExplorer: React.FC<{ data: GithubOrgsResponse }> = ({ data }) => {
  const [params, setParams] = useSearchParams();
  const allowed = data.orgs.filter(o => o.is_allowed);

  const owners = useMemo(() => [
    ...allowed.map(o => ({
      login: o.login, personal: false, avatar: o.avatar_url, description: o.description, count: o.repos_count,
    })),
    {
      login: data.personal.login, personal: true, avatar: data.user.avatar_url, description: null as string | null,
      count: data.personal.repos_count,
    },
  ], [allowed, data]);

  // Default to the first org that has repos, else the first entry
  const fallback = owners.find(o => o.count > 0) ?? owners[0];
  const selected = owners.find(o => o.login === params.get('org')) ?? fallback;
  const repo = params.get('repo');

  const go = (org: string, repoName?: string) => {
    const next = new URLSearchParams(params);
    next.set('org', org);
    if (repoName) next.set('repo', repoName); else next.delete('repo');
    setParams(next);
  };

  if (!selected) return <div className="rx-empty">No organisations or repositories available.</div>;

  return (
    <div className="rx-layout">
      <aside className="rx-menu card" aria-label="Organisations">
        <div className="rx-menu__head">Organisations</div>
        <ul>
          {owners.map(o => {
            const active = o.login === selected.login;
            return (
              <li key={`${o.personal}-${o.login}`}>
                <button
                  className={`rx-menu__item${active ? ' rx-menu__item--active' : ''}`}
                  onClick={() => go(o.login)}
                  aria-current={active && !repo ? 'page' : undefined}
                >
                  {o.avatar
                    ? <img src={o.avatar} alt="" className="rx-menu__avatar" />
                    : <span className="rx-menu__avatar rx-menu__avatar--ph">{o.login.charAt(0).toUpperCase()}</span>}
                  <span className="rx-menu__text">
                    <span className="rx-menu__name">{o.login}</span>
                    <span className="rx-menu__sub">{o.personal ? 'Personal · ' : ''}{o.count} repo{o.count === 1 ? '' : 's'}</span>
                  </span>
                </button>
                {active && repo && (
                  <button className="rx-menu__repo rx-menu__repo--active" onClick={() => go(o.login, repo)} aria-current="page">
                    <ChevronRightIcon size={11} /> {repo}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        {data.orgs.length > allowed.length && (
          <div className="rx-menu__foot">{data.orgs.length - allowed.length} org{data.orgs.length - allowed.length === 1 ? '' : 's'} hidden by access settings</div>
        )}
      </aside>

      <div className="rx-content">
        {repo ? (
          <RepoView key={`${selected.login}/${repo}`} owner={selected.login} repo={repo} personal={selected.personal}
            onBack={() => go(selected.login)} />
        ) : (
          <OwnerView key={`${selected.personal}-${selected.login}`} owner={selected.login} personal={selected.personal}
            avatarUrl={selected.avatar} description={selected.description} onOpenRepo={name => go(selected.login, name)} />
        )}
      </div>
    </div>
  );
};

export default RepoExplorer;
