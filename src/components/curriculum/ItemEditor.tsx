import React from 'react';
import { Link } from 'react-router-dom';
import type { QuizSummary } from '../../services/api';
import type { ModuleInstance, Resource, ScheduleItem } from '../../services/curriculumApi';
import { PlusIcon, TrashIcon, XIcon } from '../ui/Icons';
import { KIND_META, WEEKDAY_LONG, fmtDay, fromLocalInput, newId, toLocalInput, fmtDateTime } from './curriculumUtils';

interface Props {
  item: ScheduleItem;
  date: string;
  weekNo: number;
  weekNos: number[];
  workingDays: number[];
  instances: ModuleInstance[];
  quizzes: QuizSummary[];
  linkedQuizIds: Set<string>;
  readOnly: boolean;
  onChange: (next: ScheduleItem) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onMove: (weekNo: number, weekday: number) => void;
  onClose: () => void;
}

const Resources: React.FC<{ value: Resource[]; onChange: (r: Resource[]) => void; readOnly: boolean }> = ({ value, onChange, readOnly }) => (
  <div className="cur-field">
    <label>Links</label>
    <div className="cb-list-edit">
      {value.map((r, i) => (
        <div key={i} className="cb-list-edit__row">
          <input className="cur-input" style={{ maxWidth: 130 }} placeholder="Label" value={r.label} disabled={readOnly}
            onChange={e => onChange(value.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
          <input className="cur-input" placeholder="https://…" value={r.url} disabled={readOnly}
            onChange={e => onChange(value.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} />
          {!readOnly && <button className="cur-icon-btn cur-icon-btn--danger" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label="Remove link"><XIcon size={12} /></button>}
        </div>
      ))}
      {!readOnly && <button className="cb-add" onClick={() => onChange([...value, { label: '', url: '' }])}>+ Link</button>}
    </div>
  </div>
);

const ItemEditor: React.FC<Props> = ({
  item, date, weekNo, weekNos, workingDays, instances, quizzes, linkedQuizIds, readOnly,
  onChange, onDelete, onDuplicate, onMove, onClose,
}) => {
  const set = (patch: Partial<ScheduleItem>) => onChange({ ...item, ...patch } as ScheduleItem);
  const meta = KIND_META[item.kind];
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  const currentWeekday = (weekday + 6) % 7;

  return (
    <>
      <div className="cb-drawer-backdrop" onClick={onClose} />
      <aside className="cb-drawer" role="dialog" aria-label={`Edit ${meta.label}`}>
        <div className="cb-drawer__head">
          <div>
            <div className="cb-drawer__title" style={{ color: meta.color }}>{meta.label}</div>
            <div className="cur-small">Week {weekNo} · {fmtDay(date, { weekday: 'long', day: 'numeric', month: 'short' })}</div>
          </div>
          <button className="cur-icon-btn" onClick={onClose} aria-label="Close"><XIcon size={14} /></button>
        </div>

        <div className="cb-drawer__body">
          <div className="cur-field">
            <label>{item.kind === 'learning' ? 'Topic' : 'Title'}</label>
            <input className="cur-input" value={item.title} disabled={readOnly} onChange={e => set({ title: e.target.value })} />
          </div>

          {item.kind === 'learning' && (
            <>
              <div className="cur-field">
                <label>Module</label>
                <select className="cur-select" value={item.instance_id ?? ''} disabled={readOnly}
                  onChange={e => set({ instance_id: e.target.value || null })}>
                  <option value="">No module (stand-alone topic)</option>
                  {instances.map(m => <option key={m.instance_id} value={m.instance_id}>{m.title}</option>)}
                </select>
              </div>
              <div className="cur-field">
                <label>Subtopics (students tick these off)</label>
                <div className="cb-list-edit">
                  {item.subtopics.map((s, i) => (
                    <div key={s.id} className="cb-list-edit__row">
                      <input className="cur-input" value={s.title} disabled={readOnly} placeholder="Subtopic"
                        onChange={e => set({ subtopics: item.subtopics.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)) })} />
                      {!readOnly && (
                        <button className="cur-icon-btn cur-icon-btn--danger" aria-label="Remove subtopic"
                          onClick={() => set({ subtopics: item.subtopics.filter((_, j) => j !== i) })}><XIcon size={12} /></button>
                      )}
                    </div>
                  ))}
                  {!readOnly && (
                    <button className="cb-add" onClick={() => set({ subtopics: [...item.subtopics, { id: newId(), title: '', resources: [] }] })}>
                      + Subtopic
                    </button>
                  )}
                </div>
                {item.subtopics.length > 0 && <span className="cur-small">Renaming keeps students' ticks; removing a subtopic drops its ticks.</span>}
              </div>
            </>
          )}

          {item.kind === 'assessment' && (
            <>
              <div className="cur-field">
                <label>Linked quiz</label>
                <select className="cur-select" value={item.quiz_id ?? ''} disabled={readOnly}
                  onChange={e => {
                    const q = quizzes.find(x => x.quiz_id === e.target.value);
                    set({ quiz_id: e.target.value || null, ...(q && (item.title === 'Assessment' || !item.title) ? { title: q.title } : {}) });
                  }}>
                  <option value="">Not linked yet</option>
                  {quizzes.map(q => (
                    <option key={q.quiz_id} value={q.quiz_id} disabled={linkedQuizIds.has(q.quiz_id) && q.quiz_id !== item.quiz_id}>
                      {q.title} · {q.num_questions} Qs{linkedQuizIds.has(q.quiz_id) && q.quiz_id !== item.quiz_id ? ' (used elsewhere)' : ''}
                    </option>
                  ))}
                </select>
                <span className="cur-small">
                  Quizzes come from <Link to="/tests" style={{ color: 'var(--color-primary-light)' }}>Tests → Cohort Quizzes</Link> for this cohort.
                  On publish, every learner in the cohort is assigned the quiz and it can only be opened in the window below.
                </span>
              </div>
              <div className="cur-grid-2">
                <div className="cur-field">
                  <label>Opens</label>
                  <input type="datetime-local" className="cur-input" disabled={readOnly} value={toLocalInput(item.opens_at)}
                    onChange={e => set({ opens_at: fromLocalInput(e.target.value) })} />
                </div>
                <div className="cur-field">
                  <label>Closes</label>
                  <input type="datetime-local" className="cur-input" disabled={readOnly} value={toLocalInput(item.closes_at)}
                    onChange={e => set({ closes_at: fromLocalInput(e.target.value) })} />
                </div>
              </div>
              {item.opens_at && item.closes_at && item.closes_at <= item.opens_at && (
                <div className="cur-error">The quiz must close after it opens.</div>
              )}
            </>
          )}

          {item.kind === 'project' && (
            <div className="cur-field">
              <label>Due</label>
              <input type="datetime-local" className="cur-input" disabled={readOnly} value={toLocalInput(item.due_at)}
                onChange={e => set({ due_at: fromLocalInput(e.target.value) })} />
              <span className="cur-small">Students complete the project by submitting a GitHub repository link.{item.due_at ? ` Due ${fmtDateTime(item.due_at)}.` : ''}</span>
            </div>
          )}

          {item.kind !== 'learning' && (
            <div className="cur-field">
              <label>Description</label>
              <textarea className="cur-textarea" rows={4} disabled={readOnly} value={item.description ?? ''}
                onChange={e => set({ description: e.target.value })} />
            </div>
          )}

          {(item.kind === 'project' || item.kind === 'other') && (
            <Resources value={item.resources ?? []} readOnly={readOnly} onChange={r => set({ resources: r })} />
          )}

          <div className="cur-grid-2">
            <div className="cur-field">
              <label>Duration (minutes)</label>
              <input type="number" min={0} className="cur-input" disabled={readOnly} value={item.duration_mins ?? ''}
                onChange={e => set({ duration_mins: e.target.value === '' ? null : Number(e.target.value) })} />
            </div>
          </div>

          <div className="cur-field">
            <label>Trainer notes (visible to students)</label>
            <textarea className="cur-textarea" disabled={readOnly} value={item.notes ?? ''} onChange={e => set({ notes: e.target.value })} />
          </div>

          {!readOnly && (
            <div className="cur-field">
              <label>Move to</label>
              <div className="cur-row" style={{ flexWrap: 'nowrap' }}>
                <select className="cur-select" value={weekNo} onChange={e => onMove(Number(e.target.value), currentWeekday)}>
                  {weekNos.map(n => <option key={n} value={n}>Week {n}</option>)}
                </select>
                <select className="cur-select" value={currentWeekday} onChange={e => onMove(weekNo, Number(e.target.value))}>
                  {workingDays.map(d => <option key={d} value={d}>{WEEKDAY_LONG[d]}</option>)}
                </select>
              </div>
            </div>
          )}
        </div>

        {!readOnly && (
          <div className="cb-drawer__foot">
            <button className="btn btn-ghost btn-sm" style={{ color: 'var(--color-danger)' }} onClick={onDelete}><TrashIcon size={13} /> Delete</button>
            <div className="cur-row">
              <button className="btn btn-secondary btn-sm" onClick={onDuplicate}><PlusIcon size={12} /> Duplicate</button>
              <button className="btn btn-primary btn-sm" onClick={onClose}>Done</button>
            </div>
          </div>
        )}
      </aside>
    </>
  );
};

export default ItemEditor;
