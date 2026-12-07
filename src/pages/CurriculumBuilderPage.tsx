import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, closestCorners, useDraggable, useSensor, useSensors,
} from '@dnd-kit/core';
import type { DragEndEvent, DragStartEvent } from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { useAuth } from '../contexts/AuthContext';
import api from '../services/api';
import type { QuizSummary } from '../services/api';
import { curriculumApi, apiError, localToday } from '../services/curriculumApi';
import type {
  CohortCurriculumSummary, ItemKind, ModuleInstance, ModuleSummary, RawWeek, ScheduleItem, TrainerCurriculum,
} from '../services/curriculumApi';
import BuilderWeek, { BuilderItemBody } from '../components/curriculum/BuilderWeek';
import ItemEditor from '../components/curriculum/ItemEditor';
import CurriculumSettings from '../components/curriculum/CurriculumSettings';
import CurriculumProgress from '../components/curriculum/CurriculumProgress';
import Roadmap from '../components/curriculum/Roadmap';
import { ChevronLeftIcon, ChevronRightIcon, SearchIcon } from '../components/ui/Icons';
import {
  KIND_META, WEEKDAY_SHORT, addDays, atLocalTime, buildFrame, fmtDay, fmtRange, moduleBands, newId, weekdayOf,
} from '../components/curriculum/curriculumUtils';
import type { Settings } from '../components/curriculum/curriculumUtils';
import '../components/curriculum/Curriculum.css';

// ═════════════════════════════════════════════════════════════════════════════
// Schedule helpers (pure)
// ═════════════════════════════════════════════════════════════════════════════

function toRawWeeks(doc: TrainerCurriculum): RawWeek[] {
  return doc.draft.weeks.map(w => ({
    week_no: w.week_no, title: w.title, goal: w.goal,
    days: w.days.filter(d => d.items.length > 0).map(d => ({ weekday: d.weekday, items: d.items })),
  }));
}

function toInstances(doc: TrainerCurriculum): ModuleInstance[] {
  return doc.draft.module_instances.map(m => ({
    instance_id: m.instance_id, title: m.title, color: m.color,
    library_module_id: m.library_module_id ?? null, library_version: m.library_version ?? null,
  }));
}

function locate(weeks: RawWeek[], id: string) {
  for (const w of weeks) for (const d of w.days) {
    const index = d.items.findIndex(i => i.id === id);
    if (index >= 0) return { weekNo: w.week_no, weekday: d.weekday, index, item: d.items[index] };
  }
  return null;
}

function dayItems(weeks: RawWeek[], weekNo: number, weekday: number): ScheduleItem[] {
  let w = weeks.find(x => x.week_no === weekNo);
  if (!w) { w = { week_no: weekNo, title: '', goal: '', days: [] }; weeks.push(w); }
  let d = w.days.find(x => x.weekday === weekday);
  if (!d) { d = { weekday, items: [] }; w.days.push(d); w.days.sort((a, b) => a.weekday - b.weekday); }
  return d.items;
}

function prune(weeks: RawWeek[]): RawWeek[] {
  return weeks.map(w => ({ ...w, days: w.days.filter(d => d.items.length > 0) }));
}

function slotDate(settings: Settings, weekNo: number, weekday: number): string {
  return addDays(settings.start_date, -weekdayOf(settings.start_date) + 7 * (weekNo - 1) + weekday);
}

function defaultItem(kind: ItemKind, date: string): ScheduleItem {
  const id = newId();
  switch (kind) {
    case 'learning': return { id, kind, title: 'New topic', subtopics: [{ id: newId(), title: '', resources: [] }] };
    case 'assessment': return { id, kind, title: 'Assessment', opens_at: atLocalTime(date, 9), closes_at: atLocalTime(date, 18) };
    case 'project': return { id, kind, title: 'Project', description: '', due_at: atLocalTime(addDays(date, 7), 23, 59), resources: [] };
    case 'interview': return { id, kind, title: '1:1 Interviews', description: '' };
    default: return { id, kind: 'other', title: 'Activity', description: '', resources: [] };
  }
}

function localProblems(weeks: RawWeek[]): string[] {
  const out: string[] = [];
  for (const w of weeks) for (const d of w.days) for (const it of d.items) {
    if (!it.title.trim()) out.push(`Week ${w.week_no} ${WEEKDAY_SHORT[d.weekday]}: an item has no title`);
    if (it.kind === 'learning' && it.subtopics.some(s => !s.title.trim())) out.push(`Week ${w.week_no} ${WEEKDAY_SHORT[d.weekday]}: “${it.title}” has an empty subtopic`);
    if (it.kind === 'assessment' && it.opens_at && it.closes_at && it.closes_at <= it.opens_at) out.push(`“${it.title}” closes before it opens`);
  }
  return out;
}

