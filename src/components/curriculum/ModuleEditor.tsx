import React, { useMemo, useState } from 'react';
import type { DayPlanDay, LibraryTopic, ModuleContent, Resource } from '../../services/curriculumApi';
import { ArrowUpIcon, PlusIcon, TrashIcon, XIcon } from '../ui/Icons';
import { MODULE_COLORS, newId } from './curriculumUtils';

interface Props {
  initial: ModuleContent;
  isNew: boolean;
  saving: boolean;
  error: string;
  onSave: (content: ModuleContent, changeNote: string) => void;
  onCancel: () => void;
}

const ResourceList: React.FC<{ resources: Resource[]; onChange: (r: Resource[]) => void }> = ({ resources, onChange }) => (
  <div className="cb-list-edit">
    {resources.map((r, i) => (
      <div key={i} className="cb-list-edit__row">
        <input className="cur-input" placeholder="Label" value={r.label} style={{ maxWidth: 140 }}
          onChange={e => onChange(resources.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
        <input className="cur-input" placeholder="https://…" value={r.url}
          onChange={e => onChange(resources.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} />
        <button className="cur-icon-btn cur-icon-btn--danger" onClick={() => onChange(resources.filter((_, j) => j !== i))} aria-label="Remove link"><XIcon size={12} /></button>
      </div>
    ))}
  </div>
);

/** Edit a module's topic tree and its day plan. Saving publishes a new version. */
const ModuleEditor: React.FC<Props> = ({ initial, isNew, saving, error, onSave, onCancel }) => {
  const [m, setM] = useState<ModuleContent>(() => JSON.parse(JSON.stringify(initial)));
  const [tags, setTags] = useState(initial.tags.join(', '));
  const [note, setNote] = useState('');
  const [openLinks, setOpenLinks] = useState<string | null>(null);

  const setTopics = (fn: (t: LibraryTopic[]) => LibraryTopic[]) => setM(prev => ({ ...prev, topics: fn(prev.topics) }));
  const setPlan = (fn: (d: DayPlanDay[]) => DayPlanDay[]) => setM(prev => ({ ...prev, day_plan: fn(prev.day_plan) }));

  const topicById = useMemo(() => new Map(m.topics.map(t => [t.id, t])), [m.topics]);
  const unplanned = m.day_plan.length > 0
    ? m.topics.filter(t => !m.day_plan.some(d => d.entries.some(e => e.topic_id === t.id)))
    : [];

  const moveTopic = (i: number, dir: -1 | 1) => setTopics(ts => {
    const j = i + dir;
    if (j < 0 || j >= ts.length) return ts;
    const next = [...ts];
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  });

  const removeTopic = (id: string) => {
    setTopics(ts => ts.filter(t => t.id !== id));
    setPlan(days => days.map(d => ({ ...d, entries: d.entries.filter(e => e.topic_id !== id) })));
  };

  const removeSubtopic = (topicId: string, subId: string) => {
    setTopics(ts => ts.map(t => (t.id === topicId ? { ...t, subtopics: t.subtopics.filter(s => s.id !== subId) } : t)));
    setPlan(days => days.map(d => ({
      ...d, entries: d.entries.map(e => ({ ...e, subtopic_ids: e.subtopic_ids.filter(s => s !== subId) })),
    })));
  };

  const onePerDay = () => setPlan(() => m.topics.map((t, i) => ({ day: i + 1, entries: [{ topic_id: t.id, subtopic_ids: [] }] })));

  const removeDay = (day: number) => setPlan(days => days.filter(d => d.day !== day).map((d, i) => ({ ...d, day: i + 1 })));

  const valid = m.title.trim() && m.topics.length > 0 && m.topics.every(t => t.title.trim() && t.subtopics.every(s => s.title.trim()));

  const save = () => {
    const content: ModuleContent = {
      ...m,
      title: m.title.trim(),
      tags: tags.split(',').map(t => t.trim()).filter(Boolean),
      topics: m.topics.map(t => ({
        ...t, title: t.title.trim(),
        subtopics: t.subtopics.map(s => ({ ...s, title: s.title.trim(), resources: s.resources.filter(r => r.label.trim() && r.url.trim()) })),
      })),
      day_plan: m.day_plan.filter(d => d.entries.length > 0).map((d, i) => ({ ...d, day: i + 1 })),
    };
    onSave(content, note);
  };

  return (
    <div className="cur-panel" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="cur-row" style={{ justifyContent: 'space-between' }}>
        <h2 style={{ fontSize: 18 }}>{isNew ? 'New module' : `Edit “${initial.title}”`}</h2>
        {!isNew && <span className="cur-small">Saving publishes a new version. Cohorts that already use this module keep their copy.</span>}
      </div>

      <div className="cur-grid-2">
        <div className="cur-field">
          <label>Title</label>
          <input className="cur-input" value={m.title} onChange={e => setM({ ...m, title: e.target.value })} placeholder="e.g. Core Python" />
        </div>
        <div className="cur-field">
          <label>Tags (comma separated)</label>
          <input className="cur-input" value={tags} onChange={e => setTags(e.target.value)} placeholder="python, fundamentals" />
        </div>
      </div>
      <div className="cur-field">
        <label>Description</label>
        <textarea className="cur-textarea" value={m.description} onChange={e => setM({ ...m, description: e.target.value })} />
      </div>
      <div className="cur-field">
        <label>Colour</label>
        <div className="cur-row">
          {MODULE_COLORS.map(c => (
            <button key={c} className={`ml-color ${m.color === c ? 'ml-color--active' : ''}`} style={{ background: c }}
              onClick={() => setM({ ...m, color: c })} aria-label={`Colour ${c}`} />
          ))}
        </div>
      </div>

      {/* Topics */}
      <div>
        <div className="cb-section-title">
          <span>Topics &amp; subtopics</span>
          <button className="btn btn-secondary btn-sm"
            onClick={() => setTopics(ts => [...ts, { id: newId(), title: '', subtopics: [{ id: newId(), title: '', resources: [] }] }])}>
            <PlusIcon size={12} /> Topic
          </button>
        </div>
        <div className="ml-tree">
          {m.topics.length === 0 && <div className="cur-small">Add the topics this module teaches.</div>}
          {m.topics.map((t, i) => (
            <div key={t.id} className="ml-topic">
              <div className="ml-topic__head">
                <span className="cur-small" style={{ width: 20 }}>{i + 1}.</span>
                <input className="cur-input" value={t.title} placeholder="Topic title" style={{ fontWeight: 600 }}
                  onChange={e => setTopics(ts => ts.map(x => (x.id === t.id ? { ...x, title: e.target.value } : x)))} />
                <button className="cur-icon-btn" onClick={() => moveTopic(i, -1)} disabled={i === 0} aria-label="Move up"><ArrowUpIcon size={12} /></button>
                <button className="cur-icon-btn" onClick={() => moveTopic(i, 1)} disabled={i === m.topics.length - 1} aria-label="Move down"
                  style={{ transform: 'rotate(180deg)' }}><ArrowUpIcon size={12} /></button>
                <button className="cur-icon-btn cur-icon-btn--danger" onClick={() => removeTopic(t.id)} aria-label="Delete topic"><TrashIcon size={13} /></button>
              </div>
              <div className="ml-subs">
                {t.subtopics.map(s => (
                  <div key={s.id}>
                    <div className="cb-list-edit__row">
                      <input className="cur-input" value={s.title} placeholder="Subtopic"
                        onChange={e => setTopics(ts => ts.map(x => (x.id === t.id
                          ? { ...x, subtopics: x.subtopics.map(y => (y.id === s.id ? { ...y, title: e.target.value } : y)) } : x)))} />
                      <button className="btn btn-ghost btn-sm" onClick={() => setOpenLinks(openLinks === s.id ? null : s.id)}>
                        Links{s.resources.length ? ` (${s.resources.length})` : ''}
                      </button>
                      <button className="cur-icon-btn cur-icon-btn--danger" onClick={() => removeSubtopic(t.id, s.id)} aria-label="Delete subtopic"><XIcon size={12} /></button>
                    </div>
                    {openLinks === s.id && (
                      <div style={{ margin: '6px 0 6px 12px' }}>
                        <ResourceList resources={s.resources}
                          onChange={r => setTopics(ts => ts.map(x => (x.id === t.id
                            ? { ...x, subtopics: x.subtopics.map(y => (y.id === s.id ? { ...y, resources: r } : y)) } : x)))} />
                        <button className="btn btn-ghost btn-sm" style={{ marginTop: 4 }}
                          onClick={() => setTopics(ts => ts.map(x => (x.id === t.id
                            ? { ...x, subtopics: x.subtopics.map(y => (y.id === s.id ? { ...y, resources: [...y.resources, { label: '', url: '' }] } : y)) } : x)))}>
                          <PlusIcon size={11} /> Link
                        </button>
                      </div>
                    )}
                  </div>
                ))}
                <button className="cb-add" onClick={() => setTopics(ts => ts.map(x => (x.id === t.id
                  ? { ...x, subtopics: [...x.subtopics, { id: newId(), title: '', resources: [] }] } : x)))}>
                  + Subtopic
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Day plan */}
      <div>
        <div className="cb-section-title">
          <span>Day plan {m.day_plan.length > 0 && `· ${m.day_plan.length} days`}</span>
          <div className="cur-row">
            <button className="btn btn-ghost btn-sm" onClick={onePerDay} disabled={m.topics.length === 0}>One topic per day</button>
            <button className="btn btn-secondary btn-sm" onClick={() => setPlan(d => [...d, { day: d.length + 1, entries: [] }])}>
              <PlusIcon size={12} /> Day
            </button>
          </div>
        </div>
        {m.day_plan.length === 0 ? (
          <div className="cur-small">No day plan. When placed in a cohort the module takes one teaching day per topic.</div>
        ) : (
          <div className="ml-dayplan">
            {m.day_plan.map(d => (
              <div key={d.day} className="ml-day">
                <div className="ml-day__head">
                  <span>Day {d.day}</span>
                  <button className="cur-icon-btn cur-icon-btn--danger" onClick={() => removeDay(d.day)} aria-label="Remove day"><TrashIcon size={12} /></button>
                </div>
                {d.entries.map((e, ei) => {
                  const topic = topicById.get(e.topic_id);
                  if (!topic) return null;
                  return (
                    <div key={ei} className="ml-entry">
                      <div className="cur-row" style={{ justifyContent: 'space-between' }}>
                        <strong>{topic.title || 'Untitled topic'}</strong>
                        <button className="cur-icon-btn cur-icon-btn--danger" aria-label="Remove"
                          onClick={() => setPlan(days => days.map(x => (x.day === d.day ? { ...x, entries: x.entries.filter((_, j) => j !== ei) } : x)))}>
                          <XIcon size={11} />
                        </button>
                      </div>
                      {topic.subtopics.length > 1 && (
                        <div className="ml-entry__subs" title="Leave all unticked to include every subtopic">
                          {topic.subtopics.map(s => (
                            <label key={s.id}>
                              <input type="checkbox" checked={e.subtopic_ids.includes(s.id)}
                                onChange={ev => setPlan(days => days.map(x => (x.day !== d.day ? x : {
                                  ...x,
                                  entries: x.entries.map((y, j) => (j !== ei ? y : {
                                    ...y,
                                    subtopic_ids: ev.target.checked ? [...y.subtopic_ids, s.id] : y.subtopic_ids.filter(z => z !== s.id),
                                  })),
                                })))} />
                              {s.title || '…'}
                            </label>
                          ))}
                        </div>
                      )}
                      {topic.subtopics.length > 1 && e.subtopic_ids.length === 0 && <span className="cur-small">All subtopics</span>}
                    </div>
                  );
                })}
                <select className="cur-select" value=""
                  onChange={ev => ev.target.value && setPlan(days => days.map(x => (x.day === d.day
                    ? { ...x, entries: [...x.entries, { topic_id: ev.target.value, subtopic_ids: [] }] } : x)))}>
                  <option value="">+ Add topic…</option>
                  {m.topics.map(t => <option key={t.id} value={t.id}>{t.title || 'Untitled topic'}</option>)}
                </select>
              </div>
            ))}
          </div>
        )}
        {unplanned.length > 0 && (
          <div className="cur-warning" style={{ marginTop: 10 }}>
            Not in the day plan: {unplanned.map(t => t.title || 'Untitled').join(', ')}. They won't be placed with the module.
          </div>
        )}
      </div>

      <div className="cur-field">
        <label>{isNew ? 'Note (optional)' : 'What changed in this version?'}</label>
        <input className="cur-input" value={note} onChange={e => setNote(e.target.value)} placeholder={isNew ? 'Initial version' : 'e.g. Split OOP into two days'} />
      </div>

      {error && <div className="cur-error">{error}</div>}
      <div className="cur-row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn btn-ghost" onClick={onCancel}>Cancel</button>
        <button className="btn btn-primary" onClick={save} disabled={!valid || saving}>
          {saving ? 'Saving…' : isNew ? 'Create module' : 'Publish new version'}
        </button>
      </div>
    </div>
  );
};

export default ModuleEditor;
