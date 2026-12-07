import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { curriculumApi, apiError } from '../services/curriculumApi';
import type { StudentCurriculum, ScheduleItem, FrameWeek } from '../services/curriculumApi';
import Roadmap from '../components/curriculum/Roadmap';
import WeekBands from '../components/curriculum/WeekBands';
import StudentItemCard from '../components/curriculum/StudentItemCard';
import { ChevronLeftIcon, ChevronRightIcon } from '../components/ui/Icons';
import { KIND_META, WEEKDAY_SHORT, fmtDay, fmtRange, pct } from '../components/curriculum/curriculumUtils';
import '../components/curriculum/Curriculum.css';

type View = 'week' | 'overview';

/** Recompute week / overall progress after a local change (mirrors the server's counting). */
function recount(cur: StudentCurriculum): StudentCurriculum {
  let done = 0, total = 0;
  const inst = new Map<string, [number, number]>();
  const weeks = cur.weeks.map(w => {
    let wd = 0, wt = 0;
    for (const d of w.days) for (const it of d.items) {
      if (it.kind === 'learning') {
        const t = it.subtopics.length, n = it.subtopics.filter(s => s.completed).length;
        wt += t; wd += n;
        if (it.instance_id) {
          const p = inst.get(it.instance_id) ?? [0, 0];
          inst.set(it.instance_id, [p[0] + n, p[1] + t]);
        }
      } else if ((it.kind === 'assessment' && it.quiz_id) || it.kind === 'project') {
        wt += 1; wd += it.completed ? 1 : 0;
      }
    }
    done += wd; total += wt;
    return { ...w, progress: { done: wd, total: wt } };
  });
  return {
    ...cur,
    weeks,
    module_instances: cur.module_instances.map(b => {
      const p = inst.get(b.instance_id) ?? [0, 0];
      return { ...b, progress: { done: p[0], total: p[1] } };
    }),
    progress: { done, total, percent: pct(done, total) },
  };
}

function mapItems(cur: StudentCurriculum, fn: (it: ScheduleItem) => ScheduleItem): StudentCurriculum {
  return {
    ...cur,
    weeks: cur.weeks.map(w => ({ ...w, days: w.days.map(d => ({ ...d, items: d.items.map(fn) })) })),
  };
}

