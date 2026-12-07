import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { curriculumApi } from '../../services/curriculumApi';
import type { TodayResponse } from '../../services/curriculumApi';
import { CalendarIcon, CheckIcon } from '../ui/Icons';
import { KIND_META, fmtDay, pct } from './curriculumUtils';
import './Curriculum.css';

/** Home-page summary of today's curriculum for a learner. Hidden when there is no published curriculum. */
const TodayCard: React.FC = () => {
  const [data, setData] = useState<TodayResponse | null>(null);

  useEffect(() => {
    curriculumApi.getToday().then(setData).catch(() => setData(null));
  }, []);

  if (!data) return null;

  const items = data.day?.items ?? [];
  const weekPct = data.week?.progress ? pct(data.week.progress.done, data.week.progress.total) : 0;
  const notStarted = data.current_week < 1;

  return (
    <div className="card anim-fade-up" style={{ marginBottom: 24 }}>
      <div className="section-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <h3 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <CalendarIcon size={16} /> Today · {fmtDay(data.today, { weekday: 'long', day: 'numeric', month: 'short' })}
        </h3>
        <Link to="/curriculum" className="btn btn-secondary btn-sm">Open curriculum</Link>
      </div>
      <div className="cur-today">
        <div>
          {data.week && (
            <div style={{ marginBottom: 10 }}>
              <div style={{ fontWeight: 700 }}>Week {data.week.week_no}{data.week.title ? ` · ${data.week.title}` : ''}</div>
              {data.week.goal && <div className="cur-small">{data.week.goal}</div>}
            </div>
          )}
          <div className="cur-today__items">
            {notStarted && <div className="cur-small">Your curriculum hasn't started yet.</div>}
            {!notStarted && items.length === 0 && (
              <div className="cur-small">{data.day?.is_holiday ? 'Holiday: no classes today.' : 'Nothing scheduled today.'}</div>
            )}
            {items.map(it => {
              const subs = it.kind === 'learning' ? it.subtopics : [];
              return (
                <Link key={it.id} to="/curriculum" className="cur-upcoming__row" style={{ ['--item-color' as string]: KIND_META[it.kind].color, gridTemplateColumns: '1fr auto' }}>
                  <span>
                    <strong>{it.title}</strong>
                    <span className="cur-small"> · {KIND_META[it.kind].label}{subs.length ? ` · ${subs.filter(s => s.completed).length}/${subs.length} subtopics` : ''}</span>
                  </span>
                  {it.completed && <CheckIcon size={13} color="var(--color-success)" />}
                </Link>
              );
            })}
          </div>
        </div>
        <div>
          <div className="cur-label" style={{ marginBottom: 6 }}>This week</div>
          <div className="cur-progress" style={{ marginBottom: 4 }}><div className="cur-progress__fill" style={{ width: `${weekPct}%` }} /></div>
          <div className="cur-small" style={{ marginBottom: 14 }}>
            {data.week?.progress ? `${data.week.progress.done}/${data.week.progress.total} done` : '–'} · Overall {data.progress.percent}%
          </div>
          <div className="cur-label" style={{ marginBottom: 6 }}>Coming up</div>
          <div className="cur-upcoming">
            {data.upcoming.length === 0 && <span className="cur-small">No upcoming assessments or projects.</span>}
            {data.upcoming.slice(0, 4).map(u => (
              <div key={u.id} className="cur-upcoming__row" style={{ ['--item-color' as string]: KIND_META[u.kind].color }}>
                <span className="cur-small">{fmtDay(u.date, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{u.title}</span>
                <span className="cur-small" style={{ color: KIND_META[u.kind].color }}>{KIND_META[u.kind].short}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default TodayCard;
