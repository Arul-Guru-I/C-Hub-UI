import React, { useEffect, useState } from 'react';
import { curriculumApi, apiError } from '../../services/curriculumApi';
import type { CohortTrainer, RawWeek } from '../../services/curriculumApi';
import { TrashIcon, XIcon } from '../ui/Icons';
import { WEEKDAY_SHORT, fmtDay, weekMonday, addDays } from './curriculumUtils';
import type { Settings } from './curriculumUtils';

interface Props {
  slug: string;
  canEdit: boolean;
  title: string;
  settings: Settings;
  weeks: RawWeek[];
  onApply: (title: string, settings: Settings, numWeeks: number) => string | null; // returns an error message
  onDelete: () => void;
  onClose: () => void;
}

const CurriculumSettings: React.FC<Props> = ({ slug, canEdit, title, settings, weeks, onApply, onDelete, onClose }) => {
  const [t, setT] = useState(title);
  const [start, setStart] = useState(settings.start_date);
  const [days, setDays] = useState<number[]>(settings.working_days);
  const [holidays, setHolidays] = useState<string[]>(settings.holidays);
  const [newHoliday, setNewHoliday] = useState('');
  const [numWeeks, setNumWeeks] = useState(weeks.length);
  const [error, setError] = useState('');

  const [trainers, setTrainers] = useState<CohortTrainer[]>([]);
  const [trainerEmail, setTrainerEmail] = useState('');
  const [trainerError, setTrainerError] = useState('');

  useEffect(() => {
    curriculumApi.listTrainers(slug).then(setTrainers).catch(() => setTrainers([]));
  }, [slug]);

  const lastDay = numWeeks > 0 ? addDays(weekMonday(start, numWeeks), Math.max(...days, 0)) : start;

  const apply = () => {
    const err = onApply(t, { start_date: start, working_days: [...days].sort(), holidays: [...holidays].sort() }, numWeeks);
    if (err) setError(err); else onClose();
  };

  const addTrainer = async () => {
    setTrainerError('');
    try {
      setTrainers(await curriculumApi.addTrainer(slug, trainerEmail.trim()));
      setTrainerEmail('');
    } catch (e) {
      setTrainerError(apiError(e, 'Could not add this trainer.'));
    }
  };

  const removeTrainer = async (id: string) => {
    setTrainerError('');
    try {
      setTrainers(await curriculumApi.removeTrainer(slug, id));
    } catch (e) {
      setTrainerError(apiError(e, 'Could not remove this trainer.'));
    }
  };

  return (
    <>
      <div className="cb-drawer-backdrop" onClick={onClose} />
      <aside className="cb-drawer" role="dialog" aria-label="Curriculum settings">
        <div className="cb-drawer__head">
          <div className="cb-drawer__title">Curriculum settings</div>
          <button className="cur-icon-btn" onClick={onClose} aria-label="Close"><XIcon size={14} /></button>
        </div>
        <div className="cb-drawer__body">
          <div className="cur-field">
            <label>Title</label>
            <input className="cur-input" value={t} disabled={!canEdit} onChange={e => setT(e.target.value)} />
          </div>
          <div className="cur-grid-2">
            <div className="cur-field">
              <label>Start date</label>
              <input type="date" className="cur-input" value={start} disabled={!canEdit} onChange={e => setStart(e.target.value)} />
            </div>
            <div className="cur-field">
              <label>Weeks</label>
              <input type="number" min={1} max={104} className="cur-input" value={numWeeks} disabled={!canEdit}
                onChange={e => setNumWeeks(Math.max(1, Math.min(104, Number(e.target.value) || 1)))} />
            </div>
          </div>
          <span className="cur-small">Runs {fmtDay(start, { day: 'numeric', month: 'short', year: 'numeric' })} – {fmtDay(lastDay, { day: 'numeric', month: 'short', year: 'numeric' })}. Changing the start date moves every day; items keep their week and weekday.</span>

          <div className="cur-field">
            <label>Working days</label>
            <div className="cur-row">
              {WEEKDAY_SHORT.map((d, i) => (
                <button key={d} disabled={!canEdit}
                  className={`filter-btn ${days.includes(i) ? 'filter-btn--active' : ''}`}
                  style={days.includes(i) ? { background: 'var(--color-primary)', color: '#fff', borderColor: 'var(--color-primary)' } : undefined}
                  onClick={() => setDays(ds => (ds.includes(i) ? ds.filter(x => x !== i) : [...ds, i]))}>
                  {d}
                </button>
              ))}
            </div>
          </div>

          <div className="cur-field">
            <label>Holidays (stay empty, nothing shifts)</label>
            {canEdit && (
              <div className="cur-row" style={{ flexWrap: 'nowrap' }}>
                <input type="date" className="cur-input" value={newHoliday} onChange={e => setNewHoliday(e.target.value)} />
                <button className="btn btn-secondary btn-sm" disabled={!newHoliday}
                  onClick={() => { if (!holidays.includes(newHoliday)) setHolidays([...holidays, newHoliday].sort()); setNewHoliday(''); }}>Add</button>
              </div>
            )}
            <div className="cur-row">
              {holidays.length === 0 && <span className="cur-small">None</span>}
              {holidays.map(h => (
                <span key={h} className="cur-chip">
                  {fmtDay(h, { weekday: 'short', day: 'numeric', month: 'short' })}
                  {canEdit && <button onClick={() => setHolidays(holidays.filter(x => x !== h))} aria-label="Remove holiday" style={{ color: 'inherit' }}><XIcon size={10} /></button>}
                </span>
              ))}
            </div>
          </div>

          {error && <div className="cur-error">{error}</div>}
          {canEdit && <button className="btn btn-primary btn-sm" style={{ alignSelf: 'flex-start' }} onClick={apply} disabled={days.length === 0 || !start}>Apply</button>}

          <hr style={{ border: 0, borderTop: '1px solid var(--color-border)' }} />

          <div className="cur-field">
            <label>Cohort trainers (can edit this curriculum)</label>
            {trainers.map(tr => (
              <div key={tr.user_id} className="cur-row" style={{ justifyContent: 'space-between' }}>
                <span style={{ fontSize: 13 }}>{tr.name} <span className="cur-small">{tr.email}{tr.is_creator ? ' · creator' : ''}</span></span>
                {canEdit && !tr.is_creator && (
                  <button className="cur-icon-btn cur-icon-btn--danger" onClick={() => removeTrainer(tr.user_id)} aria-label={`Remove ${tr.name}`}><XIcon size={12} /></button>
                )}
              </div>
            ))}
            {canEdit && (
              <div className="cur-row" style={{ flexWrap: 'nowrap' }}>
                <input className="cur-input" placeholder="Trainer's email" value={trainerEmail} onChange={e => setTrainerEmail(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && trainerEmail.trim() && addTrainer()} />
                <button className="btn btn-secondary btn-sm" onClick={addTrainer} disabled={!trainerEmail.trim()}>Add</button>
              </div>
            )}
            {trainerError && <div className="cur-error">{trainerError}</div>}
          </div>

          {canEdit && (
            <>
              <hr style={{ border: 0, borderTop: '1px solid var(--color-border)' }} />
              <button className="btn btn-ghost btn-sm" style={{ color: 'var(--color-danger)', alignSelf: 'flex-start' }} onClick={onDelete}>
                <TrashIcon size={13} /> Delete this curriculum
              </button>
            </>
          )}
        </div>
      </aside>
    </>
  );
};

export default CurriculumSettings;
