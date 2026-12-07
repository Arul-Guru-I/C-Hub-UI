import type {
  FrameWeek, ModuleBand, ModuleInstance, RawWeek, ScheduleItem, ItemKind,
} from '../../services/curriculumApi';

export const WEEKDAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const WEEKDAY_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export const KIND_META: Record<ItemKind, { label: string; color: string; short: string }> = {
  learning:   { label: 'Topic',         color: 'var(--color-primary-light)', short: 'Topic' },
  assessment: { label: 'Assessment',    color: 'var(--color-warning)',       short: 'Quiz' },
  project:    { label: 'Project',       color: 'var(--color-purple)',        short: 'Project' },
  interview:  { label: '1:1 Interview', color: 'var(--color-gold)',          short: '1:1' },
  other:      { label: 'Activity',      color: 'var(--color-info)',          short: 'Other' },
};

export const MODULE_COLORS = ['#2563eb', '#00d4aa', '#8b5cf6', '#f59e0b', '#ec4899', '#10b981', '#ef4444', '#06b6d4', '#a3e635', '#f97316'];

export function newId(): string {
  return (crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36))
    .replace(/-/g, '').slice(0, 12);
}

// ── Dates (YYYY-MM-DD strings, computed in UTC so time zones never shift a day) ──

export function parseDay(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function dayStr(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addDays(s: string, n: number): string {
  const d = parseDay(s);
  d.setUTCDate(d.getUTCDate() + n);
  return dayStr(d);
}

/** 0 = Monday … 6 = Sunday */
export function weekdayOf(s: string): number {
  return (parseDay(s).getUTCDay() + 6) % 7;
}

export function weekMonday(start: string, weekNo: number): string {
  return addDays(start, -weekdayOf(start) + 7 * (weekNo - 1));
}

export function weekOf(start: string, day: string): number {
  const delta = Math.round((parseDay(day).getTime() - parseDay(weekMonday(start, 1)).getTime()) / 86400000);
  return delta >= 0 ? Math.floor(delta / 7) + 1 : 0;
}

export function fmtDay(s: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }): string {
  return parseDay(s).toLocaleDateString(undefined, { ...opts, timeZone: 'UTC' });
}

export function fmtRange(a: string, b: string): string {
  return `${fmtDay(a)} – ${fmtDay(b)}`;
}

export function fmtDateTime(iso?: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

/** ISO → value for <input type="datetime-local"> in the browser's time zone. */
export function toLocalInput(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromLocalInput(v: string): string | null {
  return v ? new Date(v).toISOString() : null;
}

/** A local datetime on a schedule day, e.g. 09:00 on 2027-01-04 → ISO. */
export function atLocalTime(day: string, hh: number, mm = 0): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, hh, mm).toISOString();
}

// ── Schedule frame (mirrors services/curriculum_service._schedule_frame) ──

export interface Settings {
  start_date: string;
  working_days: number[];
  holidays: string[];
}

export function buildFrame(settings: Settings, weeks: RawWeek[], today: string): FrameWeek[] {
  const holidays = new Set(settings.holidays);
  return [...weeks].sort((a, b) => a.week_no - b.week_no).map(w => {
    const monday = weekMonday(settings.start_date, w.week_no);
    const stored = new Map(w.days.map(d => [d.weekday, d]));
    return {
      week_no: w.week_no,
      title: w.title,
      goal: w.goal,
      start_date: monday,
      end_date: addDays(monday, 6),
      days: [...settings.working_days].sort().map(wd => {
        const date = addDays(monday, wd);
        return {
          weekday: wd,
          date,
          is_today: date === today,
          is_holiday: holidays.has(date),
          before_start: date < settings.start_date,
          items: stored.get(wd)?.items ?? [],
        };
      }),
    };
  });
}

export function moduleBands(weeks: FrameWeek[], instances: ModuleInstance[]): ModuleBand[] {
  const span = new Map<string, { first_date: string; last_date: string; first_week: number; last_week: number }>();
  for (const w of weeks) for (const d of w.days) for (const it of d.items) {
    if (it.kind !== 'learning' || !it.instance_id) continue;
    const s = span.get(it.instance_id);
    if (!s) span.set(it.instance_id, { first_date: d.date, last_date: d.date, first_week: w.week_no, last_week: w.week_no });
    else { s.last_date = d.date; s.last_week = w.week_no; }
  }
  return instances.map(m => ({ ...m, ...(span.get(m.instance_id) ?? { first_date: null, last_date: null, first_week: null, last_week: null }) }));
}

/** Contiguous runs of a module across a week's day columns, for the band strip. */
export function weekBandSegments(week: FrameWeek, instances: ModuleInstance[]) {
  const byId = new Map(instances.map(m => [m.instance_id, m]));
  const cols = week.days.map(d => new Set(
    d.items.filter(i => i.kind === 'learning' && i.instance_id).map(i => (i as { instance_id: string }).instance_id),
  ));
  const segments: { instance: ModuleInstance; from: number; to: number }[] = [];
  const seen = new Set<string>();
  cols.forEach(set => set.forEach(id => seen.add(id)));
  for (const id of seen) {
    const inst = byId.get(id);
    if (!inst) continue;
    let i = 0;
    while (i < cols.length) {
      if (!cols[i].has(id)) { i++; continue; }
      let j = i;
      while (j + 1 < cols.length && cols[j + 1].has(id)) j++;
      segments.push({ instance: inst, from: i, to: j });
      i = j + 1;
    }
  }
  // Stack overlapping segments into rows
  const rows: { instance: ModuleInstance; from: number; to: number }[][] = [];
  for (const seg of segments.sort((a, b) => a.from - b.from)) {
    const row = rows.find(r => r.every(s => s.to < seg.from || s.from > seg.to));
    if (row) row.push(seg); else rows.push([seg]);
  }
  return rows;
}

export function itemTitle(it: ScheduleItem): string {
  return it.title || KIND_META[it.kind].label;
}

export function instanceColor(instances: ModuleInstance[], id?: string | null): string | undefined {
  return id ? instances.find(m => m.instance_id === id)?.color : undefined;
}

export function pct(done: number, total: number): number {
  return total ? Math.round((100 * done) / total) : 0;
}
