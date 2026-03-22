import { useState, useEffect, useRef } from 'react';
import { api } from '../api.js';
import ExerciseDashboard from './ExerciseDashboard.jsx';

const TODAY = new Date().toISOString().slice(0, 10);

const EXERCISE_TYPES = [
  { value: 'cycling', label: 'Cycling' },
  { value: 'lifting', label: 'Lifting' },
  { value: 'holding', label: 'Holding' },
  { value: 'running', label: 'Running' },
];

function typeLabel(type) {
  return EXERCISE_TYPES.find(t => t.value === type)?.label ?? type;
}

function formatDate(dateStr) {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-US', {
    year: 'numeric', month: 'short', day: 'numeric',
  });
}

function currentEntry(history) {
  const sorted = (history || []).slice().sort((a, b) => b.date.localeCompare(a.date));
  return sorted.find(e => e.date <= TODAY) ?? sorted[0] ?? null;
}

function computedWatts(entry, ftp) {
  if (!entry) return null;
  if (entry.type === 'ftp_pct') return ftp ? Math.round((entry.value / 100) * ftp) : null;
  return entry.value;
}

function TargetLabel({ entry, ftp, exerciseType, durationUnit }) {
  if (!entry) return <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>No target</span>;
  const unit = durationUnit ?? 'min';
  const parts = [];

  if (exerciseType === 'lifting') {
    if (entry.reps != null) parts.push(<span key="r" style={{ color: 'var(--accent)', fontWeight: 600 }}>{entry.reps} reps</span>);
    if (entry.weight != null) parts.push(<span key="wt" style={{ color: 'var(--text-muted)', fontSize: 13 }}>{entry.weight} kg</span>);
  } else if (exerciseType === 'holding') {
    if (entry.duration != null) parts.push(<span key="d" style={{ color: 'var(--accent)', fontWeight: 600 }}>{entry.duration} {unit}</span>);
  } else {
    // cycling / running
    if (entry.value != null) {
      if (entry.type === 'ftp_pct') {
        const w = computedWatts(entry, ftp);
        parts.push(
          <span key="w" style={{ color: 'var(--accent)', fontWeight: 600 }}>
            {entry.value}% FTP
            {w != null && <span style={{ color: 'var(--text-muted)', fontSize: 12, marginLeft: 4 }}>({w} W)</span>}
          </span>
        );
      } else {
        parts.push(<span key="w" style={{ color: 'var(--accent)', fontWeight: 600 }}>{entry.value} W</span>);
      }
    }
    if (entry.duration != null) {
      parts.push(<span key="d" style={{ color: 'var(--text-muted)', fontSize: 13 }}>{entry.duration} {unit}</span>);
    }
  }

  if (parts.length === 0) return <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>No target</span>;
  return <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>{parts}</span>;
}

function TypeSelect({ value, onChange }) {
  return (
    <select value={value} onChange={e => onChange(e.target.value)}>
      {EXERCISE_TYPES.map(t => (
        <option key={t.value} value={t.value}>{t.label}</option>
      ))}
    </select>
  );
}

function DurationUnitToggle({ value, onChange }) {
  return (
    <div className="type-toggle">
      <button className={value === 'min' ? 'active' : ''} onClick={() => onChange('min')}>min</button>
      <button className={value === 'sec' ? 'active' : ''} onClick={() => onChange('sec')}>sec</button>
    </div>
  );
}

function TypeToggle({ value, onChange }) {
  return (
    <div className="type-toggle">
      <button className={value === 'watts' ? 'active' : ''} onClick={() => onChange('watts')}>W</button>
      <button className={value === 'ftp_pct' ? 'active' : ''} onClick={() => onChange('ftp_pct')}>% FTP</button>
    </div>
  );
}

