import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { ModuleInstance, ScheduleItem, AssessmentStatus } from '../../services/curriculumApi';
import { CheckIcon, ClockIcon, GithubIcon } from '../ui/Icons';
import { KIND_META, fmtDateTime, instanceColor } from './curriculumUtils';

const ASSESSMENT_LABEL: Record<AssessmentStatus, [string, string]> = {
  not_linked:   ['Details coming', 'wait'],
  not_assigned: ['Not assigned', 'wait'],
  upcoming:     ['Not open yet', 'wait'],
  open:         ['Open now', 'open'],
  closed:       ['Missed', 'bad'],
  completed:    ['Completed', 'ok'],
};

interface Props {
  item: ScheduleItem;
  instances: ModuleInstance[];
  onToggle?: (subtopicId: string, done: boolean) => void;
  onSubmitProject?: (itemId: string, repoUrl: string) => Promise<void>;
  readOnly?: boolean;
}

const StudentItemCard: React.FC<Props> = ({ item, instances, onToggle, onSubmitProject, readOnly }) => {
  const navigate = useNavigate();
  const meta = KIND_META[item.kind];
  const color = (item.kind === 'learning' && instanceColor(instances, item.instance_id)) || meta.color;
  const moduleTitle = item.kind === 'learning' && item.instance_id
    ? instances.find(m => m.instance_id === item.instance_id)?.title : undefined;

  const [repo, setRepo] = useState('');
  const [editingRepo, setEditingRepo] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const submit = async () => {
    if (!onSubmitProject || !repo.trim()) return;
    setBusy(true);
    setErr('');
    try {
      await onSubmitProject(item.id, repo.trim());
      setEditingRepo(false);
      setRepo('');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not submit');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`cur-item ${item.completed ? 'cur-item--done' : ''}`} style={{ ['--item-color' as string]: color }}>
      <div className="cur-item__kind">
        <span>{moduleTitle ?? meta.label}</span>
        {item.completed && <CheckIcon size={12} color="var(--color-success)" />}
      </div>
      <div className="cur-item__title">{item.title}</div>

      {item.kind === 'learning' && (
        <div className="cur-item__subs">
          {item.subtopics.map(s => (
            <div key={s.id}>
              <label className="cur-check" style={readOnly ? { cursor: 'default' } : undefined}>
                <input
                  type="checkbox"
                  checked={!!s.completed}
                  disabled={readOnly}
                  onChange={e => onToggle?.(s.id, e.target.checked)}
                />
                <span className="cur-check__box">{s.completed && <CheckIcon size={11} />}</span>
                <span className="cur-check__text">{s.title}</span>
              </label>
              {s.resources?.length > 0 && (
                <div className="cur-resources">
                  {s.resources.map((r, i) => <a key={i} href={r.url} target="_blank" rel="noreferrer">{r.label}</a>)}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {'description' in item && item.description && <div className="cur-item__desc">{item.description}</div>}
      {item.notes && <div className="cur-item__desc">{item.notes}</div>}

      {item.kind === 'assessment' && (
        <>
          <div className="cur-item__meta">
            {item.status && (
              <span className={`cur-status cur-status--${ASSESSMENT_LABEL[item.status][1]}`}>
                {ASSESSMENT_LABEL[item.status][0]}{item.status === 'completed' && item.score != null ? ` · ${item.score}%` : ''}
              </span>
            )}
          </div>
          {(item.opens_at || item.closes_at) && (
            <div className="cur-item__meta">
              <ClockIcon size={11} />
              {item.opens_at && <span>Opens {fmtDateTime(item.opens_at)}</span>}
              {item.closes_at && <span>Closes {fmtDateTime(item.closes_at)}</span>}
            </div>
          )}
          {item.status === 'open' && !readOnly && (
            <div className="cur-item__actions">
              <button className="btn btn-primary btn-sm" onClick={() => navigate('/tests?tab=assigned')}>Open quiz</button>
            </div>
          )}
        </>
      )}

      {item.kind === 'project' && (
        <>
          <div className="cur-item__meta">
            {item.status && (
              <span className={`cur-status cur-status--${item.status === 'submitted' ? 'ok' : item.status === 'overdue' ? 'bad' : 'wait'}`}>
                {item.status === 'submitted' ? (item.submission?.late ? 'Submitted late' : 'Submitted') : item.status === 'overdue' ? 'Overdue' : 'Not submitted'}
              </span>
            )}
            {item.due_at && <span><ClockIcon size={11} /> Due {fmtDateTime(item.due_at)}</span>}
          </div>
          {item.resources && item.resources.length > 0 && (
            <div className="cur-resources" style={{ marginLeft: 0, marginTop: 6 }}>
              {item.resources.map((r, i) => <a key={i} href={r.url} target="_blank" rel="noreferrer">{r.label}</a>)}
            </div>
          )}
          {item.submission && !editingRepo && (
            <div className="cur-item__meta">
              <GithubIcon size={12} />
              <a href={item.submission.repo_url} target="_blank" rel="noreferrer" style={{ color: 'var(--color-primary-light)' }}>
                {item.submission.repo_url.replace('https://github.com/', '')}
              </a>
            </div>
          )}
          {!readOnly && onSubmitProject && (
            (!item.submission || editingRepo) ? (
              <div className="cur-item__actions" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                <input
                  className="cur-input"
                  placeholder="https://github.com/you/repo"
                  value={repo}
                  onChange={e => setRepo(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && submit()}
                />
                <div className="cur-row">
                  <button className="btn btn-primary btn-sm" onClick={submit} disabled={busy || !repo.trim()}>
                    {busy ? 'Submitting…' : item.submission ? 'Resubmit' : 'Submit repo'}
                  </button>
                  {editingRepo && <button className="btn btn-ghost btn-sm" onClick={() => setEditingRepo(false)}>Cancel</button>}
                </div>
                {err && <div className="cur-small" style={{ color: 'var(--color-danger)' }}>{err}</div>}
              </div>
            ) : (
              <div className="cur-item__actions">
                <button className="btn btn-ghost btn-sm" onClick={() => { setRepo(item.submission!.repo_url); setEditingRepo(true); }}>Change repo</button>
              </div>
            )
          )}
        </>
      )}

      {item.duration_mins ? <div className="cur-item__meta"><span>{item.duration_mins} min</span></div> : null}
    </div>
  );
};

export default StudentItemCard;