// ═════════════════════════════════════════════════════════════════════════════
// Palette (drag sources)
// ═════════════════════════════════════════════════════════════════════════════

const PaletteSource: React.FC<{ id: string; data: Record<string, unknown>; color: string; children: React.ReactNode }> = ({ id, data, color, children }) => {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id, data });
  return (
    <div ref={setNodeRef} className="cb-source" style={{ ['--item-color' as string]: color, opacity: isDragging ? 0.4 : 1 }} {...attributes} {...listeners}>
      {children}
    </div>
  );
};

// ═════════════════════════════════════════════════════════════════════════════
// Cohort picker & setup
// ═════════════════════════════════════════════════════════════════════════════

const CohortPicker: React.FC<{ onPick: (slug: string) => void }> = ({ onPick }) => {
  const [cohorts, setCohorts] = useState<CohortCurriculumSummary[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    curriculumApi.listCohorts().then(setCohorts).catch(e => setError(apiError(e, 'Could not load cohorts.')));
  }, []);
  const mine = cohorts?.filter(c => c.can_edit) ?? [];
  const others = cohorts?.filter(c => !c.can_edit) ?? [];
  const card = (c: CohortCurriculumSummary) => (
    <button key={c.slug} className="cb-cohort" onClick={() => onPick(c.slug)}>
      <div className="cb-cohort__name">{c.icon} {c.name}</div>
      {c.curriculum ? (
        <div className="cur-row">
          <span className={`badge ${c.curriculum.status === 'published' ? 'badge-success' : 'badge-warning'}`}>
            {c.curriculum.status === 'published' ? 'Published' : 'Draft'}
          </span>
          {c.curriculum.status === 'published' && c.curriculum.has_unpublished_changes && <span className="badge badge-warning">Unpublished changes</span>}
          <span className="cur-small">{c.curriculum.num_weeks} weeks from {fmtDay(c.curriculum.start_date, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
        </div>
      ) : <span className="cur-small">{c.can_edit ? 'No curriculum yet: start one' : 'No curriculum'}</span>}
    </button>
  );
  return (
    <div className="page-content">
      <div className="cur-hero">
        <div className="page-header" style={{ marginBottom: 0 }}>
          <h1>Curriculum Builder</h1>
          <p>Plan each cohort week by week. Publishing makes it visible to every learner in the cohort.</p>
        </div>
        <Link to="/curriculum/library" className="btn btn-secondary">Module Library</Link>
      </div>
      {error && <div className="cur-error">{error}</div>}
      {!cohorts && !error && <div className="cur-panel cur-empty">Loading cohorts…</div>}
      {cohorts && (
        <>
          <h3 className="cb-section-title" style={{ marginBottom: 10 }}>Your cohorts</h3>
          {mine.length === 0 ? <div className="cur-small" style={{ marginBottom: 20 }}>You are not a trainer of any cohort yet. Cohorts you create in LP Admin, or are added to, appear here.</div>
            : <div className="cb-cohorts" style={{ marginBottom: 28 }}>{mine.map(card)}</div>}
          {others.length > 0 && (
            <>
              <h3 className="cb-section-title" style={{ marginBottom: 10 }}>Other cohorts (view only)</h3>
              <div className="cb-cohorts">{others.map(card)}</div>
            </>
          )}
        </>
      )}
    </div>
  );
};

const Setup: React.FC<{ cohort: CohortCurriculumSummary; sources: CohortCurriculumSummary[]; onCreated: (d: TrainerCurriculum) => void }> = ({ cohort, sources, onCreated }) => {
  const nextMonday = (() => { const t = localToday(); return addDays(t, (7 - weekdayOf(t)) % 7 || 7); })();
  const [start, setStart] = useState(nextMonday);
  const [weeks, setWeeks] = useState(cohort.duration_weeks ?? 12);
  const [from, setFrom] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const create = async () => {
    setBusy(true);
    setError('');
    try {
      onCreated(from
        ? await curriculumApi.cloneCurriculum(cohort.slug, from, start)
        : await curriculumApi.createCurriculum(cohort.slug, { start_date: start, num_weeks: weeks, working_days: [0, 1, 2, 3, 4] }));
    } catch (e) {
      setError(apiError(e, 'Could not create the curriculum.'));
    } finally {
      setBusy(false);
    }
  };

  if (!cohort.can_edit) return <div className="cur-panel cur-empty">This cohort has no curriculum yet, and only its trainers can create one.</div>;

  return (
    <div className="cur-panel" style={{ maxWidth: 560, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <h2 style={{ fontSize: 18 }}>Start the curriculum for {cohort.name}</h2>
      <div className="cur-grid-2">
        <div className="cur-field">
          <label>Start date</label>
          <input type="date" className="cur-input" value={start} onChange={e => setStart(e.target.value)} />
        </div>
        {!from && (
          <div className="cur-field">
            <label>Weeks</label>
            <input type="number" min={1} max={104} className="cur-input" value={weeks} onChange={e => setWeeks(Number(e.target.value) || 1)} />
          </div>
        )}
      </div>
      <div className="cur-field">
        <label>Start from</label>
        <select className="cur-select" value={from} onChange={e => setFrom(e.target.value)}>
          <option value="">An empty curriculum (Mon–Fri)</option>
          {sources.map(s => <option key={s.slug} value={s.slug}>Copy of {s.name} ({s.curriculum?.num_weeks} weeks)</option>)}
        </select>
        {from && <span className="cur-small">Weeks, days and topics are copied and moved to the new start date. Quiz links, quiz windows, due dates and holidays are cleared.</span>}
      </div>
      <span className="cur-small">You can change working days, holidays and the number of weeks later in Settings.</span>
      {error && <div className="cur-error">{error}</div>}
      <button className="btn btn-primary" style={{ alignSelf: 'flex-start' }} onClick={create} disabled={busy || !start}>
        {busy ? 'Creating…' : 'Create curriculum'}
      </button>
    </div>
  );
};

// ═════════════════════════════════════════════════════════════════════════════
// Builder
// ═════════════════════════════════════════════════════════════════════════════

type Tab = 'build' | 'overview' | 'progress';

const Builder: React.FC<{ slug: string; onBack: () => void }> = ({ slug, onBack }) => {
  const { user } = useAuth();
  const [cohorts, setCohorts] = useState<CohortCurriculumSummary[]>([]);
  const [doc, setDoc] = useState<TrainerCurriculum | null>(null);
  const [missing, setMissing] = useState(false);
  const [loading, setLoading] = useState(true);

  // local, editable draft
  const [title, setTitle] = useState('');
  const [settings, setSettings] = useState<Settings>({ start_date: localToday(), working_days: [0, 1, 2, 3, 4], holidays: [] });
  const [weeks, setWeeks] = useState<RawWeek[]>([]);
  const [instances, setInstances] = useState<ModuleInstance[]>([]);
  const [dirty, setDirty] = useState(false);

  const [tab, setTab] = useState<Tab>('build');
  const [weekNo, setWeekNo] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [notice, setNotice] = useState('');

  const [library, setLibrary] = useState<ModuleSummary[]>([]);
  const [libQuery, setLibQuery] = useState('');
  const [quizzes, setQuizzes] = useState<QuizSummary[]>([]);
  const [saveMenu, setSaveMenu] = useState<string | null>(null);
  const [dragging, setDragging] = useState<{ type: string; label: string; color: string; item?: ScheduleItem } | null>(null);

  const canEdit = !!doc?.can_edit;
  const today = localToday();

  const applyServer = useCallback((d: TrainerCurriculum, keepWeek = true) => {
    setDoc(d);
    setTitle(d.draft.title);
    setSettings({ start_date: d.draft.start_date, working_days: d.draft.working_days, holidays: d.draft.holidays });
    setWeeks(toRawWeeks(d));
    setInstances(toInstances(d));
    setDirty(false);
    setConflict(false);
    setWarnings(d.warnings ?? []);
    if (!keepWeek) {
      const last = d.draft.weeks[d.draft.weeks.length - 1]?.week_no ?? 1;
      setWeekNo(Math.min(Math.max(d.draft.current_week, 1), last));
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [list, d] = await Promise.all([
        curriculumApi.listCohorts(),
        curriculumApi.getCurriculum(slug).catch(e => { if (e?.response?.status === 404) return null; throw e; }),
      ]);
      setCohorts(list);
      if (d) { applyServer(d, false); setMissing(false); } else setMissing(true);
    } catch (e) {
      setError(apiError(e, 'Could not load the curriculum.'));
    } finally {
      setLoading(false);
    }
  }, [slug, applyServer]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    api.tests.listQuizzes(slug).then(setQuizzes).catch(() => setQuizzes([]));
  }, [slug]);

  useEffect(() => {
    if (!canEdit) return;
    const t = setTimeout(() => {
      curriculumApi.listModules({ q: libQuery || undefined }).then(setLibrary).catch(() => setLibrary([]));
    }, 250);
    return () => clearTimeout(t);
  }, [libQuery, canEdit]);

  // Warn before leaving with unsaved changes
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(''), 3500);
    return () => clearTimeout(t);
  }, [notice]);

  // ── edits ──
  const edit = (fn: (w: RawWeek[]) => RawWeek[]) => { setWeeks(w => fn(structuredClone(w))); setDirty(true); };

  const updateItem = (next: ScheduleItem) => edit(ws => {
    const loc = locate(ws, next.id);
    if (loc) dayItems(ws, loc.weekNo, loc.weekday)[loc.index] = next;
    return ws;
  });

  const removeItem = (id: string) => {
    edit(ws => {
      const loc = locate(ws, id);
      if (loc) dayItems(ws, loc.weekNo, loc.weekday).splice(loc.index, 1);
      return prune(ws);
    });
    setSelectedId(null);
  };

  const moveItem = (id: string, toWeek: number, toWeekday: number, toIndex = Number.MAX_SAFE_INTEGER) => edit(ws => {
    const loc = locate(ws, id);
    if (!loc) return ws;
    const [it] = dayItems(ws, loc.weekNo, loc.weekday).splice(loc.index, 1);
    const target = dayItems(ws, toWeek, toWeekday);
    target.splice(Math.min(toIndex, target.length), 0, it);
    return prune(ws);
  });

  const addItem = (weekday: number, kind: ItemKind, index = Number.MAX_SAFE_INTEGER) => {
    const item = defaultItem(kind, slotDate(settings, weekNo, weekday));
    edit(ws => {
      const target = dayItems(ws, weekNo, weekday);
      target.splice(Math.min(index, target.length), 0, item);
      return ws;
    });
    setSelectedId(item.id);
  };

  const duplicateItem = (id: string) => {
    const loc = locate(weeks, id);
    if (!loc) return;
    const copy = structuredClone(loc.item);
    copy.id = newId();
    if (copy.kind === 'learning') copy.subtopics = copy.subtopics.map(s => ({ ...s, id: newId() }));
    if (copy.kind === 'assessment') copy.quiz_id = null;
    edit(ws => { dayItems(ws, loc.weekNo, loc.weekday).splice(loc.index + 1, 0, copy); return ws; });
    setSelectedId(copy.id);
  };

  const setWeekMeta = (patch: Partial<Pick<RawWeek, 'title' | 'goal'>>) => edit(ws => {
    const w = ws.find(x => x.week_no === weekNo);
    if (w) Object.assign(w, patch);
    return ws;
  });

  const removeInstance = (inst: ModuleInstance) => {
    if (!window.confirm(`Remove “${inst.title}” and all of its topics from this curriculum?`)) return;
    edit(ws => prune(ws.map(w => ({ ...w, days: w.days.map(d => ({ ...d, items: d.items.filter(i => !(i.kind === 'learning' && i.instance_id === inst.instance_id)) })) }))));
    setInstances(is => is.filter(i => i.instance_id !== inst.instance_id));
  };

  const applySettings = (t: string, s: Settings, numWeeks: number): string | null => {
    const removedDays = settings.working_days.filter(d => !s.working_days.includes(d));
    const blocked = weeks.flatMap(w => w.days.filter(d => removedDays.includes(d.weekday) && d.items.length).map(() => w.week_no));
    if (blocked.length) return `Move the items on ${removedDays.map(d => WEEKDAY_SHORT[d]).join(', ')} (week ${[...new Set(blocked)].join(', ')}) before removing that working day.`;
    const dropped = weeks.filter(w => w.week_no > numWeeks && w.days.some(d => d.items.length));
    if (dropped.length) return `Weeks ${dropped.map(w => w.week_no).join(', ')} still have items. Move or delete them first.`;
    setTitle(t);
    setSettings(s);
    edit(ws => {
      const kept = ws.filter(w => w.week_no <= numWeeks);
      for (let n = kept.length + 1; n <= numWeeks; n++) kept.push({ week_no: n, title: '', goal: '', days: [] });
      return kept;
    });
    if (weekNo > numWeeks) setWeekNo(numWeeks);
    return null;
  };

  // ── server actions ──
  const fail = (e: unknown, fallback: string) => {
    const status = (e as { response?: { status?: number } })?.response?.status;
    if (status === 409) setConflict(true);
    setError(apiError(e, fallback));
  };

  const save = async (): Promise<TrainerCurriculum | null> => {
    if (!doc) return null;
    const problems = localProblems(weeks);
    if (problems.length) { setError(problems.slice(0, 3).join(' · ')); return null; }
    setBusy('save');
    setError('');
    try {
      const d = await curriculumApi.saveDraft(slug, {
        version: doc.version, title, start_date: settings.start_date, working_days: settings.working_days,
        holidays: settings.holidays, module_instances: instances, weeks,
      });
      applyServer(d);
      return d;
    } catch (e) {
      fail(e, 'Could not save.');
      return null;
    } finally {
      setBusy(null);
    }
  };

  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); if (canEdit) saveRef.current(); }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [canEdit]);

  const ensureSaved = async (): Promise<number | null> => {
    if (!doc) return null;
    if (!dirty) return doc.version;
    const d = await save();
    return d ? d.version : null;
  };

  const placeModule = async (module: ModuleSummary, weekday: number) => {
    const version = await ensureSaved();
    if (version === null) return;
    setBusy('insert');
    setError('');
    try {
      const d = await curriculumApi.insertModule(slug, { version, module_id: module.id, week_no: weekNo, weekday });
      applyServer(d);
      setNotice(`Placed “${module.title}” v${module.latest_version} from ${WEEKDAY_SHORT[weekday]}, week ${weekNo}`);
    } catch (e) {
      fail(e, 'Could not place the module.');
    } finally {
      setBusy(null);
    }
  };

  const publish = async () => {
    if (!window.confirm('Publish this curriculum? Every learner in the cohort will see it, and linked quizzes get their time windows.')) return;
    const version = await ensureSaved();
    if (version === null) return;
    setBusy('publish');
    setError('');
    try {
      applyServer(await curriculumApi.publish(slug, version));
      setNotice('Published. Learners now see this version.');
    } catch (e) {
      fail(e, 'Could not publish.');
    } finally {
      setBusy(null);
    }
  };

  const saveInstance = async (inst: ModuleInstance, asVersion: boolean) => {
    setSaveMenu(null);
    if (await ensureSaved() === null) return;
    setBusy('library');
    try {
      const res = await curriculumApi.saveInstanceToLibrary(slug, inst.instance_id,
        asVersion && inst.library_module_id ? { module_id: inst.library_module_id, change_note: `Updated from ${doc?.cohort_name ?? slug}` } : { title: inst.title });
      setNotice(`Saved to library: “${res.module.title}” v${res.version.version}`);
      curriculumApi.listModules({ q: libQuery || undefined }).then(setLibrary).catch(() => undefined);
    } catch (e) {
      fail(e, 'Could not save to the library.');
    } finally {
      setBusy(null);
    }
  };

  const deleteCurriculum = async () => {
    if (!window.confirm('Delete this curriculum, including every learner\'s progress and project submissions? This cannot be undone.')) return;
    try {
      await curriculumApi.deleteCurriculum(slug);
      onBack();
    } catch (e) {
      fail(e, 'Could not delete the curriculum.');
    }
  };

  // ── derived ──
  const frame = useMemo(() => buildFrame(settings, weeks, today), [settings, weeks, today]);
  const bands = useMemo(() => moduleBands(frame, instances), [frame, instances]);
  const week = frame.find(w => w.week_no === weekNo) ?? frame[0];
  const selected = selectedId ? locate(weeks, selectedId) : null;
  const quizTitles = useMemo(() => Object.fromEntries(quizzes.map(q => [q.quiz_id, q.title])), [quizzes]);
  const linkedQuizIds = useMemo(() => new Set(weeks.flatMap(w => w.days.flatMap(d => d.items))
    .filter(i => i.kind === 'assessment' && i.quiz_id).map(i => (i as { quiz_id: string }).quiz_id)), [weeks]);
  const myModuleIds = new Set(library.filter(m => m.owner_id === user?._id).map(m => m.id));

  // ── drag & drop ──
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragStart = (e: DragStartEvent) => {
    const a = e.active.data.current as { type: string; kind?: ItemKind; module?: ModuleSummary } | undefined;
    if (a?.type === 'item') {
      const loc = locate(weeks, String(e.active.id));
      if (loc) setDragging({ type: 'item', label: loc.item.title, color: KIND_META[loc.item.kind].color, item: loc.item });
    } else if (a?.type === 'new' && a.kind) setDragging({ type: 'new', label: KIND_META[a.kind].label, color: KIND_META[a.kind].color });
    else if (a?.type === 'lib' && a.module) setDragging({ type: 'lib', label: a.module.title, color: a.module.color });
  };

  const onDragEnd = (e: DragEndEvent) => {
    setDragging(null);
    const { active, over } = e;
    const a = active.data.current as { type: string; kind?: ItemKind; module?: ModuleSummary } | undefined;
    const o = over?.data.current as { type: string; weekday: number } | undefined;
    if (!over || !o || !a) return;
    const weekday = o.weekday;
    let index = Number.MAX_SAFE_INTEGER;
    if (o.type === 'item') {
      const loc = locate(weeks, String(over.id));
      if (loc) index = loc.index;
    }
    if (a.type === 'item') {
      if (active.id !== over.id) moveItem(String(active.id), weekNo, weekday, index);
    } else if (a.type === 'new' && a.kind) {
      addItem(weekday, a.kind, index);
    } else if (a.type === 'lib' && a.module) {
      placeModule(a.module, weekday);
    }
  };

  // ── render ──
  if (loading) return <div className="page-content"><div className="cur-panel cur-empty">Loading…</div></div>;

  const cohort = cohorts.find(c => c.slug === slug);
  const back = <button className="btn btn-ghost btn-sm" onClick={() => { if (!dirty || window.confirm('Discard unsaved changes?')) onBack(); }}><ChevronLeftIcon size={13} /> Cohorts</button>;

  if (missing) {
    return (
      <div className="page-content">
        {back}
        <div className="page-header" style={{ marginTop: 10 }}><h1>{cohort?.name ?? slug}</h1></div>
        {cohort ? (
          <Setup cohort={cohort} sources={cohorts.filter(c => c.curriculum && c.slug !== slug)} onCreated={d => { applyServer(d, false); setMissing(false); }} />
        ) : <div className="cur-error">Cohort not found.</div>}
      </div>
    );
  }

  if (!doc || !week) {
    return <div className="page-content">{back}<div className="cur-error" style={{ marginTop: 12 }}>{error || 'Could not load the curriculum.'}</div></div>;
  }

  const lastWeek = frame[frame.length - 1]?.week_no ?? 1;
  const filteredLibrary = library;

  return (
    <div className="page-content" style={{ maxWidth: 1600 }}>
      {back}
      <div className="cb-toolbar" style={{ marginTop: 10 }}>
        <div className="cb-toolbar__left">
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 800 }}>{title || doc.cohort_name}</h1>
            <div className="cur-row cur-small">
              <span>{doc.cohort_name}</span>·
              <span>{frame.length} weeks from {fmtDay(settings.start_date, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
            </div>
          </div>
          <span className={`badge ${doc.status === 'published' ? 'badge-success' : 'badge-warning'}`}>{doc.status === 'published' ? 'Published' : 'Draft'}</span>
          {doc.status === 'published' && (doc.has_unpublished_changes || dirty) && <span className="badge badge-warning">Unpublished changes</span>}
          {!canEdit && <span className="badge badge-muted">View only</span>}
        </div>
        <div className="cur-row">
          <div className="cur-tabs">
            <button className={`cur-tab ${tab === 'build' ? 'cur-tab--active' : ''}`} onClick={() => setTab('build')}>Weeks</button>
            <button className={`cur-tab ${tab === 'overview' ? 'cur-tab--active' : ''}`} onClick={() => setTab('overview')}>Overview</button>
            {canEdit && <button className={`cur-tab ${tab === 'progress' ? 'cur-tab--active' : ''}`} onClick={() => setTab('progress')}>Progress</button>}
          </div>
          <button className="btn btn-ghost btn-sm" onClick={() => setShowSettings(true)}>Settings</button>
          {canEdit && (
            <>
              <button className="btn btn-secondary btn-sm" onClick={save} disabled={!dirty || busy !== null}>
                {busy === 'save' ? 'Saving…' : dirty ? 'Save draft' : 'Saved'}
              </button>
              <button className="btn btn-primary btn-sm" onClick={publish}
                disabled={busy !== null || (doc.status === 'published' && !doc.has_unpublished_changes && !dirty)}>
                {busy === 'publish' ? 'Publishing…' : 'Publish'}
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="cur-error cur-row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
          <span>{error}</span>
          {conflict && <button className="btn btn-secondary btn-sm" onClick={() => { if (!dirty || window.confirm('Reload and lose your unsaved changes?')) load(); }}>Reload</button>}
        </div>
      )}
      {warnings.length > 0 && <div className="cur-warning" style={{ marginBottom: 12 }}>{warnings.join(' · ')}</div>}
      {notice && <div className="cur-warning" style={{ marginBottom: 12, color: 'var(--color-success)', borderColor: 'rgba(34,211,160,0.3)', background: 'rgba(34,211,160,0.06)' }}>{notice}</div>}

      {tab === 'progress' ? (
        doc.status === 'published' ? <CurriculumProgress slug={slug} /> : <div className="cur-panel cur-empty">Publish the curriculum to start tracking learner progress.</div>
      ) : tab === 'overview' ? (
        <Roadmap weeks={frame} bands={bands} currentWeek={week ? doc.draft.current_week : 0} onOpenWeek={n => { setWeekNo(n); setTab('build'); }} />
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setDragging(null)}>
          <div className={canEdit ? 'cb-layout' : ''}>
            {canEdit && (
              <aside className="cb-side">
                <div className="cur-panel" style={{ padding: 14 }}>
                  <div className="cb-section-title"><span>Activities</span></div>
                  <div className="cb-palette">
                    {(['learning', 'assessment', 'project', 'interview', 'other'] as ItemKind[]).map(k => (
                      <PaletteSource key={k} id={`new:${k}`} data={{ type: 'new', kind: k }} color={KIND_META[k].color}>
                        <span className="cb-source__title">{KIND_META[k].label}</span>
                        <span className="cb-source__meta">drag</span>
                      </PaletteSource>
                    ))}
                  </div>
                </div>

                <div className="cur-panel" style={{ padding: 14 }}>
                  <div className="cb-section-title">
                    <span>Module library</span>
                    <Link to="/curriculum/library" className="cur-small" style={{ color: 'var(--color-primary-light)', textTransform: 'none', letterSpacing: 0 }}>Manage</Link>
                  </div>
                  <div style={{ position: 'relative', marginBottom: 8 }}>
                    <span style={{ position: 'absolute', left: 9, top: 9, color: 'var(--color-text-muted)' }}><SearchIcon size={12} /></span>
                    <input className="cur-input" style={{ paddingLeft: 26 }} placeholder="Search" value={libQuery} onChange={e => setLibQuery(e.target.value)} />
                  </div>
                  <div className="cb-palette">
                    {filteredLibrary.length === 0 && <span className="cur-small">No modules found.</span>}
                    {filteredLibrary.map(m => (
                      <PaletteSource key={m.id} id={`lib:${m.id}`} data={{ type: 'lib', module: m }} color={m.color}>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div className="cb-source__title">{m.title}</div>
                          <div className="cb-source__meta">v{m.latest_version} · {m.span_days} days · {m.topic_count} topics</div>
                        </div>
                      </PaletteSource>
                    ))}
                  </div>
                  <p className="cur-small" style={{ marginTop: 8 }}>Drop a module on a day. It fills the following teaching days according to its day plan, skipping holidays.</p>
                </div>

                <div className="cur-panel" style={{ padding: 14 }}>
                  <div className="cb-section-title"><span>Placed modules</span></div>
                  {bands.length === 0 && <span className="cur-small">None yet.</span>}
                  <div className="cb-palette">
                    {bands.map(b => (
                      <div key={b.instance_id} className="cb-source" style={{ ['--item-color' as string]: b.color, cursor: 'default', flexDirection: 'column', alignItems: 'stretch' }}>
                        <div className="cur-row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
                          <span className="cb-source__title" style={{ cursor: b.first_week ? 'pointer' : 'default' }} onClick={() => b.first_week && setWeekNo(b.first_week)}>{b.title}</span>
                          <button className="cur-icon-btn cur-icon-btn--danger" onClick={() => removeInstance(b)} aria-label={`Remove ${b.title}`}>×</button>
                        </div>
                        <span className="cb-source__meta">
                          {b.first_date && b.last_date ? `W${b.first_week}–W${b.last_week} · ${fmtRange(b.first_date, b.last_date)}` : 'No topics scheduled'}
                          {b.library_version ? ` · from v${b.library_version}` : ''}
                        </span>
                        {saveMenu === b.instance_id ? (
                          <div className="cb-addmenu" style={{ marginTop: 6 }}>
                            {b.library_module_id && myModuleIds.has(b.library_module_id) && (
                              <button onClick={() => saveInstance(b, true)}>New version of original</button>
                            )}
                            <button onClick={() => saveInstance(b, false)}>New library module</button>
                            <button onClick={() => setSaveMenu(null)}>Cancel</button>
                          </div>
                        ) : (
                          <button className="cb-add" style={{ marginTop: 6 }} disabled={busy !== null} onClick={() => setSaveMenu(b.instance_id)}>Save to library</button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </aside>
            )}

            <div style={{ minWidth: 0 }}>
              <div className="cur-weekchips">
                {frame.map(w => (
                  <button key={w.week_no}
                    className={`cur-weekchip ${w.week_no === weekNo ? 'cur-weekchip--active' : ''} ${w.week_no === doc.draft.current_week ? 'cur-weekchip--current' : ''}`}
                    title={`${fmtRange(w.start_date, w.end_date)}${w.title ? ` · ${w.title}` : ''}`}
                    onClick={() => setWeekNo(w.week_no)}>
                    W{w.week_no}
                  </button>
                ))}
              </div>

              <div className="cur-weeknav">
                <button className="cur-icon-btn" disabled={weekNo <= 1} onClick={() => setWeekNo(weekNo - 1)} aria-label="Previous week"><ChevronLeftIcon size={16} /></button>
                <div>
                  <div className="cur-weeknav__title">Week {week.week_no}</div>
                  <div className="cur-weeknav__dates">{fmtRange(week.start_date, week.end_date)}</div>
                </div>
                <button className="cur-icon-btn" disabled={weekNo >= lastWeek} onClick={() => setWeekNo(weekNo + 1)} aria-label="Next week"><ChevronRightIcon size={16} /></button>
                {busy === 'insert' && <span className="cur-small">Placing module…</span>}
              </div>

              {canEdit ? (
                <div className="cb-weekhead">
                  <input className="cur-input" placeholder="Week title (e.g. Python foundations)" value={week.title} onChange={e => setWeekMeta({ title: e.target.value })} />
                  <input className="cur-input" placeholder="Goal for the week: what learners should be able to do by Friday" value={week.goal} onChange={e => setWeekMeta({ goal: e.target.value })} />
                </div>
              ) : (
                <>
                  {week.title && <div className="cur-weeknav__title" style={{ fontSize: 15, marginBottom: 6 }}>{week.title}</div>}
                  {week.goal && <div className="cur-goal">{week.goal}</div>}
                </>
              )}

              <BuilderWeek
                week={week}
                instances={instances}
                selectedId={selectedId}
                readOnly={!canEdit}
                quizTitles={quizTitles}
                onOpen={setSelectedId}
                onAdd={(wd, k) => addItem(wd, k)}
              />
            </div>
          </div>

          <DragOverlay dropAnimation={null}>
            {dragging && (dragging.item ? (
              <div className="cur-item cur-item--overlay" style={{ ['--item-color' as string]: dragging.color }}>
                <BuilderItemBody item={dragging.item} instances={instances} />
              </div>
            ) : (
              <div className="cb-source cb-source--overlay" style={{ ['--item-color' as string]: dragging.color }}>
                <span className="cb-source__title">{dragging.label}</span>
              </div>
            ))}
          </DragOverlay>
        </DndContext>
      )}

      {selected && (
        <ItemEditor
          item={selected.item}
          date={slotDate(settings, selected.weekNo, selected.weekday)}
          weekNo={selected.weekNo}
          weekNos={frame.map(w => w.week_no)}
          workingDays={settings.working_days}
          instances={instances}
          quizzes={quizzes}
          linkedQuizIds={linkedQuizIds}
          readOnly={!canEdit}
          onChange={updateItem}
          onDelete={() => removeItem(selected.item.id)}
          onDuplicate={() => duplicateItem(selected.item.id)}
          onMove={(w, d) => { moveItem(selected.item.id, w, d); setWeekNo(w); }}
          onClose={() => setSelectedId(null)}
        />
      )}

      {showSettings && (
        <CurriculumSettings
          slug={slug}
          canEdit={canEdit}
          title={title}
          settings={settings}
          weeks={weeks.length ? weeks : frame.map(w => ({ week_no: w.week_no, title: w.title, goal: w.goal, days: [] }))}
          onApply={applySettings}
          onDelete={deleteCurriculum}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
};

// ═════════════════════════════════════════════════════════════════════════════

const CurriculumBuilderPage: React.FC = () => {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const slug = params.get('cohort');

  if (user?.role !== 'trainer') {
    return <div className="page-content"><div className="cur-panel cur-empty">Only trainers can use the Curriculum Builder.</div></div>;
  }
  if (!slug) return <CohortPicker onPick={s => setParams({ cohort: s })} />;
  return <Builder key={slug} slug={slug} onBack={() => setParams({})} />;
};

export default CurriculumBuilderPage;
