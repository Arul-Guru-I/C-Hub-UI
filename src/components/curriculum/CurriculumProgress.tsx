import React, { useEffect, useState } from 'react';
import { curriculumApi, apiError } from '../../services/curriculumApi';
import type { CohortProgress } from '../../services/curriculumApi';
import { GithubIcon } from '../ui/Icons';

function heat(p: number): string {
  if (p >= 90) return 'var(--color-success)';
  if (p >= 60) return '#7dd3a8';
  if (p >= 30) return 'var(--color-warning)';
  if (p > 0) return '#f6a26b';
  return 'var(--color-surface-3)';
}

/** Per-learner completion of the published curriculum. */
const CurriculumProgress: React.FC<{ slug: string }> = ({ slug }) => {
  const [data, setData] = useState<CohortProgress | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    curriculumApi.getProgress(slug)
      .then(d => { setData(d); setError(''); })
      .catch(e => setError(apiError(e, 'Could not load progress.')))
      .finally(() => setLoading(false));
  }, [slug]);

  if (loading) return <div className="cur-panel cur-empty">Loading progress…</div>;
  if (error || !data) return <div className="cur-panel cur-empty">{error}</div>;
  if (data.learners.length === 0) return <div className="cur-panel cur-empty">No learners in this cohort yet.</div>;

  const weekNos = Object.keys(data.learners[0].weeks).map(Number).sort((a, b) => a - b);

  return (
    <div className="cur-panel" style={{ padding: 0 }}>
      <div className="cb-table-wrap">
        <table className="cb-table">
          <thead>
            <tr>
              <th>Learner</th>
              <th>Subtopics</th>
              {weekNos.map(w => <th key={w} style={{ textAlign: 'center' }}>W{w}</th>)}
              {data.assessments.map(a => <th key={a.item_id} title={a.title}>Quiz: {a.title.length > 14 ? `${a.title.slice(0, 14)}…` : a.title}</th>)}
              {data.projects.map(p => <th key={p.item_id} title={p.title}>Project: {p.title.length > 14 ? `${p.title.slice(0, 14)}…` : p.title}</th>)}
            </tr>
          </thead>
          <tbody>
            {data.learners.map(l => (
              <tr key={l.user_id}>
                <td><div style={{ fontWeight: 600 }}>{l.name}</div><div className="cur-small">{l.email}</div></td>
                <td>
                  <div style={{ fontWeight: 700 }}>{l.percent}%</div>
                  <div className="cur-small">{l.subtopics_done}/{l.subtopics_total}</div>
                </td>
                {weekNos.map(w => {
                  const c = l.weeks[String(w)];
                  const p = c && c.total ? Math.round((100 * c.done) / c.total) : 0;
                  return (
                    <td key={w} style={{ textAlign: 'center' }}>
                      {c && c.total ? <span className="cb-heat" style={{ background: heat(p) }} title={`${c.done}/${c.total}`}>{p}</span> : <span className="cur-small">–</span>}
                    </td>
                  );
                })}
                {data.assessments.map(a => {
                  const s = l.assessments[a.item_id];
                  return <td key={a.item_id}>{s == null ? <span className="cur-small">–</span> : <strong>{s}%</strong>}</td>;
                })}
                {data.projects.map(p => {
                  const s = l.projects[p.item_id];
                  return (
                    <td key={p.item_id}>
                      {s ? (
                        <a href={s.repo_url} target="_blank" rel="noreferrer" style={{ color: 'var(--color-primary-light)', display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                          <GithubIcon size={12} /> {s.repo_url.replace('https://github.com/', '')}
                        </a>
                      ) : <span className="cur-small">Not submitted</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default CurriculumProgress;