// ---- Combined target history panel ----
function TargetPanel({ exercise, ftp, onAdd, onUpdate, onDelete }) {
  const exerciseType = exercise.type ?? 'cycling';
  const isCycling = exerciseType === 'cycling' || exerciseType === 'running';
  const isLifting = exerciseType === 'lifting';
  const isHolding = exerciseType === 'holding';
  const durationUnit = exercise.durationUnit ?? 'min';
  const durLabel = `Duration (${durationUnit})`;

  const [adding, setAdding] = useState(false);
  const [addDate, setAddDate] = useState(TODAY);
  const [addValue, setAddValue] = useState('');
  const [addType, setAddType] = useState('watts');
  const [addDuration, setAddDuration] = useState('');
  const [addReps, setAddReps] = useState('');
  const [addWeight, setAddWeight] = useState('');
  const [editId, setEditId] = useState(null);
  const [editDate, setEditDate] = useState('');
  const [editValue, setEditValue] = useState('');
  const [editType, setEditType] = useState('watts');
  const [editDuration, setEditDuration] = useState('');
  const [editReps, setEditReps] = useState('');
  const [editWeight, setEditWeight] = useState('');
  const [error, setError] = useState('');

  const sorted = (exercise.targetHistory || []).slice().sort((a, b) => b.date.localeCompare(a.date));

  const canAdd = isCycling ? (addValue !== '' || addDuration !== '')
    : isHolding ? addDuration !== ''
    : (addReps !== '' || addWeight !== '');

  function resetAdd() {
    setAdding(false); setAddDate(TODAY); setAddValue(''); setAddType('watts');
    setAddDuration(''); setAddReps(''); setAddWeight(''); setError('');
  }

  async function handleAdd() {
    if (!canAdd) return;
    setError('');
    try {
      const entry = { date: addDate };
      if (isCycling) {
        entry.value = addValue !== '' ? Number(addValue) : null;
        entry.type = addValue !== '' ? addType : null;
        entry.duration = addDuration !== '' ? Number(addDuration) : null;
      } else if (isHolding) {
        entry.duration = addDuration !== '' ? Number(addDuration) : null;
      } else {
        entry.reps = addReps !== '' ? Number(addReps) : null;
        entry.weight = addWeight !== '' ? Number(addWeight) : null;
      }
      await onAdd(entry);
      resetAdd();
    } catch (e) {
      setError(e.message);
    }
  }

  function startEdit(entry) {
    setEditId(entry.id);
    setEditDate(entry.date);
    setEditValue(entry.value != null ? String(entry.value) : '');
    setEditType(entry.type ?? 'watts');
    setEditDuration(entry.duration != null ? String(entry.duration) : '');
    setEditReps(entry.reps != null ? String(entry.reps) : '');
    setEditWeight(entry.weight != null ? String(entry.weight) : '');
    setError('');
  }

  async function handleUpdate() {
    const canSave = isCycling ? (editValue !== '' || editDuration !== '')
      : isHolding ? editDuration !== ''
      : (editReps !== '' || editWeight !== '');
    if (!canSave) return;
    setError('');
    try {
      const entryObj = { date: editDate };
      if (isCycling) {
        entryObj.value = editValue !== '' ? Number(editValue) : null;
        entryObj.type = editValue !== '' ? editType : null;
        entryObj.duration = editDuration !== '' ? Number(editDuration) : null;
      } else if (isHolding) {
        entryObj.duration = editDuration !== '' ? Number(editDuration) : null;
      } else {
        entryObj.reps = editReps !== '' ? Number(editReps) : null;
        entryObj.weight = editWeight !== '' ? Number(editWeight) : null;
      }
      await onUpdate(editId, entryObj);
      setEditId(null);
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
          Target History
        </span>
        {!adding && (
          <button className="btn btn-secondary btn-sm" onClick={() => { setAdding(true); setError(''); }}>
            + Add Target
          </button>
        )}
      </div>

      {error && <div style={{ color: 'var(--danger)', fontSize: 13, marginBottom: 8 }}>{error}</div>}

      {adding && (
        <div style={{ marginBottom: 10 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap', marginBottom: 8 }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label>Date</label>
              <input type="date" value={addDate} onChange={e => setAddDate(e.target.value)} style={{ width: 'auto' }} />
            </div>
            {isCycling && (<>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Wattage</label>
                <input
                  type="number" min="0"
                  value={addValue}
                  onChange={e => setAddValue(e.target.value)}
                  placeholder={addType === 'ftp_pct' ? '75' : '200'}
                  autoFocus
                />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Type</label>
                <TypeToggle value={addType} onChange={setAddType} />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>{durLabel}</label>
                <input type="number" min="0" step="0.5" value={addDuration} onChange={e => setAddDuration(e.target.value)} placeholder={durationUnit === 'sec' ? '30' : '20'} style={{ width: 80 }} />
              </div>
            </>)}
            {isHolding && (
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>{durLabel}</label>
                <input type="number" min="0" step="0.5" value={addDuration} onChange={e => setAddDuration(e.target.value)} placeholder={durationUnit === 'sec' ? '30' : '1'} autoFocus style={{ width: 100 }} />
              </div>
            )}
            {isLifting && (<>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Reps</label>
                <input type="number" min="0" value={addReps} onChange={e => setAddReps(e.target.value)} placeholder="10" autoFocus style={{ width: 80 }} />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Weight (kg)</label>
                <input type="number" min="0" step="0.5" value={addWeight} onChange={e => setAddWeight(e.target.value)} placeholder="60" style={{ width: 90 }} />
              </div>
            </>)}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-primary btn-sm" onClick={handleAdd} disabled={!canAdd}>Add</button>
            <button className="btn btn-secondary btn-sm" onClick={resetAdd}>Cancel</button>
          </div>
        </div>
      )}

      {sorted.length === 0 && !adding ? (
        <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>No target history. Add one above.</p>
      ) : (
        <div style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'var(--surface-2)' }}>
                <th style={th}>Date</th>
                {isCycling && <><th style={th}>Wattage</th><th style={th}>Computed</th><th style={th}>Duration ({durationUnit})</th></>}
                {isHolding && <th style={th}>Duration ({durationUnit})</th>}
                {isLifting && <><th style={th}>Reps</th><th style={th}>Weight</th></>}
                <th style={{ ...th, width: 120 }}></th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((entry, idx) => (
                editId === entry.id ? (
                  <tr key={entry.id} style={{ background: 'var(--surface-2)' }}>
                    <td style={td}>
                      <input type="date" value={editDate} onChange={e => setEditDate(e.target.value)} style={{ padding: '4px 8px', fontSize: 13, width: 'auto' }} />
                    </td>
                    {isCycling && (<>
                      <td style={td}>
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                          <input type="number" min="0" value={editValue} onChange={e => setEditValue(e.target.value)} style={{ padding: '4px 8px', fontSize: 13, width: 72 }} autoFocus />
                          <TypeToggle value={editType} onChange={setEditType} />
                        </div>
                      </td>
                      <td style={{ ...td, color: 'var(--text-muted)' }}>
                        {editType === 'ftp_pct' && editValue && ftp ? `${Math.round((Number(editValue) / 100) * ftp)} W` : '—'}
                      </td>
                      <td style={td}>
                        <input type="number" min="0" step="0.5" value={editDuration} onChange={e => setEditDuration(e.target.value)} style={{ padding: '4px 8px', fontSize: 13, width: 72 }} />
                      </td>
                    </>)}
                    {isHolding && (
                      <td style={td}>
                        <input type="number" min="0" step="0.5" value={editDuration} onChange={e => setEditDuration(e.target.value)} style={{ padding: '4px 8px', fontSize: 13, width: 80 }} autoFocus />
                      </td>
                    )}
                    {isLifting && (<>
                      <td style={td}>
                        <input type="number" min="0" value={editReps} onChange={e => setEditReps(e.target.value)} style={{ padding: '4px 8px', fontSize: 13, width: 72 }} autoFocus />
                      </td>
                      <td style={td}>
                        <input type="number" min="0" step="0.5" value={editWeight} onChange={e => setEditWeight(e.target.value)} style={{ padding: '4px 8px', fontSize: 13, width: 72 }} />
                      </td>
                    </>)}
                    <td style={{ ...td, textAlign: 'right' }}>
                      <button className="btn btn-primary btn-sm" onClick={handleUpdate}>Save</button>
                      {' '}
                      <button className="btn btn-secondary btn-sm" onClick={() => { setEditId(null); setError(''); }}>Cancel</button>
                    </td>
                  </tr>
                ) : (
                  <tr key={entry.id} style={{ borderTop: idx > 0 ? '1px solid var(--border)' : 'none' }}>
                    <td style={td}>{formatDate(entry.date)}</td>
                    {isCycling && (<>
                      <td style={{ ...td, fontWeight: 600 }}>
                        {entry.value != null
                          ? (entry.type === 'ftp_pct' ? `${entry.value}% FTP` : `${entry.value} W`)
                          : <span style={{ color: 'var(--text-muted)' }}>—</span>}
                      </td>
                      <td style={{ ...td, color: 'var(--text-muted)' }}>
                        {entry.type === 'ftp_pct'
                          ? (ftp ? `${Math.round((entry.value / 100) * ftp)} W` : <span title="Set FTP in Profile to compute">—</span>)
                          : '—'}
                      </td>
                      <td style={{ ...td, fontWeight: 600 }}>
                        {entry.duration != null ? `${entry.duration} ${durationUnit}` : <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>—</span>}
                      </td>
                    </>)}
                    {isHolding && (
                      <td style={{ ...td, fontWeight: 600 }}>
                        {entry.duration != null ? `${entry.duration} ${durationUnit}` : <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>—</span>}
                      </td>
                    )}
                    {isLifting && (<>
                      <td style={{ ...td, fontWeight: 600 }}>
                        {entry.reps != null ? entry.reps : <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>—</span>}
                      </td>
                      <td style={{ ...td, fontWeight: 600 }}>
                        {entry.weight != null ? `${entry.weight} kg` : <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>—</span>}
                      </td>
                    </>)}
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
  textAlign: 'left', padding: '7px 12px', fontSize: 12,
  fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.4px',
};
const td = { padding: '9px 12px', fontSize: 13 };

// ---- Edit modal (name + targets) ----
function EditModal({ exercise, ftp, onSaveExercise, onAddTarget, onUpdateTarget, onDeleteTarget, onClose }) {
  const [name, setName] = useState(exercise.name);
  const [exType, setExType] = useState(exercise.type ?? 'cycling');
  const [durationUnit, setDurationUnit] = useState(exercise.durationUnit ?? 'min');
  const [saved, setSaved] = useState(false);
  const timerRef = useRef(null);

  const hasDuration = exType !== 'lifting';

  async function handleSave() {
    const nameChanged = name.trim() && name !== exercise.name;
    const typeChanged = exType !== (exercise.type ?? 'cycling');
    const unitChanged = hasDuration && durationUnit !== (exercise.durationUnit ?? 'min');
    if (!nameChanged && !typeChanged && !unitChanged) return;
    await onSaveExercise(exercise.id, name.trim(), exType, hasDuration ? durationUnit : undefined);
    setSaved(true);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setSaved(false), 2000);
  }

  const isDirty = (name.trim() && name !== exercise.name)
    || exType !== (exercise.type ?? 'cycling')
    || (hasDuration && durationUnit !== (exercise.durationUnit ?? 'min'));

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ maxWidth: 640 }}>
        <div className="modal-header">
          <h2>Edit Exercise</h2>
          <button className="btn-ghost" onClick={onClose} style={{ fontSize: 20, lineHeight: 1 }}>×</button>
        </div>

        <div style={{ marginBottom: 20, paddingBottom: 20, borderBottom: '1px solid var(--border)' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto auto', gap: 12, marginBottom: 8, alignItems: 'flex-end' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label>Name</label>
              <input
                value={name}
                onChange={e => setName(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleSave()}
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label>Type</label>
              <TypeSelect value={exType} onChange={setExType} />
            </div>
            {hasDuration && (
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Duration Unit</label>
                <DurationUnitToggle value={durationUnit} onChange={setDurationUnit} />
              </div>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              className="btn btn-primary btn-sm"
              onClick={handleSave}
              disabled={!isDirty}
            >
              Save
            </button>
            {saved && <span style={{ color: 'var(--success)', fontSize: 13 }}>Saved ✓</span>}
          </div>
        </div>

        <TargetPanel
          exercise={exercise}
          ftp={ftp}
          onAdd={(entryObj) => onAddTarget(exercise.id, entryObj)}
          onUpdate={(tid, entryObj) => onUpdateTarget(exercise.id, tid, entryObj)}
          onDelete={(tid) => onDeleteTarget(exercise.id, tid)}
        />

        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
}

// ---- Exercise row ----
function ExerciseRow({ exercise, ftp, selected, onSelect, onEdit }) {
  const entry = currentEntry(exercise.targetHistory);
  return (
    <div className="list-item" style={{ gap: 12 }}>
      <input
        type="checkbox"
        checked={selected}
        onChange={e => onSelect(exercise.id, e.target.checked)}
        style={{ width: 16, height: 16, flexShrink: 0, cursor: 'pointer', accentColor: 'var(--accent)' }}
      />
      <div className="list-item-info">
        <span className="list-item-title">{exercise.name}</span>
      </div>
      <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 20, padding: '2px 8px', flexShrink: 0 }}>
        {typeLabel(exercise.type ?? 'cycling')}
      </span>
      <TargetLabel entry={entry} ftp={ftp} exerciseType={exercise.type ?? 'cycling'} durationUnit={exercise.durationUnit ?? 'min'} />
      <button className="btn btn-secondary btn-sm" onClick={() => onEdit(exercise)}>Edit</button>
    </div>
  );
}

// ---- Add exercise form ----
function AddExerciseForm({ ftp, onAdd, onCancel }) {
  const [name, setName] = useState('');
  const [exType, setExType] = useState('cycling');
  const [durationUnit, setDurationUnit] = useState('min');
  const [hasTarget, setHasTarget] = useState(false);
  const [targetValue, setTargetValue] = useState('');
  const [targetType, setTargetType] = useState('watts');
  const [targetDate, setTargetDate] = useState(TODAY);
  const [targetDuration, setTargetDuration] = useState('');
  const [targetReps, setTargetReps] = useState('');
  const [targetWeight, setTargetWeight] = useState('');

  const isCycling = exType === 'cycling' || exType === 'running';
  const isLifting = exType === 'lifting';
  const isHolding = exType === 'holding';
  const hasDuration = !isLifting;

  function handleSubmit() {
    if (!name.trim()) return;
    let initialTarget = null;
    if (hasTarget) {
      if (isCycling && (targetValue !== '' || targetDuration !== '')) {
        initialTarget = {
          date: targetDate,
          value: targetValue !== '' ? Number(targetValue) : null,
          type: targetValue !== '' ? targetType : null,
          duration: targetDuration !== '' ? Number(targetDuration) : null,
        };
      } else if (isHolding && targetDuration !== '') {
        initialTarget = { date: targetDate, duration: Number(targetDuration) };
      } else if (isLifting && (targetReps !== '' || targetWeight !== '')) {
        initialTarget = {
          date: targetDate,
          reps: targetReps !== '' ? Number(targetReps) : null,
          weight: targetWeight !== '' ? Number(targetWeight) : null,
        };
      }
    }
    onAdd(name.trim(), exType, hasDuration ? durationUnit : 'min', initialTarget);
  }

  const preview = hasTarget && targetValue && targetType === 'ftp_pct' && ftp
    ? Math.round((Number(targetValue) / 100) * ftp)
    : null;

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr auto auto', gap: 12, alignItems: 'flex-end' }}>
        <div className="form-group">
          <label>Name</label>
          <input
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="e.g. Tempo Ride"
            autoFocus
            onKeyDown={e => e.key === 'Enter' && !hasTarget && handleSubmit()}
          />
        </div>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label>Type</label>
          <TypeSelect value={exType} onChange={setExType} />
        </div>
        {hasDuration && (
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>Duration Unit</label>
            <DurationUnitToggle value={durationUnit} onChange={setDurationUnit} />
          </div>
        )}
      </div>
      <div style={{ marginBottom: 12 }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13, color: 'var(--text-muted)' }}>
          <input type="checkbox" checked={hasTarget} onChange={e => setHasTarget(e.target.checked)} />
          Set initial targets
        </label>
      </div>
      {hasTarget && (
        <div style={{ marginBottom: 16, display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>Date</label>
            <input type="date" value={targetDate} onChange={e => setTargetDate(e.target.value)} style={{ width: 'auto' }} />
          </div>
          {isCycling && (<>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label>Wattage{preview != null ? ` · ${preview} W` : ''}</label>
              <input type="number" min="0" value={targetValue} onChange={e => setTargetValue(e.target.value)} placeholder={targetType === 'ftp_pct' ? '75' : '200'} />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label>Type</label>
              <TypeToggle value={targetType} onChange={setTargetType} />
            </div>
            <div className="form-group" style={{ marginBottom: 0, maxWidth: 160 }}>
              <label>Duration ({durationUnit})</label>
              <input type="number" min="0" step="0.5" value={targetDuration} onChange={e => setTargetDuration(e.target.value)} placeholder={durationUnit === 'sec' ? '30' : '20'} />
            </div>
          </>)}
          {isHolding && (
            <div className="form-group" style={{ marginBottom: 0, maxWidth: 160 }}>
              <label>Duration ({durationUnit})</label>
              <input type="number" min="0" step="0.5" value={targetDuration} onChange={e => setTargetDuration(e.target.value)} placeholder={durationUnit === 'sec' ? '30' : '1'} />
            </div>
          )}
          {isLifting && (<>
            <div className="form-group" style={{ marginBottom: 0, maxWidth: 120 }}>
              <label>Reps</label>
              <input type="number" min="0" value={targetReps} onChange={e => setTargetReps(e.target.value)} placeholder="10" />
            </div>
            <div className="form-group" style={{ marginBottom: 0, maxWidth: 140 }}>
              <label>Weight (kg)</label>
              <input type="number" min="0" step="0.5" value={targetWeight} onChange={e => setTargetWeight(e.target.value)} placeholder="60" />
            </div>
          </>)}
        </div>
      )}
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="btn btn-primary" onClick={handleSubmit} disabled={!name.trim()}>Add</button>
        <button className="btn btn-secondary" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}

// ---- Main Exercises component ----
export default function Exercises() {
  const [exercises, setExercises] = useState([]);
  const [currentFtp, setCurrentFtp] = useState(null);
  const [adding, setAdding] = useState(false);
  const [editingExerciseId, setEditingExerciseId] = useState(null);
  const [selected, setSelected] = useState(new Set());
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showDashboard, setShowDashboard] = useState(false);

  useEffect(() => {
    Promise.all([api.getExercises(), api.getProfile()])
      .then(([exs, profile]) => {
        setExercises(exs);
        const sorted = (profile.ftpHistory || []).slice().sort((a, b) => b.date.localeCompare(a.date));
        const cur = sorted.find(e => e.date <= TODAY) ?? sorted[0];
        setCurrentFtp(cur?.value ?? null);
      })
      .catch(console.error);
  }, []);

  function handleSelect(id, checked) {
    setSelected(prev => {
      const next = new Set(prev);
      checked ? next.add(id) : next.delete(id);
      return next;
    });
    setConfirmDelete(false);
  }

  async function handleDeleteSelected() {
    await Promise.all([...selected].map(id => api.deleteExercise(id)));
    setExercises(prev => prev.filter(e => !selected.has(e.id)));
    setSelected(new Set());
    setConfirmDelete(false);
  }

  async function handleAdd(name, type, durationUnit, initialTarget) {
    const exercise = await api.createExercise({ name, type, durationUnit: durationUnit ?? 'min' });
    let created = exercise;
    if (initialTarget) {
      const entry = await api.upsertTarget(exercise.id, initialTarget);
      created = { ...exercise, targetHistory: [entry] };
    }
    setExercises(prev => [...prev, created]);
    setAdding(false);
  }

  async function handleSaveExercise(id, name, type, durationUnit) {
    const updated = await api.updateExercise(id, { name, type, ...(durationUnit != null ? { durationUnit } : {}) });
    setExercises(prev => prev.map(e => e.id === id ? { ...e, name: updated.name, type: updated.type, durationUnit: updated.durationUnit ?? e.durationUnit } : e));
  }

  async function handleAddTarget(exerciseId, entryObj) {
    const entry = await api.upsertTarget(exerciseId, entryObj);
    setExercises(prev => prev.map(e => {
      if (e.id !== exerciseId) return e;
      const filtered = e.targetHistory.filter(t => t.id !== entry.id && t.date !== entry.date);
      return { ...e, targetHistory: [...filtered, entry] };
    }));
  }

  async function handleUpdateTarget(exerciseId, tid, entryObj) {
    const entry = await api.updateTarget(exerciseId, tid, entryObj);
    setExercises(prev => prev.map(e => {
      if (e.id !== exerciseId) return e;
      return { ...e, targetHistory: e.targetHistory.map(t => t.id === tid ? entry : t) };
    }));
  }

  async function handleDeleteTarget(exerciseId, tid) {
    await api.deleteTarget(exerciseId, tid);
    setExercises(prev => prev.map(e => {
      if (e.id !== exerciseId) return e;
      return { ...e, targetHistory: e.targetHistory.filter(t => t.id !== tid) };
    }));
  }

  const editingExercise = exercises.find(e => e.id === editingExerciseId) ?? null;

  return (
    <div>
      <div className="section-header">
        <h2>Exercises</h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {selected.size > 0 && (
            confirmDelete ? (
              <>
                <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                  Delete {selected.size} exercise{selected.size !== 1 ? 's' : ''}?
                </span>
                <button className="btn btn-danger btn-sm" onClick={handleDeleteSelected}>Confirm</button>
                <button className="btn btn-secondary btn-sm" onClick={() => setConfirmDelete(false)}>Cancel</button>
              </>
            ) : (
              <button className="btn btn-danger btn-sm" onClick={() => setConfirmDelete(true)}>
                Delete {selected.size} selected
              </button>
            )
          )}
          <button className="btn btn-secondary" onClick={() => setShowDashboard(true)}>
            Dashboard
          </button>
          {!adding && (
            <button className="btn btn-primary" onClick={() => setAdding(true)}>
              + Add Exercise
            </button>
          )}
        </div>
      </div>

      {adding && (
        <AddExerciseForm
          ftp={currentFtp}
          onAdd={handleAdd}
          onCancel={() => setAdding(false)}
        />
      )}

      {exercises.length === 0 && !adding ? (
        <div className="empty-state">
          <p>No exercises yet. Add one to get started.</p>
          <button className="btn btn-primary" onClick={() => setAdding(true)}>
            + Add Exercise
          </button>
        </div>
      ) : (
        <div className="item-list">
          {exercises.map(exercise => (
            <ExerciseRow
              key={exercise.id}
              exercise={exercise}
              ftp={currentFtp}
              selected={selected.has(exercise.id)}
              onSelect={handleSelect}
              onEdit={ex => { setEditingExerciseId(ex.id); setConfirmDelete(false); }}
            />
          ))}
        </div>
      )}

      {showDashboard && (
        <ExerciseDashboard
          exercises={exercises}
          onClose={() => setShowDashboard(false)}
        />
      )}

      {editingExercise && (
        <EditModal
          exercise={editingExercise}
          ftp={currentFtp}
          onSaveExercise={handleSaveExercise}
          onAddTarget={handleAddTarget}
          onUpdateTarget={handleUpdateTarget}
          onDeleteTarget={handleDeleteTarget}
          onClose={() => setEditingExerciseId(null)}
        />
      )}
    </div>
  );
}
