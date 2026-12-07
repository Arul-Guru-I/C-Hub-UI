import React, { useState } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { FrameDay, FrameWeek, ItemKind, ModuleInstance, ScheduleItem } from '../../services/curriculumApi';
import { KIND_META, WEEKDAY_SHORT, fmtDateTime, fmtDay, instanceColor } from './curriculumUtils';
import WeekBands from './WeekBands';

// ── Item card ────────────────────────────────────────────────────────────────

export const BuilderItemBody: React.FC<{ item: ScheduleItem; instances: ModuleInstance[]; quizTitle?: string }> = ({ item, instances, quizTitle }) => {
  const mod = item.kind === 'learning' && item.instance_id ? instances.find(m => m.instance_id === item.instance_id) : undefined;
  return (
    <>
      <div className="cur-item__kind"><span>{mod?.title ?? KIND_META[item.kind].label}</span></div>
      <div className="cur-item__title">{item.title}</div>
      {item.kind === 'learning' && item.subtopics.length > 0 && (
        <div className="cur-item__subs">
          {item.subtopics.slice(0, 6).map(s => <div key={s.id} className="cur-item__sub">{s.title}</div>)}
          {item.subtopics.length > 6 && <div className="cur-small">+{item.subtopics.length - 6} more</div>}
        </div>
      )}
      {item.kind === 'assessment' && (
        <div className="cur-item__meta">
          {item.quiz_id
            ? <span className="cur-status cur-status--ok">{quizTitle ? `Quiz: ${quizTitle}` : 'Quiz linked'}</span>
            : <span className="cur-status cur-status--bad">No quiz linked</span>}
          {item.opens_at && <span>{fmtDateTime(item.opens_at)} → {item.closes_at ? fmtDateTime(item.closes_at) : '…'}</span>}
        </div>
      )}
      {item.kind === 'project' && item.due_at && <div className="cur-item__meta"><span>Due {fmtDateTime(item.due_at)}</span></div>}
      {item.duration_mins ? <div className="cur-item__meta"><span>{item.duration_mins} min</span></div> : null}
    </>
  );
};

const SortableItem: React.FC<{
  item: ScheduleItem; weekday: number; instances: ModuleInstance[]; selected: boolean;
  readOnly: boolean; quizTitles: Record<string, string>; onOpen: (id: string) => void;
}> = ({ item, weekday, instances, selected, readOnly, quizTitles, onOpen }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id, data: { type: 'item', weekday }, disabled: readOnly,
  });
  const color = (item.kind === 'learning' && instanceColor(instances, item.instance_id)) || KIND_META[item.kind].color;
  return (
    <div
      ref={setNodeRef}
      className={`cur-item cur-item--clickable ${selected ? 'cur-item--selected' : ''} ${isDragging ? 'cur-item--dragging' : ''}`}
      style={{ ['--item-color' as string]: color, transform: CSS.Transform.toString(transform), transition, cursor: readOnly ? 'pointer' : 'grab' }}
      onClick={() => onOpen(item.id)}
      {...attributes}
      {...listeners}
    >
      <BuilderItemBody item={item} instances={instances} quizTitle={item.kind === 'assessment' && item.quiz_id ? quizTitles[item.quiz_id] : undefined} />
    </div>
  );
};

// ── Day column ───────────────────────────────────────────────────────────────

const ADD_KINDS: ItemKind[] = ['learning', 'assessment', 'project', 'interview', 'other'];

const DayColumn: React.FC<{
  day: FrameDay; instances: ModuleInstance[]; selectedId: string | null; readOnly: boolean;
  quizTitles: Record<string, string>;
  onOpen: (id: string) => void; onAdd: (weekday: number, kind: ItemKind) => void;
}> = ({ day, instances, selectedId, readOnly, quizTitles, onOpen, onAdd }) => {
  const { setNodeRef, isOver } = useDroppable({ id: `day:${day.weekday}`, data: { type: 'day', weekday: day.weekday }, disabled: readOnly });
  const [adding, setAdding] = useState(false);
  return (
    <div
      ref={setNodeRef}
      className={`cur-day ${day.is_today ? 'cur-day--today' : ''} ${day.is_holiday ? 'cur-day--holiday' : ''} ${day.before_start ? 'cur-day--inactive' : ''} ${isOver ? 'cur-day--over' : ''}`}
    >
      <div className="cur-day__head">
        <div>
          <div className="cur-day__name">{WEEKDAY_SHORT[day.weekday]}</div>
          <div className="cur-day__date">{fmtDay(day.date)}</div>
        </div>
        {day.is_holiday && <span className="badge badge-muted">Holiday</span>}
        {day.before_start && <span className="badge badge-muted">Before start</span>}
        {day.is_today && <span className="badge badge-gold">Today</span>}
      </div>
      <div className="cur-day__body">
        <SortableContext items={day.items.map(i => i.id)} strategy={verticalListSortingStrategy}>
          {day.items.map(it => (
            <SortableItem key={it.id} item={it} weekday={day.weekday} instances={instances} selected={selectedId === it.id}
              readOnly={readOnly} quizTitles={quizTitles} onOpen={onOpen} />
          ))}
        </SortableContext>
        {day.items.length === 0 && <div className="cur-day__empty">{readOnly ? 'Nothing scheduled' : 'Drop a module or activity here'}</div>}
        {!readOnly && (adding ? (
          <div className="cb-addmenu">
            {ADD_KINDS.map(k => (
              <button key={k} onClick={() => { setAdding(false); onAdd(day.weekday, k); }} style={{ color: KIND_META[k].color }}>
                {KIND_META[k].label}
              </button>
            ))}
            <button onClick={() => setAdding(false)}>Cancel</button>
          </div>
        ) : (
          <button className="cb-add" onClick={() => setAdding(true)}>+ Add</button>
        ))}
      </div>
    </div>
  );
};

// ── Week grid ────────────────────────────────────────────────────────────────

const BuilderWeek: React.FC<{
  week: FrameWeek; instances: ModuleInstance[]; selectedId: string | null; readOnly: boolean;
  quizTitles: Record<string, string>;
  onOpen: (id: string) => void; onAdd: (weekday: number, kind: ItemKind) => void;
}> = ({ week, instances, ...rest }) => (
  <div className="cur-week-scroll">
    <WeekBands week={week} instances={instances} />
    <div className="cur-week" style={{ ['--cols' as string]: week.days.length }}>
      {week.days.map(d => <DayColumn key={d.weekday} day={d} instances={instances} {...rest} />)}
    </div>
  </div>
);

export default BuilderWeek;
