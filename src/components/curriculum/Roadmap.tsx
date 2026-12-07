import React from 'react';
import type { FrameWeek, ModuleBand, ScheduleItem } from '../../services/curriculumApi';
import { KIND_META, fmtDay, fmtRange, pct } from './curriculumUtils';

const MILESTONE_KINDS = ['assessment', 'project', 'interview'] as const;
const MARK: Record<string, string> = { assessment: 'A', project: 'P', interview: 'I' };

interface Props {
  weeks: FrameWeek[];
  bands: ModuleBand[];
  currentWeek: number;
  onOpenWeek: (weekNo: number) => void;
  showProgress?: boolean;
}

/**
 * Whole-cohort overview: a Gantt of modules across weeks, a milestone row
 * (assessments, projects, 1:1s) and a list of weeks with what each covers.
 */
const Roadmap: React.FC<Props> = ({ weeks, bands, currentWeek, onOpenWeek, showProgress }) => {
  const placed = bands.filter(b => b.first_week !== null);
  const milestones = (w: FrameWeek) =>
    w.days.flatMap(d => d.items
      .filter(i => (MILESTONE_KINDS as readonly string[]).includes(i.kind))
      .map(i => ({ item: i, date: d.date })));

  return (
    <div>
      <div className="cur-panel cur-roadmap">
        <div className="cur-roadmap__grid" style={{ ['--weeks' as string]: weeks.length }}>
          <div className="cur-label">Module</div>
          {weeks.map(w => (
            <div
              key={w.week_no}
              className={`cur-roadmap__wk ${w.week_no === currentWeek ? 'cur-roadmap__wk--current' : ''}`}
              title={fmtRange(w.start_date, w.end_date)}
              onClick={() => onOpenWeek(w.week_no)}
            >
              W{w.week_no}
            </div>
          ))}

          {placed.length === 0 && (
            <div className="cur-small" style={{ gridColumn: '1 / -1', padding: '8px 0' }}>No modules placed yet.</div>
          )}
          {placed.map(b => {
            const p = b.progress ? pct(b.progress.done, b.progress.total) : 0;
            return (
              <React.Fragment key={b.instance_id}>
                <div className="cur-roadmap__label" title={b.title}>
                  <span className="cur-roadmap__dot" style={{ background: b.color }} />
                  {b.title}
                </div>
                <div
                  className="cur-roadmap__bar"
                  style={{ gridColumn: `${(b.first_week ?? 1) + 1} / ${(b.last_week ?? 1) + 2}`, background: b.color }}
                  title={`${b.title}: ${b.first_date && b.last_date ? fmtRange(b.first_date, b.last_date) : ''}${showProgress && b.progress ? ` · ${p}% done` : ''}`}
                  onClick={() => b.first_week && onOpenWeek(b.first_week)}
                >
                  {showProgress && <div className="cur-roadmap__bar-fill" style={{ width: `${p}%` }} />}
                </div>
                {/* fill the rest of the row so the next label starts a new line */}
                {(b.last_week ?? 1) < weeks.length && <div style={{ gridColumn: `${(b.last_week ?? 1) + 2} / -1` }} />}
              </React.Fragment>
            );
          })}

          <div className="cur-label" style={{ marginTop: 6 }}>Milestones</div>
          {weeks.map(w => (
            <div key={w.week_no} className={`cur-roadmap__ms ${w.week_no === currentWeek ? 'cur-roadmap__today' : ''}`} style={{ marginTop: 6 }}>
              {milestones(w).map(({ item, date }) => (
                <span
                  key={item.id}
                  className="cur-roadmap__marker"
                  style={{ background: KIND_META[item.kind].color, opacity: item.completed ? 0.45 : 1 }}
                  title={`${KIND_META[item.kind].label}: ${item.title} · ${fmtDay(date, { weekday: 'short', day: 'numeric', month: 'short' })}`}
                  onClick={() => onOpenWeek(w.week_no)}
                >
                  {MARK[item.kind]}
                </span>
              ))}
            </div>
          ))}
        </div>
        <div className="cur-legend">
          {MILESTONE_KINDS.map(k => (
            <span key={k}><span className="cur-roadmap__marker" style={{ background: KIND_META[k].color, cursor: 'default' }}>{MARK[k]}</span>{KIND_META[k].label}</span>
          ))}
          <span><span className="cur-chip__dot" style={{ background: 'var(--color-gold)' }} /> Current week</span>
        </div>
      </div>

      <div className="cur-weeklist">
        {weeks.map(w => {
          const ids = new Set(w.days.flatMap(d => d.items.map(i => (i.kind === 'learning' ? i.instance_id : null)).filter(Boolean)));
          const mods = bands.filter(b => ids.has(b.instance_id));
          const loose = w.days.flatMap(d => d.items.filter(i => i.kind === 'learning' && !i.instance_id)) as ScheduleItem[];
          const ms = milestones(w);
          const p = w.progress ? pct(w.progress.done, w.progress.total) : null;
          return (
            <div
              key={w.week_no}
              className={`cur-weekrow ${w.week_no === currentWeek ? 'cur-weekrow--current' : ''}`}
              onClick={() => onOpenWeek(w.week_no)}
            >
              <div>
                <div className="cur-weekrow__no">Week {w.week_no}</div>
                <div className="cur-weekrow__dates">{fmtRange(w.start_date, w.end_date)}</div>
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 14 }}>{w.title || (mods.map(m => m.title).join(' · ') || 'Untitled week')}</div>
                {w.goal && <div className="cur-small">{w.goal}</div>}
                <div className="cur-weekrow__chips">
                  {mods.map(m => (
                    <span key={m.instance_id} className="cur-chip"><span className="cur-chip__dot" style={{ background: m.color }} />{m.title}</span>
                  ))}
                  {loose.slice(0, 3).map(i => <span key={i.id} className="cur-chip">{i.title}</span>)}
                  {ms.map(({ item }) => (
                    <span key={item.id} className="cur-chip" style={{ color: KIND_META[item.kind].color }}>
                      {KIND_META[item.kind].short}: {item.title}
                    </span>
                  ))}
                </div>
              </div>
              <div>
                {p !== null && w.progress && w.progress.total > 0 ? (
                  <>
                    <div className="cur-small" style={{ marginBottom: 4 }}>{w.progress.done}/{w.progress.total} done</div>
                    <div className="cur-progress"><div className="cur-progress__fill" style={{ width: `${p}%` }} /></div>
                  </>
                ) : (
                  <span className="cur-small">{w.days.reduce((n, d) => n + d.items.length, 0)} items</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default Roadmap;
