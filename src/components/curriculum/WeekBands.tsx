import React from 'react';
import type { FrameWeek, ModuleInstance } from '../../services/curriculumApi';
import { weekBandSegments } from './curriculumUtils';

/** Module bands spanning the day columns of one week, aligned with the week grid. */
const WeekBands: React.FC<{ week: FrameWeek; instances: ModuleInstance[] }> = ({ week, instances }) => {
  const rows = weekBandSegments(week, instances);
  if (rows.length === 0) return null;
  return (
    <div className="cur-bands" style={{ ['--cols' as string]: week.days.length }}>
      {rows.flatMap((row, r) =>
        row.map(seg => (
          <div
            key={`${seg.instance.instance_id}-${seg.from}`}
            className="cur-band"
            title={seg.instance.title}
            style={{ gridColumn: `${seg.from + 1} / ${seg.to + 2}`, gridRow: r + 1, background: seg.instance.color }}
          >
            {seg.instance.title}
            {seg.instance.library_version ? <small>v{seg.instance.library_version}</small> : null}
          </div>
        )),
      )}
    </div>
  );
};

export default WeekBands;
