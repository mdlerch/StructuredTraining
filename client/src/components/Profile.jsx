import { useState, useEffect, useRef } from 'react';
import { api } from '../api.js';
import ProfileDashboard from './ProfileDashboard.jsx';

const TODAY = new Date().toISOString().slice(0, 10);

const KG_TO_LBS = 2.20462;
function kgToLbs(kg) { return Math.round(kg * KG_TO_LBS * 10) / 10; }
function lbsToKg(lbs) { return Math.round((lbs / KG_TO_LBS) * 10) / 10; }

function formatDate(dateStr) {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-US', {
    year: 'numeric', month: 'short', day: 'numeric',
  });
}

// Most recent entry on or before today
function currentValue(history) {
  const sorted = history.slice().sort((a, b) => b.date.localeCompare(a.date));
  return sorted.find(e => e.date <= TODAY) ?? sorted[0] ?? null;
}

// ---- History table used in advanced mode ----
function HistoryTable({ label, unit, history, onAdd, onUpdate, onDelete, toDisplay = v => v, toStore = v => v }) {
  const [adding, setAdding] = useState(false);
  const [addDate, setAddDate] = useState(TODAY);
  const [addValue, setAddValue] = useState('');
  const [editId, setEditId] = useState(null);
  const [editDate, setEditDate] = useState('');
  const [editValue, setEditValue] = useState('');
  const [error, setError] = useState('');

  const sorted = history.slice().sort((a, b) => b.date.localeCompare(a.date));

  const placeholder = unit === 'W' ? '250' : unit === 'lbs' ? '154' : '70';

  async function handleAdd() {
    if (!addValue) return;
    setError('');
    try {
      await onAdd(addDate, toStore(Number(addValue)));
      setAdding(false);
      setAddDate(TODAY);
      setAddValue('');
    } catch (e) {
      setError(e.message);
    }
  }

  function startEdit(entry) {
    setEditId(entry.id);
    setEditDate(entry.date);
    setEditValue(String(toDisplay(entry.value)));
    setError('');
  }

  async function handleUpdate() {
    if (!editValue) return;
    setError('');
    try {
      await onUpdate(editId, editDate, toStore(Number(editValue)));
      setEditId(null);
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <div style={{ marginBottom: 32 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
        <h3 style={{ fontSize: 14, fontWeight: 600, color: 'var(--text)' }}>
          {label} <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>({unit})</span>
        </h3>
        {!adding && (
          <button className="btn btn-secondary btn-sm" onClick={() => { setAdding(true); setError(''); }}>
            + Add Measurement
          </button>
        )}
      </div>

      {error && (
        <div style={{ color: 'var(--danger)', fontSize: 13, marginBottom: 8 }}>{error}</div>
      )}

      {adding && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto auto', gap: 8, alignItems: 'flex-end', marginBottom: 10 }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>Date</label>
            <input type="date" value={addDate} onChange={e => setAddDate(e.target.value)} />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>{label} ({unit})</label>
            <input
              type="number"
              min="0"
              value={addValue}
              onChange={e => setAddValue(e.target.value)}
              placeholder={placeholder}
              autoFocus
            />
          </div>
          <button className="btn btn-primary btn-sm" onClick={handleAdd} disabled={!addValue}>
            Add
          </button>
          <button className="btn btn-secondary btn-sm" onClick={() => { setAdding(false); setAddDate(TODAY); setAddValue(''); setError(''); }}>
            Cancel
          </button>
        </div>
      )}

      {sorted.length === 0 && !adding ? (
        <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>No measurements recorded.</p>
      ) : (
        <div style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius)', overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'var(--surface-2)' }}>
                <th style={th}>Date</th>
                <th style={th}>Value</th>
                <th style={{ ...th, width: 130 }}></th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((entry, idx) => (
                editId === entry.id ? (
                  <tr key={entry.id} style={{ background: 'var(--surface-2)' }}>
                    <td style={td}>
                      <input
                        type="date"
                        value={editDate}
                        onChange={e => setEditDate(e.target.value)}
                        style={{ padding: '4px 8px', fontSize: 13 }}
                      />
                    </td>
                    <td style={td}>
                      <input
                        type="number"
                        min="0"
                        value={editValue}
                        onChange={e => setEditValue(e.target.value)}
                        style={{ padding: '4px 8px', fontSize: 13, width: 90 }}
                        autoFocus
                      />
                    </td>
                    <td style={{ ...td, textAlign: 'right' }}>
                      <button className="btn btn-primary btn-sm" onClick={handleUpdate} disabled={!editValue}>Save</button>
                      {' '}
                      <button className="btn btn-secondary btn-sm" onClick={() => { setEditId(null); setError(''); }}>Cancel</button>
                    </td>
                  </tr>
                ) : (
                  <tr key={entry.id} style={{ borderTop: idx > 0 ? '1px solid var(--border)' : 'none' }}>
                    <td style={td}>{formatDate(entry.date)}</td>
                    <td style={{ ...td, fontWeight: 600 }}>{toDisplay(entry.value)} {unit}</td>
                    <td style={{ ...td, textAlign: 'right' }}>
                      <button className="btn btn-ghost btn-sm" onClick={() => startEdit(entry)}>Edit</button>
                      {' '}
                      <button className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)' }} onClick={() => onDelete(entry.id)}>Delete</button>
                    </td>
                  </tr>
                )
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

const th = {
  textAlign: 'left',
  padding: '8px 12px',
  fontSize: 12,
  fontWeight: 600,
  color: 'var(--text-muted)',
  textTransform: 'uppercase',
  letterSpacing: '0.4px',
};
const td = { padding: '10px 12px', fontSize: 14 };

function ChangePasswordSection() {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSaved(false);
    try {
      await api.changePassword(current, next);
      setCurrent('');
      setNext('');
      setOpen(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (err) {
      setError(err.message || 'Failed to change password');
    }
  }

  return (
    <div style={{ marginBottom: 32 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: open ? 14 : 0 }}>
        <h3 style={{ fontSize: 14, fontWeight: 600 }}>Password</h3>
        <button
          className="btn btn-ghost btn-sm"
          style={{ color: open ? 'var(--accent)' : 'var(--text-muted)', fontSize: 13 }}
          onClick={() => { setOpen(v => !v); setError(''); }}
        >
          {open ? 'Cancel' : 'Change password'}
        </button>
        {saved && <span style={{ color: 'var(--success)', fontSize: 13 }}>Password updated ✓</span>}
      </div>
      {open && (
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 320 }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>Current password</label>
            <input type="password" value={current} onChange={e => setCurrent(e.target.value)} required autoFocus autoComplete="current-password" />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>New password</label>
            <input type="password" value={next} onChange={e => setNext(e.target.value)} required autoComplete="new-password" />
          </div>
          {error && <p style={{ color: 'var(--danger)', fontSize: 13 }}>{error}</p>}
          <div>
            <button type="submit" className="btn btn-primary btn-sm" disabled={!current || !next}>
              Update password
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

function DataSection({ username }) {
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState('');
  const [importDone, setImportDone] = useState(false);
  const fileRef = useRef(null);

  async function handleExport() {
    const data = await api.exportData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `exercise-tracker-${username}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleFileChange(e) {
    const file = e.target.files[0];
    if (!file) return;
    setImportError('');
    setImportDone(false);
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const data = JSON.parse(ev.target.result);
        setImporting(true);
        await api.importData(data);
        setImportDone(true);
        setTimeout(() => setImportDone(false), 3000);
      } catch (err) {
        setImportError(err.message || 'Invalid file');
      } finally {
        setImporting(false);
        if (fileRef.current) fileRef.current.value = '';
      }
    };
    reader.readAsText(file);
  }

  return (
    <div style={{ marginBottom: 32 }}>
      <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 12 }}>Data</h3>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <button className="btn btn-secondary btn-sm" onClick={handleExport}>
          Download data
        </button>
        <button className="btn btn-secondary btn-sm" onClick={() => fileRef.current?.click()} disabled={importing}>
          {importing ? 'Importing…' : 'Upload data'}
        </button>
        <input ref={fileRef} type="file" accept=".json,application/json" style={{ display: 'none' }} onChange={handleFileChange} />
        {importDone && <span style={{ color: 'var(--success)', fontSize: 13 }}>Data imported ✓ — reload to see changes</span>}
        {importError && <span style={{ color: 'var(--danger)', fontSize: 13 }}>{importError}</span>}
      </div>
      <p style={{ color: 'var(--text-muted)', fontSize: 12, marginTop: 8 }}>
        Upload replaces all your current data with the contents of the file.
      </p>
    </div>
  );
}

// ---- Main Profile component ----
export default function Profile({ username }) {
  const [ftpHistory, setFtpHistory] = useState([]);
  const [weightHistory, setWeightHistory] = useState([]);
  const [ftpInput, setFtpInput] = useState('');
  const [weightInput, setWeightInput] = useState('');
  const [weightUnit, setWeightUnit] = useState('kg');
  const [advanced, setAdvanced] = useState(false);
  const [showDashboard, setShowDashboard] = useState(false);
  const [saved, setSaved] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => {
    Promise.all([api.getProfile(), api.getPrefs()])
      .then(([profile, prefs]) => {
        const unit = prefs.weightUnit || 'kg';
        setWeightUnit(unit);
        setFtpHistory(profile.ftpHistory);
        setWeightHistory(profile.weightHistory);
        const cur = currentValue(profile.ftpHistory);
        const curW = currentValue(profile.weightHistory);
        setFtpInput(cur ? String(cur.value) : '');
        setWeightInput(curW ? String(unit === 'lbs' ? kgToLbs(curW.value) : curW.value) : '');
      })
      .catch(console.error);
  }, []);

  function handleWeightUnitChange(newUnit) {
    if (newUnit === weightUnit) return;
    if (weightInput !== '') {
      const asKg = weightUnit === 'lbs' ? lbsToKg(Number(weightInput)) : Number(weightInput);
      setWeightInput(String(newUnit === 'lbs' ? kgToLbs(asKg) : asKg));
    }
    setWeightUnit(newUnit);
    api.updatePrefs({ weightUnit: newUnit }).catch(console.error);
  }

  async function handleSave(e) {
    e.preventDefault();
    const updates = [];
    if (ftpInput !== '') updates.push(
      api.upsertMeasurement('ftp', TODAY, Number(ftpInput)).then(entry => ({ type: 'ftp', entry }))
    );
    if (weightInput !== '') {
      const valueKg = weightUnit === 'lbs' ? lbsToKg(Number(weightInput)) : Number(weightInput);
      updates.push(api.upsertMeasurement('weight', TODAY, valueKg).then(entry => ({ type: 'weight', entry })));
    }
    const results = await Promise.all(updates);
    results.forEach(({ type, entry }) => {
      if (type === 'ftp') {
        setFtpHistory(prev => {
          const filtered = prev.filter(e => e.id !== entry.id && e.date !== entry.date);
          return [...filtered, entry];
        });
      } else {
        setWeightHistory(prev => {
          const filtered = prev.filter(e => e.id !== entry.id && e.date !== entry.date);
          return [...filtered, entry];
        });
      }
    });
    setSaved(true);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setSaved(false), 2500);
  }

  // Advanced mode handlers
  async function handleAdd(metric, date, value) {
    const entry = await api.upsertMeasurement(metric, date, value);
    if (metric === 'ftp') {
      setFtpHistory(prev => {
        const filtered = prev.filter(e => e.id !== entry.id && e.date !== entry.date);
        return [...filtered, entry];
      });
    } else {
      setWeightHistory(prev => {
        const filtered = prev.filter(e => e.id !== entry.id && e.date !== entry.date);
        return [...filtered, entry];
      });
    }
  }

  async function handleUpdate(metric, id, date, value) {
    const entry = await api.updateMeasurement(metric, id, date, value);
    if (metric === 'ftp') {
      setFtpHistory(prev => prev.map(e => e.id === id ? entry : e));
    } else {
      setWeightHistory(prev => prev.map(e => e.id === id ? entry : e));
    }
    const updatedHistory = metric === 'ftp'
      ? ftpHistory.map(e => e.id === id ? entry : e)
      : weightHistory.map(e => e.id === id ? entry : e);
    const cur = currentValue(updatedHistory);
    if (metric === 'ftp' && cur) setFtpInput(String(cur.value));
    if (metric === 'weight' && cur) setWeightInput(String(weightUnit === 'lbs' ? kgToLbs(cur.value) : cur.value));
  }

  async function handleDelete(metric, id) {
    await api.deleteMeasurement(metric, id);
    if (metric === 'ftp') {
      setFtpHistory(prev => {
        const next = prev.filter(e => e.id !== id);
        const cur = currentValue(next);
        setFtpInput(cur ? String(cur.value) : '');
        return next;
      });
    } else {
      setWeightHistory(prev => {
        const next = prev.filter(e => e.id !== id);
        const cur = currentValue(next);
        setWeightInput(cur ? String(weightUnit === 'lbs' ? kgToLbs(cur.value) : cur.value) : '');
        return next;
      });
    }
  }

  const curFtp = currentValue(ftpHistory);
  const curWeight = currentValue(weightHistory);
  // W/kg always uses raw kg value
  const wtkg = curFtp && curWeight
    ? (curFtp.value / curWeight.value).toFixed(2)
    : null;

  const weightToDisplay = weightUnit === 'lbs' ? kgToLbs : v => v;
  const weightToStore = weightUnit === 'lbs' ? lbsToKg : v => v;

  return (
    <div>
      <div className="section-header">
        <h2>Profile</h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button className="btn btn-secondary" onClick={() => setShowDashboard(true)}>
            Dashboard
          </button>
          <button
            className="btn btn-ghost"
            style={{ color: advanced ? 'var(--accent)' : 'var(--text-muted)', fontSize: 13 }}
            onClick={() => setAdvanced(v => !v)}
          >
            {advanced ? 'Hide history' : 'Edit history'}
          </button>
        </div>
      </div>

      {!advanced && (
        <form style={{ maxWidth: 420 }} onSubmit={handleSave}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label>FTP (W)</label>
              <input
                type="number"
                min="0"
                value={ftpInput}
                onChange={e => setFtpInput(e.target.value)}
                placeholder="e.g. 250"
              />
              {curFtp && (
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                  Last set {formatDate(curFtp.date)}
                </div>
              )}
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label>Weight ({weightUnit})</label>
              <input
                type="number"
                min="0"
                step="0.1"
                value={weightInput}
                onChange={e => setWeightInput(e.target.value)}
                placeholder={weightUnit === 'lbs' ? 'e.g. 154' : 'e.g. 70'}
              />
              {curWeight && (
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                  Last set {formatDate(curWeight.date)}
                </div>
              )}
            </div>
          </div>

          {wtkg && (
            <div className="card" style={{ marginBottom: 16, display: 'flex', gap: 28 }}>
              <div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 4 }}>W/kg</div>
                <div style={{ fontSize: 22, fontWeight: 700 }}>{wtkg}</div>
              </div>
              <div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 4 }}>FTP</div>
                <div style={{ fontSize: 22, fontWeight: 700 }}>{curFtp.value} W</div>
              </div>
              <div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 4 }}>Weight</div>
                <div style={{ fontSize: 22, fontWeight: 700 }}>
                  {weightUnit === 'lbs' ? kgToLbs(curWeight.value) : curWeight.value} {weightUnit}
                </div>
              </div>
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button type="submit" className="btn btn-primary" disabled={!ftpInput && !weightInput}>
              Save
            </button>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Saves as today's measurement</span>
            {saved && <span style={{ color: 'var(--success)', fontSize: 13 }}>Saved ✓</span>}
          </div>
        </form>
      )}

      {showDashboard && (
        <ProfileDashboard
          ftpHistory={ftpHistory}
          weightHistory={weightHistory}
          weightUnit={weightUnit}
          onClose={() => setShowDashboard(false)}
        />
      )}

      {advanced && (
        <div>
          <p style={{ color: 'var(--text-muted)', fontSize: 13, marginBottom: 20 }}>
            Each measurement is effective from its date until the next one.
          </p>
          <HistoryTable
            label="FTP"
            unit="W"
            history={ftpHistory}
            onAdd={(date, value) => handleAdd('ftp', date, value)}
            onUpdate={(id, date, value) => handleUpdate('ftp', id, date, value)}
            onDelete={(id) => handleDelete('ftp', id)}
          />
          <HistoryTable
            label="Weight"
            unit={weightUnit}
            history={weightHistory}
            toDisplay={weightToDisplay}
            toStore={weightToStore}
            onAdd={(date, value) => handleAdd('weight', date, value)}
            onUpdate={(id, date, value) => handleUpdate('weight', id, date, value)}
            onDelete={(id) => handleDelete('weight', id)}
          />
        </div>
      )}

      <hr style={{ border: 'none', borderTop: '1px solid var(--border)', margin: '32px 0' }} />

      <div style={{ marginBottom: 32 }}>
        <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 12 }}>Units</h3>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>Weight</span>
          <div className="type-toggle">
            <button className={weightUnit === 'kg' ? 'active' : ''} onClick={() => handleWeightUnitChange('kg')}>kg</button>
            <button className={weightUnit === 'lbs' ? 'active' : ''} onClick={() => handleWeightUnitChange('lbs')}>lbs</button>
          </div>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>W/kg is always shown in kg</span>
        </div>
      </div>

      <ChangePasswordSection />
      <DataSection username={username} />
    </div>
  );
}
