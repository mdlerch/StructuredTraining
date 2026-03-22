import { useState } from 'react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';

const TODAY = new Date().toISOString().slice(0, 10);
const KG_TO_LBS = 2.20462;

function formatDateShort(dateStr) {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function subtractOneYear(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return `${y - 1}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function computeDefaultRange(ftpHistory, weightHistory) {
  const allDates = [...ftpHistory, ...weightHistory].map(e => e.date).filter(Boolean);
  if (allDates.length === 0) return { start: subtractOneYear(TODAY), end: TODAY };
  const earliest = allDates.reduce((a, b) => (a < b ? a : b));
  const oneYearAgo = subtractOneYear(TODAY);
  return { start: earliest > oneYearAgo ? earliest : oneYearAgo, end: TODAY };
}

// Returns [{date, value}, ...] with sentinel range endpoints to anchor the x-axis.
function buildData(history, rangeStart, rangeEnd) {
  const inRange = history.filter(e => e.date >= rangeStart && e.date <= rangeEnd);
  const dates = new Set(inRange.map(e => e.date));
  dates.add(rangeStart);
  dates.add(rangeEnd);
  return [...dates].sort().map(date => {
    const entry = inRange.find(e => e.date === date);
    return { date, value: entry?.value ?? null };
  });
}

// Builds W/kg over time: for each date where FTP or weight changed, compute W/kg
// using the effective (most recent prior) value of each.
function buildWkgData(ftpHistory, weightHistory, rangeStart, rangeEnd) {
  const ftpSorted = ftpHistory.slice().sort((a, b) => a.date.localeCompare(b.date));
  const weightSorted = weightHistory.slice().sort((a, b) => a.date.localeCompare(b.date));

  function effectiveAt(sorted, date) {
    const prior = sorted.filter(e => e.date <= date);
    return prior.length > 0 ? prior[prior.length - 1].value : null;
  }

  const allDates = new Set([rangeStart, rangeEnd]);
  ftpHistory.forEach(e => { if (e.date >= rangeStart && e.date <= rangeEnd) allDates.add(e.date); });
  weightHistory.forEach(e => { if (e.date >= rangeStart && e.date <= rangeEnd) allDates.add(e.date); });

  return [...allDates].sort().map(date => {
    const ftp = effectiveAt(ftpSorted, date);
    const weightKg = effectiveAt(weightSorted, date);
    const value = ftp != null && weightKg != null
      ? Math.round(ftp / weightKg * 100) / 100
      : null;
    return { date, value };
  });
}

// Compute Y-axis domain with padding so the chart zooms in on the actual values.
function yDomain(data) {
  const values = data.map(d => d.value).filter(v => v != null);
  if (values.length === 0) return [0, 100];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min;
  const pad = range > 0 ? range * 0.2 : max * 0.05;
  return [Math.floor(min - pad), Math.ceil(max + pad)];
}

function ChartCard({ title, data, color, formatY, wrapperStyle }) {
  const hasValues = data.some(r => r.value != null);
  const domain = yDomain(data);
  return (
    <div className="chart-card" style={wrapperStyle}>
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
              contentStyle={{
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                borderRadius: 6,
                fontSize: 12,
              }}
              labelStyle={{ color: 'var(--text-muted)', marginBottom: 4 }}
              labelFormatter={v => formatDateShort(v)}
              formatter={val => [formatY ? formatY(val) : val]}
            />
            <Line
              type="monotone"
              dataKey="value"
              stroke={color}
              strokeWidth={2}
              dot={{ r: 3, fill: color, strokeWidth: 0 }}
              activeDot={{ r: 5 }}
              connectNulls={true}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}

export default function ProfileDashboard({ ftpHistory, weightHistory, weightUnit = 'kg', onClose }) {
  const defaultRange = computeDefaultRange(ftpHistory, weightHistory);
  const [rangeStart, setRangeStart] = useState(defaultRange.start);
  const [rangeEnd, setRangeEnd] = useState(defaultRange.end);

  function resetRange() {
    const r = computeDefaultRange(ftpHistory, weightHistory);
    setRangeStart(r.start);
    setRangeEnd(r.end);
  }

  const currentDefault = computeDefaultRange(ftpHistory, weightHistory);
  const isDefaultRange = rangeStart === currentDefault.start && rangeEnd === currentDefault.end;

  const ftpData = buildData(ftpHistory, rangeStart, rangeEnd);

  const rawWeightData = buildData(weightHistory, rangeStart, rangeEnd);
  const weightData = weightUnit === 'lbs'
    ? rawWeightData.map(d => ({ ...d, value: d.value != null ? Math.round(d.value * KG_TO_LBS * 10) / 10 : null }))
    : rawWeightData;

  // W/kg always uses kg regardless of display unit preference
  const wkgData = buildWkgData(ftpHistory, weightHistory, rangeStart, rangeEnd);

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="dashboard-modal">
        <div className="modal-header">
          <h2>Profile Charts</h2>
          <button className="btn-ghost" onClick={onClose} style={{ fontSize: 20, lineHeight: 1 }}>×</button>
        </div>

        <div className="dashboard-range">
          <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.4px', flexShrink: 0 }}>
            Range
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <label style={{ fontSize: 12, color: 'var(--text-muted)' }}>From</label>
            <input
              type="date"
              value={rangeStart}
              max={rangeEnd}
              onChange={e => setRangeStart(e.target.value)}
              style={{ width: 'auto', padding: '4px 8px', fontSize: 13 }}
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <label style={{ fontSize: 12, color: 'var(--text-muted)' }}>To</label>
            <input
              type="date"
              value={rangeEnd}
              min={rangeStart}
              max={TODAY}
              onChange={e => setRangeEnd(e.target.value)}
              style={{ width: 'auto', padding: '4px 8px', fontSize: 13 }}
            />
          </div>
          {!isDefaultRange && (
            <button className="btn btn-secondary btn-sm" onClick={resetRange}>Reset</button>
          )}
        </div>

        <div className="dashboard-charts">
          <ChartCard
            title="FTP (W)"
            data={ftpData}
            color="#4f8ef7"
            formatY={v => `${v}W`}
          />
          <ChartCard
            title={`Weight (${weightUnit})`}
            data={weightData}
            color="#4caf7d"
            formatY={v => `${v}${weightUnit}`}
          />
          <ChartCard
            title="W/kg"
            data={wkgData}
            color="#f7a24f"
            formatY={v => `${v}`}
            wrapperStyle={{ gridColumn: '1 / -1' }}
          />
        </div>
      </div>
    </div>
  );
}
