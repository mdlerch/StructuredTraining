import { useState, useEffect } from 'react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';
import { api } from '../api.js';

const PALETTE = ['#4f8ef7', '#4caf7d', '#e0a05c', '#c45cdf', '#e05c5c', '#5ce0cb', '#e0d45c', '#8f6fdb'];
const TODAY = new Date().toISOString().slice(0, 10);

const EXERCISE_TYPES = [
  { value: 'cycling',  label: 'Cycling' },
  { value: 'lifting',  label: 'Lifting' },
  { value: 'holding',  label: 'Holding' },
  { value: 'running',  label: 'Running' },
];

function formatDateShort(dateStr) {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function subtractOneYear(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return `${y - 1}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function computeDefaultRange(exercises, sessions) {
  const allDates = [
    ...exercises.flatMap(ex => (ex.targetHistory || []).map(t => t.date)),
    ...sessions.map(s => s.date),
  ].filter(Boolean);
  if (allDates.length === 0) return { start: subtractOneYear(TODAY), end: TODAY };
  const earliest = allDates.reduce((a, b) => (a < b ? a : b));
  const oneYearAgo = subtractOneYear(TODAY);
  return { start: earliest > oneYearAgo ? earliest : oneYearAgo, end: TODAY };
}

function getCurrentFtp(profile) {
  const sorted = (profile?.ftpHistory || []).slice().sort((a, b) => b.date.localeCompare(a.date));
  const cur = sorted.find(e => e.date <= TODAY) ?? sorted[0];
  return cur?.value ?? null;
}

function targetInWatts(entry, ftp) {
  if (!entry) return null;
  if (entry.type === 'ftp_pct') return ftp ? Math.round((entry.value / 100) * ftp) : null;
  return entry.value;
}

function toMinutes(value, durationUnit) {
  return durationUnit === 'sec' ? value / 60 : value;
}

function buildChartData(exercises, selectedIds, getPoints, rangeStart, rangeEnd) {
  const filtered = exercises.filter(ex => selectedIds.has(ex.id));
  const inRange = new Set(
    filtered.flatMap(ex => getPoints(ex).map(p => p.date)).filter(d => d >= rangeStart && d <= rangeEnd),
  );
  inRange.add(rangeStart);
  inRange.add(rangeEnd);
  return [...inRange].sort().map(date => {
    const record = { date };
    filtered.forEach(ex => {
      const pts = getPoints(ex).filter(p => p.date === date);
      if (pts.length > 0) record[ex.id] = pts[0].value;
    });
    return record;
  });
}

function yDomain(data, exercises) {
  const values = data.flatMap(row => exercises.map(ex => row[ex.id])).filter(v => v != null);
  if (values.length === 0) return [0, 100];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min;
  const pad = range > 0 ? range * 0.2 : max * 0.05;
  return [Math.floor(min - pad), Math.ceil(max + pad)];
}

function ChartCard({ title, data, exercises, palette, formatY }) {
  const hasValues = data.some(row => exercises.some(ex => row[ex.id] != null));
  const domain = yDomain(data, exercises);
  return (
    <div className="chart-card">
      <div className="chart-card-title">{title}</div>
      {!hasValues ? (
        <div className="chart-empty">No data</div>
      ) : (
        <ResponsiveContainer width="100%" height={240}>
          <LineChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis
              dataKey="date"
              tickFormatter={formatDateShort}
              tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
              axisLine={{ stroke: 'var(--border)' }}
              tickLine={false}
              interval="preserveStartEnd"
            />
            <YAxis
              domain={domain}
              tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              tickFormatter={formatY}
              width={48}
            />
            <Tooltip
              contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12 }}
              labelStyle={{ color: 'var(--text-muted)', marginBottom: 4 }}
              labelFormatter={v => formatDateShort(v)}
              formatter={(val, id) => {
                const ex = exercises.find(e => e.id === id);
                return [formatY ? formatY(val) : val, ex?.name ?? id];
              }}
            />
            {exercises.map(ex => (
              <Line
                key={ex.id}
                type="monotone"
                dataKey={ex.id}
                stroke={palette[ex.id]}
                strokeWidth={2}
                dot={{ r: 3, fill: palette[ex.id], strokeWidth: 0 }}
                activeDot={{ r: 5 }}
                connectNulls={true}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}

export default function ExerciseDashboard({ exercises, onClose }) {
  const [sessions, setSessions] = useState([]);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState(() => new Set(exercises.map(e => e.id)));
  const [rangeStart, setRangeStart] = useState('');
  const [rangeEnd, setRangeEnd] = useState(TODAY);

  // Default type tab: first type that has exercises, preferring cycling
  const [typeFilter, setTypeFilter] = useState(() => {
    const typeSet = new Set(exercises.map(ex => ex.type ?? 'cycling'));
    return typeSet.has('cycling') ? 'cycling' : (EXERCISE_TYPES.find(t => typeSet.has(t.value))?.value ?? 'cycling');
  });

  useEffect(() => {
    Promise.all([api.getSessions(), api.getProfile()])
      .then(([sess, prof]) => {
        setSessions(sess);
        setProfile(prof);
        const { start, end } = computeDefaultRange(exercises, sess);
        setRangeStart(start);
        setRangeEnd(end);
        setLoading(false);
      })
      .catch(console.error);
  }, []);

  function handleTypeFilterChange(newType) {
    setTypeFilter(newType);
    // Ensure all exercises of the new type are selected
    const typeExercises = exercises.filter(ex => (ex.type ?? 'cycling') === newType);
    setSelectedIds(prev => {
      const next = new Set(prev);
      typeExercises.forEach(ex => next.add(ex.id));
      return next;
    });
  }

  function toggleExercise(id) {
    setSelectedIds(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function resetRange() {
    const { start, end } = computeDefaultRange(exercises, sessions);
    setRangeStart(start);
    setRangeEnd(end);
  }

  const palette = Object.fromEntries(exercises.map((ex, i) => [ex.id, PALETTE[i % PALETTE.length]]));
  const ftp = getCurrentFtp(profile);
  const rangeReady = !loading && rangeStart && rangeEnd;

  // Exercises of the currently selected type
  const typeExercises = exercises.filter(ex => (ex.type ?? 'cycling') === typeFilter);
  const filteredExercises = typeExercises.filter(ex => selectedIds.has(ex.id));

  // Types that actually have exercises
  const availableTypes = EXERCISE_TYPES.filter(t => exercises.some(ex => (ex.type ?? 'cycling') === t.value));

  // --- Chart data builders ---
  function buildData(getPoints) {
    if (!rangeReady) return [];
    return buildChartData(exercises, new Set(filteredExercises.map(e => e.id)), getPoints, rangeStart, rangeEnd);
  }

  function sessionChartData(computeVal, aggregate) {
    return buildData(ex => {
      const exSessions = sessions.filter(s => s.exerciseId === ex.id);
      const byDate = {};
      exSessions.forEach(s => {
        const v = computeVal(s);
        if (v == null) return;
        if (!byDate[s.date]) byDate[s.date] = [];
        byDate[s.date].push(v);
      });
      return Object.entries(byDate).map(([date, vals]) => ({ date, value: aggregate(vals) }));
    });
  }

  // Cycling charts
  const targetWattageData = buildData(ex =>
    (ex.targetHistory || [])
      .map(t => ({ date: t.date, value: targetInWatts(t, ftp) }))
      .filter(p => p.value != null),
  );
  const sessionWattageData = sessionChartData(
    s => { const v = s.blocks.map(b => b.wattage).filter(v => v != null); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; },
    vals => Math.round(vals.reduce((a, b) => a + b, 0) / vals.length),
  );
  const sessionTimeData = buildData(ex => {
    const unit = ex.durationUnit ?? 'min';
    const exSessions = sessions.filter(s => s.exerciseId === ex.id);
    const byDate = {};
    exSessions.forEach(s => {
      const v = s.blocks.map(b => b.duration).filter(v => v != null);
      if (!v.length) return;
      const total = toMinutes(v.reduce((a, b) => a + b, 0), unit);
      if (!byDate[s.date]) byDate[s.date] = [];
      byDate[s.date].push(total);
    });
    return Object.entries(byDate).map(([date, vals]) => ({ date, value: vals.reduce((a, b) => a + b, 0) }));
  });
  const sessionBlocksData = sessionChartData(
    s => s.blocks.length,
    vals => vals.reduce((a, b) => a + b, 0),
  );

  // Holding charts
  const holdingTargetDurationData = buildData(ex => {
    const unit = ex.durationUnit ?? 'min';
    return (ex.targetHistory || [])
      .filter(t => t.duration != null)
      .map(t => ({ date: t.date, value: toMinutes(t.duration, unit) }));
  });
  const holdingTimeData = buildData(ex => {
    const unit = ex.durationUnit ?? 'min';
    const exSessions = sessions.filter(s => s.exerciseId === ex.id);
    const byDate = {};
    exSessions.forEach(s => {
      const v = s.blocks.map(b => b.duration).filter(v => v != null);
      if (!v.length) return;
      const total = toMinutes(v.reduce((a, b) => a + b, 0), unit);
      if (!byDate[s.date]) byDate[s.date] = [];
      byDate[s.date].push(total);
    });
    return Object.entries(byDate).map(([date, vals]) => ({ date, value: vals.reduce((a, b) => a + b, 0) }));
  });
  const holdingRepsData = sessionChartData(
    s => s.blocks.length,
    vals => vals.reduce((a, b) => a + b, 0),
  );

  // Lifting charts
  const liftingWeightData = sessionChartData(
    s => { const v = s.blocks.map(b => b.weight).filter(v => v != null); return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null; },
    vals => Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10,
  );
  const liftingRepsData = sessionChartData(
    s => { const v = s.blocks.map(b => b.reps).filter(v => v != null); return v.length ? v.reduce((a, b) => a + b, 0) : null; },
    vals => vals.reduce((a, b) => a + b, 0),
  );
  const liftingSetsData = sessionChartData(
    s => s.blocks.length,
    vals => vals.reduce((a, b) => a + b, 0),
  );

  const defaultRange = !loading ? computeDefaultRange(exercises, sessions) : null;
  const isDefaultRange = defaultRange && rangeStart === defaultRange.start && rangeEnd === defaultRange.end;

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="dashboard-modal">
        <div className="modal-header">
          <h2>Exercise Dashboard</h2>
          <button className="btn-ghost" onClick={onClose} style={{ fontSize: 20, lineHeight: 1 }}>×</button>
        </div>

        {/* Exercise type tabs */}
        <div className="type-tabs">
          {availableTypes.map(t => (
            <button
              key={t.value}
              className={`type-tab ${typeFilter === t.value ? 'active' : ''}`}
              onClick={() => handleTypeFilterChange(t.value)}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Exercise filter chips */}
        <div className="dashboard-filter">
          <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.4px', flexShrink: 0 }}>
            Show
          </span>
          {typeExercises.length === 0 ? (
            <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>No {typeFilter} exercises</span>
          ) : (
            typeExercises.map(ex => (
              <button
                key={ex.id}
                className={`filter-chip ${selectedIds.has(ex.id) ? 'active' : ''}`}
                style={{ '--chip-color': palette[ex.id] }}
                onClick={() => toggleExercise(ex.id)}
              >
                <span className="chip-dot" style={{ background: palette[ex.id] }} />
                {ex.name}
              </button>
            ))
          )}
        </div>

        {/* Date range */}
        <div className="dashboard-range">
          <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.4px', flexShrink: 0 }}>
            Range
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <label style={{ fontSize: 12, color: 'var(--text-muted)' }}>From</label>
            <input type="date" value={rangeStart} max={rangeEnd} onChange={e => setRangeStart(e.target.value)} style={{ width: 'auto', padding: '4px 8px', fontSize: 13 }} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <label style={{ fontSize: 12, color: 'var(--text-muted)' }}>To</label>
            <input type="date" value={rangeEnd} min={rangeStart} max={TODAY} onChange={e => setRangeEnd(e.target.value)} style={{ width: 'auto', padding: '4px 8px', fontSize: 13 }} />
          </div>
          {!isDefaultRange && (
            <button className="btn btn-secondary btn-sm" onClick={resetRange}>Reset</button>
          )}
        </div>

        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>Loading…</div>
        ) : typeFilter === 'running' ? (
          <div className="chart-empty" style={{ height: 200 }}>Running charts coming soon</div>
        ) : typeFilter === 'cycling' ? (
          <div className="dashboard-charts">
            <ChartCard title="Target Wattage"    data={targetWattageData}  exercises={filteredExercises} palette={palette} formatY={v => `${v}W`} />
            <ChartCard title="Session Wattage"   data={sessionWattageData} exercises={filteredExercises} palette={palette} formatY={v => `${v}W`} />
            <ChartCard title="Time Accumulated"  data={sessionTimeData}    exercises={filteredExercises} palette={palette} formatY={v => `${v}m`} />
            <ChartCard title="Blocks per Session" data={sessionBlocksData} exercises={filteredExercises} palette={palette} formatY={v => String(v)} />
          </div>
        ) : typeFilter === 'holding' ? (
          <div className="dashboard-charts">
            <ChartCard title="Target Duration"  data={holdingTargetDurationData} exercises={filteredExercises} palette={palette} formatY={v => `${v}m`} />
            <ChartCard title="Time per Session" data={holdingTimeData}           exercises={filteredExercises} palette={palette} formatY={v => `${v}m`} />
            <ChartCard title="Reps per Session" data={holdingRepsData}           exercises={filteredExercises} palette={palette} formatY={v => String(v)} />
          </div>
        ) : typeFilter === 'lifting' ? (
          <div className="dashboard-charts">
            <ChartCard title="Avg Weight"        data={liftingWeightData} exercises={filteredExercises} palette={palette} formatY={v => `${v}kg`} />
            <ChartCard title="Total Reps"        data={liftingRepsData}   exercises={filteredExercises} palette={palette} formatY={v => String(v)} />
            <ChartCard title="Sets per Session"  data={liftingSetsData}   exercises={filteredExercises} palette={palette} formatY={v => String(v)} />
          </div>
        ) : null}
      </div>
    </div>
  );
}