const MyCurriculumPage: React.FC = () => {
  const { user } = useAuth();
  const isTrainer = user?.role === 'trainer';
  const [params, setParams] = useSearchParams();
  const [cur, setCur] = useState<StudentCurriculum | null>(null);
  const [loading, setLoading] = useState(!isTrainer);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const view: View = params.get('view') === 'overview' ? 'overview' : 'week';
  const weekParam = Number(params.get('week')) || 0;

  useEffect(() => {
    if (isTrainer) return;
    curriculumApi.getMine()
      .then(c => { setCur(c); setError(''); })
      .catch(e => setError(apiError(e, 'Could not load your curriculum.')))
      .finally(() => setLoading(false));
  }, [isTrainer]);

  const weekNo = useMemo(() => {
    if (!cur || cur.weeks.length === 0) return 1;
    const wanted = weekParam || cur.current_week;
    const max = cur.weeks[cur.weeks.length - 1].week_no;
    return Math.min(Math.max(wanted, cur.weeks[0].week_no), max);
  }, [cur, weekParam]);

  const week: FrameWeek | undefined = cur?.weeks.find(w => w.week_no === weekNo);

  const go = (next: { view?: View; week?: number }) => {
    const p = new URLSearchParams(params);
    if (next.view) p.set('view', next.view);
    if (next.week) p.set('week', String(next.week));
    setParams(p, { replace: true });
    if (next.view === 'week') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggle = async (subtopicId: string, doneNow: boolean) => {
    if (!cur) return;
    const apply = (val: boolean) => (c: StudentCurriculum) => recount(mapItems(c, it => {
      if (it.kind !== 'learning' || !it.subtopics.some(s => s.id === subtopicId)) return it;
      const subtopics = it.subtopics.map(s => (s.id === subtopicId ? { ...s, completed: val } : s));
      return { ...it, subtopics, completed: subtopics.length > 0 && subtopics.every(s => s.completed) };
    }));
    setCur(c => c && apply(doneNow)(c));
    try {
      if (doneNow) await curriculumApi.tick(subtopicId); else await curriculumApi.untick(subtopicId);
    } catch (e) {
      setCur(c => c && apply(!doneNow)(c));
      setToast(apiError(e, 'Could not save your progress. Try again.'));
    }
  };

  const submitProject = async (itemId: string, repoUrl: string) => {
    try {
      const res = await curriculumApi.submitProject(itemId, repoUrl);
      setCur(c => c && recount(mapItems(c, it => (it.id === itemId && it.kind === 'project'
        ? { ...it, status: 'submitted', completed: true,
            submission: { repo_url: res.repo_url, notes: '', submitted_at: res.submitted_at, late: res.late } }
        : it))));
    } catch (e) {
      throw new Error(apiError(e, 'Could not submit this repository.'));
    }
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  if (isTrainer) {
    return (
      <div className="page-content">
        <div className="page-header"><h1>Curriculum</h1><p>This page shows learners their cohort's published curriculum.</p></div>
        <div className="cur-panel cur-empty">
          Build and publish curricula in the <Link to="/curriculum/builder" style={{ color: 'var(--color-primary-light)' }}>Curriculum Builder</Link>.
        </div>
      </div>
    );
  }

  if (loading) return <div className="page-content"><div className="cur-panel cur-empty">Loading your curriculum…</div></div>;
  if (error || !cur) {
    return (
      <div className="page-content">
        <div className="page-header"><h1>My Curriculum</h1></div>
        <div className="cur-panel cur-empty">{error || 'No curriculum yet.'}</div>
      </div>
    );
  }

  const lastWeek = cur.weeks[cur.weeks.length - 1]?.week_no ?? 0;
  const firstWeek = cur.weeks[0]?.week_no ?? 1;
  const notStarted = cur.current_week < 1;
  const finished = cur.current_week > lastWeek;

  return (
    <div className="page-content">
      <div className="cur-hero">
        <div className="page-header" style={{ marginBottom: 0 }}>
          <h1>{cur.title || 'My Curriculum'}</h1>
          <p>
            {notStarted ? `Starts ${fmtDay(cur.start_date, { weekday: 'long', day: 'numeric', month: 'long' })}`
              : finished ? 'Curriculum complete'
              : `Week ${cur.current_week} of ${lastWeek}`}
            {' · '}{lastWeek} weeks from {fmtDay(cur.start_date, { day: 'numeric', month: 'short', year: 'numeric' })}
          </p>
        </div>
        <div className="cur-hero__stats">
          <div className="cur-stat" style={{ minWidth: 200 }}>
            <div className="cur-stat__value">{cur.progress.percent}%</div>
            <div className="cur-stat__label" style={{ marginBottom: 6 }}>{cur.progress.done} of {cur.progress.total} done</div>
            <div className="cur-progress"><div className="cur-progress__fill" style={{ width: `${cur.progress.percent}%` }} /></div>
          </div>
          {cur.upcoming[0] && (
            <div className="cur-stat" style={{ maxWidth: 260 }}>
              <div className="cur-stat__label">Next up</div>
              <div style={{ fontWeight: 700, fontSize: 14, color: KIND_META[cur.upcoming[0].kind].color }}>{cur.upcoming[0].title}</div>
              <div className="cur-small">{KIND_META[cur.upcoming[0].kind].label} · {fmtDay(cur.upcoming[0].date, { weekday: 'short', day: 'numeric', month: 'short' })}</div>
            </div>
          )}
        </div>
      </div>

      <div className="cur-row" style={{ justifyContent: 'space-between', marginBottom: 16 }}>
        <div className="cur-tabs">
          <button className={`cur-tab ${view === 'week' ? 'cur-tab--active' : ''}`} onClick={() => go({ view: 'week' })}>Week view</button>
          <button className={`cur-tab ${view === 'overview' ? 'cur-tab--active' : ''}`} onClick={() => go({ view: 'overview' })}>Full curriculum</button>
        </div>
        {view === 'week' && !notStarted && !finished && weekNo !== cur.current_week && (
          <button className="btn btn-secondary btn-sm" onClick={() => go({ week: cur.current_week })}>Jump to this week</button>
        )}
      </div>

      {view === 'overview' ? (
        <Roadmap
          weeks={cur.weeks}
          bands={cur.module_instances}
          currentWeek={cur.current_week}
          onOpenWeek={n => go({ view: 'week', week: n })}
          showProgress
        />
      ) : week ? (
        <>
          <div className="cur-weekchips">
            {cur.weeks.map(w => {
              const p = w.progress ? pct(w.progress.done, w.progress.total) : 0;
              return (
                <button
                  key={w.week_no}
                  className={`cur-weekchip ${w.week_no === weekNo ? 'cur-weekchip--active' : ''} ${w.week_no === cur.current_week ? 'cur-weekchip--current' : ''}`}
                  onClick={() => go({ week: w.week_no })}
                  title={`${fmtRange(w.start_date, w.end_date)}${w.title ? ` · ${w.title}` : ''}`}
                >
                  W{w.week_no}
                  <span className="cur-weekchip__bar"><span style={{ width: `${p}%` }} /></span>
                </button>
              );
            })}
          </div>

          <div className="cur-weeknav">
            <button className="cur-icon-btn" disabled={weekNo <= firstWeek} onClick={() => go({ week: weekNo - 1 })} aria-label="Previous week"><ChevronLeftIcon size={16} /></button>
            <div>
              <div className="cur-weeknav__title">Week {week.week_no}{week.title ? ` · ${week.title}` : ''}</div>
              <div className="cur-weeknav__dates">
                {fmtRange(week.start_date, week.end_date)}
                {week.progress && week.progress.total > 0 && ` · ${week.progress.done}/${week.progress.total} done`}
              </div>
            </div>
            <button className="cur-icon-btn" disabled={weekNo >= lastWeek} onClick={() => go({ week: weekNo + 1 })} aria-label="Next week"><ChevronRightIcon size={16} /></button>
          </div>
          {week.goal && <div className="cur-goal">{week.goal}</div>}

          <div className="cur-week-scroll">
            <WeekBands week={week} instances={cur.module_instances} />
            <div className="cur-week" style={{ ['--cols' as string]: week.days.length }}>
              {week.days.map(d => (
                <div
                  key={d.weekday}
                  className={`cur-day ${d.is_today ? 'cur-day--today' : ''} ${d.is_holiday ? 'cur-day--holiday' : ''} ${d.before_start ? 'cur-day--inactive' : ''}`}
                >
                  <div className="cur-day__head">
                    <div>
                      <div className="cur-day__name">{WEEKDAY_SHORT[d.weekday]}</div>
                      <div className="cur-day__date">{fmtDay(d.date)}</div>
                    </div>
                    {d.is_today && <span className="badge badge-gold">Today</span>}
                    {d.is_holiday && <span className="badge badge-muted">Holiday</span>}
                  </div>
                  <div className="cur-day__body">
                    {d.items.length === 0 && <div className="cur-day__empty">{d.is_holiday ? 'No classes' : d.before_start ? 'Before start' : 'Nothing scheduled'}</div>}
                    {d.items.map(it => (
                      <StudentItemCard
                        key={it.id}
                        item={it}
                        instances={cur.module_instances}
                        onToggle={toggle}
                        onSubmitProject={submitProject}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      ) : (
        <div className="cur-panel cur-empty">This curriculum has no weeks yet.</div>
      )}

      {toast && (
        <div className="cur-error" style={{ position: 'fixed', bottom: 24, right: 24, zIndex: 1000, maxWidth: 360 }}>{toast}</div>
      )}
    </div>
  );
};

export default MyCurriculumPage;
