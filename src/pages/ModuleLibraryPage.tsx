import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { curriculumApi, apiError } from '../services/curriculumApi';
import type { ModuleContent, ModuleDetail, ModuleSummary, ModuleVersion } from '../services/curriculumApi';
import ModuleEditor from '../components/curriculum/ModuleEditor';
import { EditIcon, PlusIcon, SearchIcon, TrashIcon, LayersIcon } from '../components/ui/Icons';
import { MODULE_COLORS } from '../components/curriculum/curriculumUtils';
import '../components/curriculum/Curriculum.css';

const EMPTY: ModuleContent = { title: '', description: '', color: MODULE_COLORS[0], tags: [], topics: [], day_plan: [] };

const ModuleView: React.FC<{ v: ModuleVersion }> = ({ v }) => {
  const topics = new Map(v.topics.map(t => [t.id, t]));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {v.description && <p className="cur-muted">{v.description}</p>}
      <div>
        <div className="cb-section-title"><span>Topics ({v.topics.length})</span></div>
        <div className="ml-tree">
          {v.topics.map((t, i) => (
            <div key={t.id} className="ml-topic">
              <strong>{i + 1}. {t.title}</strong>
              <div className="ml-subs">
                {t.subtopics.map(s => (
                  <div key={s.id} className="cur-item__sub">
                    {s.title}
                    {s.resources.map((r, j) => <a key={j} href={r.url} target="_blank" rel="noreferrer" style={{ color: 'var(--color-primary-light)', fontSize: 11 }}>{r.label}</a>)}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div>
        <div className="cb-section-title"><span>Day plan · {v.span_days} days</span></div>
        {v.day_plan.length === 0 ? <div className="cur-small">One topic per day.</div> : (
          <div className="ml-dayplan">
            {v.day_plan.map(d => (
              <div key={d.day} className="ml-day">
                <div className="ml-day__head"><span>Day {d.day}</span></div>
                {d.entries.map((e, i) => {
                  const t = topics.get(e.topic_id);
                  const subs = t?.subtopics.filter(s => !e.subtopic_ids.length || e.subtopic_ids.includes(s.id)) ?? [];
                  return (
                    <div key={i} className="ml-entry">
                      <strong>{t?.title}</strong>
                      <span className="cur-small">{subs.map(s => s.title).join(', ')}</span>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

const ModuleLibraryPage: React.FC = () => {
  const { user } = useAuth();
  const [modules, setModules] = useState<ModuleSummary[]>([]);
  const [q, setQ] = useState('');
  const [mine, setMine] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<ModuleDetail | null>(null);
  const [shown, setShown] = useState<ModuleVersion | null>(null);
  const [mode, setMode] = useState<'view' | 'edit' | 'new'>('view');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const loadList = useCallback(() => {
    setLoading(true);
    curriculumApi.listModules({ q: q || undefined, mine })
      .then(setModules)
      .catch(e => setError(apiError(e, 'Could not load the library.')))
      .finally(() => setLoading(false));
  }, [q, mine]);

  useEffect(() => {
    const t = setTimeout(loadList, 250);
    return () => clearTimeout(t);
  }, [loadList]);

  const open = async (id: string) => {
    setSelected(id);
    setMode('view');
    setError('');
    try {
      const d = await curriculumApi.getModule(id);
      setDetail(d);
      setShown(d.latest);
    } catch (e) {
      setError(apiError(e, 'Could not load this module.'));
    }
  };

  const showVersion = async (v: number) => {
    if (!detail) return;
    setShown(v === detail.latest.version ? detail.latest : await curriculumApi.getModuleVersion(detail.module.id, v));
  };

  const isOwner = detail?.module.owner_id === user?._id;

  const save = async (content: ModuleContent, note: string) => {
    setSaving(true);
    setError('');
    try {
      const res = mode === 'new'
        ? await curriculumApi.createModule({ ...content, change_note: note })
        : await curriculumApi.createModuleVersion(detail!.module.id, { ...content, change_note: note });
      loadList();
      await open(res.module.id);
    } catch (e) {
      setError(apiError(e, 'Could not save the module.'));
    } finally {
      setSaving(false);
    }
  };

  const clone = async () => {
    if (!detail || !shown) return;
    const title = window.prompt('Name for your copy', `${shown.title} (copy)`);
    if (title === null) return;
    try {
      const res = await curriculumApi.cloneModule(detail.module.id, shown.version, title || undefined);
      loadList();
      await open(res.module.id);
    } catch (e) {
      setError(apiError(e, 'Could not clone the module.'));
    }
  };

  const archive = async () => {
    if (!detail || !window.confirm(`Archive “${detail.module.title}”? Cohorts that already use it keep their copy.`)) return;
    try {
      await curriculumApi.archiveModule(detail.module.id);
      setSelected(null);
      setDetail(null);
      loadList();
    } catch (e) {
      setError(apiError(e, 'Could not archive the module.'));
    }
  };

  return (
    <div className="page-content">
      <div className="cur-hero">
        <div className="page-header" style={{ marginBottom: 0 }}>
          <h1>Module Library</h1>
          <p>Reusable, versioned module trees. Place them in any cohort from the Curriculum Builder.</p>
        </div>
        <button className="btn btn-primary" onClick={() => { setMode('new'); setSelected(null); setDetail(null); setError(''); }}>
          <PlusIcon size={14} /> New module
        </button>
      </div>

      <div className="ml-layout">
        <div className="cur-panel" style={{ padding: 14 }}>
          <div className="cur-row" style={{ marginBottom: 10, flexWrap: 'nowrap' }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <span style={{ position: 'absolute', left: 9, top: 9, color: 'var(--color-text-muted)' }}><SearchIcon size={13} /></span>
              <input className="cur-input" style={{ paddingLeft: 28 }} placeholder="Search modules" value={q} onChange={e => setQ(e.target.value)} />
            </div>
          </div>
          <div className="cur-tabs" style={{ marginBottom: 12 }}>
            <button className={`cur-tab ${!mine ? 'cur-tab--active' : ''}`} onClick={() => setMine(false)}>All</button>
            <button className={`cur-tab ${mine ? 'cur-tab--active' : ''}`} onClick={() => setMine(true)}>Mine</button>
          </div>
          <div className="ml-list">
            {loading && modules.length === 0 && <div className="cur-small">Loading…</div>}
            {!loading && modules.length === 0 && <div className="cur-small">No modules yet. Create the first one.</div>}
            {modules.map(m => (
              <button key={m.id} className={`ml-card ${selected === m.id ? 'ml-card--active' : ''}`}
                style={{ ['--item-color' as string]: m.color }} onClick={() => open(m.id)}>
                <div className="ml-card__title">{m.title}</div>
                <div className="cur-small">
                  v{m.latest_version} · {m.topic_count ?? 0} topics · {m.span_days ?? 0} days
                </div>
                <div className="cur-small">by {m.owner_id === user?._id ? 'you' : m.owner_name || 'a trainer'}</div>
              </button>
            ))}
          </div>
        </div>

        <div>
          {error && <div className="cur-error" style={{ marginBottom: 12 }}>{error}</div>}
          {mode === 'new' ? (
            <ModuleEditor initial={EMPTY} isNew saving={saving} error="" onSave={save} onCancel={() => setMode('view')} />
          ) : mode === 'edit' && detail ? (
            <ModuleEditor key={detail.latest.version} initial={detail.latest} isNew={false} saving={saving} error="" onSave={save} onCancel={() => setMode('view')} />
          ) : detail && shown ? (
            <div className="cur-panel">
              <div className="cur-row" style={{ justifyContent: 'space-between', marginBottom: 14 }}>
                <div className="cur-row">
                  <span className="cur-roadmap__dot" style={{ background: shown.color, width: 14, height: 14 }} />
                  <h2 style={{ fontSize: 20 }}>{shown.title}</h2>
                  {shown.tags.map(t => <span key={t} className="badge badge-muted">{t}</span>)}
                </div>
                <div className="cur-row">
                  <select className="cur-select" style={{ width: 'auto' }} value={shown.version} onChange={e => showVersion(Number(e.target.value))}>
                    {detail.versions.map(v => (
                      <option key={v.version} value={v.version}>
                        v{v.version}{v.version === detail.latest.version ? ' (latest)' : ''}
                      </option>
                    ))}
                  </select>
                  <button className="btn btn-secondary btn-sm" onClick={clone}>Clone</button>
                  {isOwner && <button className="btn btn-secondary btn-sm" onClick={() => setMode('edit')}><EditIcon size={12} /> Edit</button>}
                  {isOwner && <button className="cur-icon-btn cur-icon-btn--danger" onClick={archive} aria-label="Archive"><TrashIcon size={14} /></button>}
                </div>
              </div>
              <div className="cur-small" style={{ marginBottom: 14 }}>
                Version {shown.version} by {shown.created_by_name || 'a trainer'}
                {shown.change_note && ` · “${shown.change_note}”`}
                {detail.module.cloned_from && ' · cloned from another module'}
                {!isOwner && ' · Only the owner can edit; clone it to make your own version.'}
              </div>
              <ModuleView v={shown} />
            </div>
          ) : (
            <div className="cur-panel cur-empty">
              <LayersIcon size={28} />
              <p style={{ marginTop: 10 }}>Select a module to see its topics, day plan and versions.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ModuleLibraryPage;
