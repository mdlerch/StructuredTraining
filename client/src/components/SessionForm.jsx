import { useState } from 'react';

const TODAY = new Date().toISOString().slice(0, 10);

function currentEntry(history) {
  const sorted = (history || []).slice().sort((a, b) => b.date.localeCompare(a.date));
  return sorted.find(e => e.date <= TODAY) ?? sorted[0] ?? null;
}

function targetDefaults(exerciseId, exercises, ftp) {
  const ex = exercises.find(e => e.id === exerciseId);
  if (!ex) return {};
  const entry = currentEntry(ex.targetHistory);
  if (!entry) return {};
  const defaults = {};
  if (entry.value != null) {
    if (entry.type === 'ftp_pct') defaults.wattage = ftp ? String(Math.round((entry.value / 100) * ftp)) : '';
    else defaults.wattage = String(entry.value);
  }
  if (entry.duration != null) defaults.duration = String(entry.duration);
  return defaults;
}

function emptyBlock(defaults = {}) {
  return {
    _key: Math.random().toString(36).slice(2),
    duration: '',
    wattage: '',
    reps: '',
    weight: '',
    ...defaults,
  };
}

function normalizeBlock(b) {
  return {
    _key: b.id || Math.random().toString(36).slice(2),
    id: b.id,
    duration: b.duration != null ? String(b.duration) : '',
    wattage: b.wattage != null ? String(b.wattage) : '',
    reps: b.reps != null ? String(b.reps) : '',
    weight: b.weight != null ? String(b.weight) : '',
  };
}

const BLOCK_LABEL = { cycling: 'Block', holding: 'Rep', lifting: 'Set', running: 'Block' };
const ADD_LABEL   = { cycling: '+ Add Block', holding: '+ Add Rep', lifting: '+ Add Set', running: '+ Add Block' };

function serializeBlocks(blocks, exerciseType) {
  switch (exerciseType) {
    case 'holding':
      return blocks
        .filter(b => b.duration !== '')
        .map(({ id, duration }) => ({ ...(id ? { id } : {}), duration: Number(duration) }));
    case 'lifting':
      return blocks
        .filter(b => b.reps !== '' || b.weight !== '')
        .map(({ id, reps, weight }) => ({
          ...(id ? { id } : {}),
          reps: reps !== '' ? Number(reps) : null,
          weight: weight !== '' ? Number(weight) : null,
        }));
    default: // cycling, running
      return blocks
        .filter(b => b.duration !== '' || b.wattage !== '')
        .map(({ id, duration, wattage }) => ({
          ...(id ? { id } : {}),
          duration: duration !== '' ? Number(duration) : null,
          wattage: wattage !== '' ? Number(wattage) : null,
        }));
  }
}

function newKey() {
  return Math.random().toString(36).slice(2);
}

// Renders the block rows for one exercise section (shared by single and compound mode)
function BlockRows({ blocks, exerciseType, durationUnit, blockLabel, onUpdate, onDuplicate, onRemove }) {
  const durLabel = `Duration (${durationUnit})`;
  return (
    <>
      {blocks.map((block, idx) => (
        <div key={block._key} className="block-number" style={{ marginBottom: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 500 }}>
              {blockLabel} {idx + 1}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <button className="btn btn-secondary btn-sm" onClick={() => onDuplicate(block._key)}>
                Duplicate
              </button>
              {blocks.length > 1 && (
                <button
                  className="btn-ghost"
                  style={{ fontSize: 16, lineHeight: 1, padding: '0 4px' }}
                  onClick={() => onRemove(block._key)}
                >
                  ×
                </button>
              )}
            </div>
          </div>

          {(exerciseType === 'cycling' || exerciseType === 'running') && (
            <div className="block-row-fields">
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>{durLabel}</label>
                <input
                  type="number" min="0" step="0.5"
                  value={block.duration}
                  onChange={e => onUpdate(block._key, 'duration', e.target.value)}
                  placeholder="20"
                />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Wattage (W)</label>
                <input
                  type="number" min="0"
                  value={block.wattage}
                  onChange={e => onUpdate(block._key, 'wattage', e.target.value)}
                  placeholder="200"
                />
              </div>
            </div>
          )}

          {exerciseType === 'holding' && (
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label>{durLabel}</label>
              <input
                type="number" min="0" step="0.5"
                value={block.duration}
                onChange={e => onUpdate(block._key, 'duration', e.target.value)}
                placeholder="1"
              />
            </div>
          )}

          {exerciseType === 'lifting' && (
            <div className="block-row-fields">
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Reps</label>
                <input
                  type="number" min="0"
                  value={block.reps}
                  onChange={e => onUpdate(block._key, 'reps', e.target.value)}
                  placeholder="10"
                />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Weight (kg)</label>
                <input
                  type="number" min="0" step="0.5"
                  value={block.weight}
                  onChange={e => onUpdate(block._key, 'weight', e.target.value)}
                  placeholder="60"
                />
              </div>
            </div>
          )}
        </div>
      ))}
    </>
  );
}

export default function SessionForm({ session, exercises, ftp, onSave, onCancel }) {
  const isEdit = !!session;

  const [name, setName] = useState(session?.name ?? '');
  const [date, setDate] = useState(session?.date ?? TODAY);
  const [notes, setNotes] = useState(session?.notes ?? '');
  const [compound, setCompound] = useState(session?.compound ?? false);

  // Non-compound state
  const [exerciseId, setExerciseId] = useState(session?.exerciseId ?? '');
  const [blocks, setBlocks] = useState(() => {
    if (!session?.compound && session?.blocks?.length) return session.blocks.map(normalizeBlock);
    const defaults = targetDefaults(session?.exerciseId ?? '', exercises, ftp);
    return [emptyBlock(defaults)];
  });

  // Compound state
  const [groups, setGroups] = useState(() => {
    if (session?.compound && session.groups?.length) {
      return session.groups.map(g => ({
        _key: g.id || newKey(),
        id: g.id,
        exerciseId: g.exerciseId ?? '',
        blocks: g.blocks?.length ? g.blocks.map(normalizeBlock) : [emptyBlock()],
      }));
    }
    return [{ _key: newKey(), exerciseId: '', blocks: [emptyBlock()] }];
  });

  // Derived (non-compound)
  const selectedExercise = exercises.find(e => e.id === exerciseId);
  const exerciseType = selectedExercise?.type ?? 'cycling';
  const durationUnit = selectedExercise?.durationUnit ?? 'min';

  function handleCompoundToggle(checked) {
    if (checked) {
      // Carry current single-exercise state into first group
      setGroups([{ _key: newKey(), exerciseId, blocks }]);
    } else {
      // Restore first group's state into single-exercise
      const g = groups[0];
      if (g) { setExerciseId(g.exerciseId); setBlocks(g.blocks); }
    }
    setCompound(checked);
  }

  // Non-compound block handlers
  function updateBlock(key, field, value) {
    setBlocks(prev => prev.map(b => b._key === key ? { ...b, [field]: value } : b));
  }
  function addBlock() {
    const defaults = targetDefaults(exerciseId, exercises, ftp);
    setBlocks(prev => [...prev, emptyBlock(defaults)]);
  }
  function duplicateBlock(key) {
    setBlocks(prev => {
      const idx = prev.findIndex(b => b._key === key);
      const copy = { ...prev[idx], _key: newKey(), id: undefined };
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      return next;
    });
  }
  function removeBlock(key) {
    setBlocks(prev => prev.filter(b => b._key !== key));
  }
  function handleExerciseChange(newId) {
    const oldType = exercises.find(e => e.id === exerciseId)?.type ?? 'cycling';
    const newType = exercises.find(e => e.id === newId)?.type ?? 'cycling';
    const defaults = targetDefaults(newId, exercises, ftp);
    setExerciseId(newId);
    if (newType !== oldType) {
      setBlocks([emptyBlock(defaults)]);
    } else {
      setBlocks(prev => prev.map(b => ({
        ...b,
        wattage: b.wattage === '' ? (defaults.wattage ?? '') : b.wattage,
        duration: b.duration === '' ? (defaults.duration ?? '') : b.duration,
      })));
    }
  }

  // Compound group handlers
  function addGroup() {
    setGroups(prev => [...prev, { _key: newKey(), exerciseId: '', blocks: [emptyBlock()] }]);
  }
  function removeGroup(gKey) {
    setGroups(prev => prev.filter(g => g._key !== gKey));
  }
  function updateGroupExercise(gKey, newId) {
    setGroups(prev => prev.map(g => {
      if (g._key !== gKey) return g;
      const oldType = exercises.find(e => e.id === g.exerciseId)?.type ?? 'cycling';
      const newType = exercises.find(e => e.id === newId)?.type ?? 'cycling';
      const defaults = targetDefaults(newId, exercises, ftp);
      if (newType !== oldType) {
        return { ...g, exerciseId: newId, blocks: [emptyBlock(defaults)] };
      }
      return {
        ...g,
        exerciseId: newId,
        blocks: g.blocks.map(b => ({
          ...b,
          wattage: b.wattage === '' ? (defaults.wattage ?? '') : b.wattage,
          duration: b.duration === '' ? (defaults.duration ?? '') : b.duration,
        })),
      };
    }));
  }
  function updateGroupBlock(gKey, bKey, field, value) {
    setGroups(prev => prev.map(g => g._key !== gKey ? g : {
      ...g, blocks: g.blocks.map(b => b._key === bKey ? { ...b, [field]: value } : b),
    }));
  }
  function addGroupBlock(gKey) {
    setGroups(prev => prev.map(g => {
      if (g._key !== gKey) return g;
      const defaults = targetDefaults(g.exerciseId, exercises, ftp);
      return { ...g, blocks: [...g.blocks, emptyBlock(defaults)] };
    }));
  }
  function duplicateGroupBlock(gKey, bKey) {
    setGroups(prev => prev.map(g => {
      if (g._key !== gKey) return g;
      const idx = g.blocks.findIndex(b => b._key === bKey);
      const copy = { ...g.blocks[idx], _key: newKey(), id: undefined };
      const next = [...g.blocks];
      next.splice(idx + 1, 0, copy);
      return { ...g, blocks: next };
    }));
  }
  function removeGroupBlock(gKey, bKey) {
    setGroups(prev => prev.map(g => g._key !== gKey ? g : {
      ...g, blocks: g.blocks.filter(b => b._key !== bKey),
    }));
  }

  function handleSubmit() {
    if (compound) {
      onSave({
        name: name.trim() || null,
        date,
        compound: true,
        notes: notes.trim() || null,
        groups: groups.map(g => ({
          ...(g.id ? { id: g.id } : {}),
          exerciseId: g.exerciseId || null,
          blocks: serializeBlocks(g.blocks, exercises.find(e => e.id === g.exerciseId)?.type ?? 'cycling'),
        })),
      });
    } else {
      onSave({
        name: name.trim() || null,
        date,
        exerciseId: exerciseId || null,
        notes: notes.trim() || null,
        blocks: serializeBlocks(blocks, exerciseType),
      });
    }
  }

  const canSubmit = date.trim() !== '';
  const blockLabel = BLOCK_LABEL[exerciseType] ?? 'Block';
  const addLabel = ADD_LABEL[exerciseType] ?? '+ Add Block';

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onCancel()}>
      <div className="modal" style={{ maxWidth: compound ? 640 : 580 }}>
        <div className="modal-header">
          <h2>{isEdit ? 'Edit Session' : 'New Session'}</h2>
          <button className="btn-ghost" onClick={onCancel} style={{ fontSize: 20, lineHeight: 1 }}>×</button>
        </div>

        <div className="form-group">
          <label>Name <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(optional)</span></label>
          <input
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="e.g. Tuesday intervals"
          />
        </div>

        <div className="form-group">
          <label>Date</label>
          <input type="date" value={date} onChange={e => setDate(e.target.value)} />
        </div>

        <div className="form-group">
          <label style={{
            display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer',
            textTransform: 'none', letterSpacing: 0, fontSize: 13, fontWeight: 500, color: 'var(--text)',
          }}>
            <input type="checkbox" checked={compound} onChange={e => handleCompoundToggle(e.target.checked)} />
            Compound Session
            <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 400 }}>(multiple exercises)</span>
          </label>
        </div>

        {compound ? (
          <div>
            {groups.map((group, gIdx) => {
              const gExercise = exercises.find(e => e.id === group.exerciseId);
              const gType = gExercise?.type ?? 'cycling';
              const gDurUnit = gExercise?.durationUnit ?? 'min';
              const gBlockLabel = BLOCK_LABEL[gType] ?? 'Block';
              const gAddLabel = ADD_LABEL[gType] ?? '+ Add Block';
              return (
                <div key={group._key} style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '12px 14px', marginBottom: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                    <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                      Exercise {gIdx + 1}
                    </span>
                    {groups.length > 1 && (
                      <button
                        className="btn-ghost"
                        style={{ fontSize: 16, lineHeight: 1, padding: '0 4px' }}
                        onClick={() => removeGroup(group._key)}
                      >
                        ×
                      </button>
                    )}
                  </div>

                  <div className="form-group">
                    <label>Exercise</label>
                    <select value={group.exerciseId} onChange={e => updateGroupExercise(group._key, e.target.value)}>
                      <option value="">— Select exercise —</option>
                      {exercises.map(ex => (
                        <option key={ex.id} value={ex.id}>{ex.name}</option>
                      ))}
                    </select>
                  </div>

                  <div className="blocks-section" style={{ marginTop: 4 }}>
                    <div className="blocks-header">
                      <h3>{gBlockLabel}s</h3>
                      <button className="btn btn-secondary btn-sm" onClick={() => addGroupBlock(group._key)}>
                        {gAddLabel}
                      </button>
                    </div>
                    <BlockRows
                      blocks={group.blocks}
                      exerciseType={gType}
                      durationUnit={gDurUnit}
                      blockLabel={gBlockLabel}
                      onUpdate={(bKey, field, val) => updateGroupBlock(group._key, bKey, field, val)}
                      onDuplicate={bKey => duplicateGroupBlock(group._key, bKey)}
                      onRemove={bKey => removeGroupBlock(group._key, bKey)}
                    />
                  </div>
                </div>
              );
            })}
            <button className="btn btn-secondary btn-sm" style={{ marginBottom: 16 }} onClick={addGroup}>
              + Add Exercise
            </button>
          </div>
        ) : (
          <>
            <div className="form-group">
              <label>Exercise Type</label>
              <select value={exerciseId} onChange={e => handleExerciseChange(e.target.value)}>
                <option value="">— Select exercise —</option>
                {exercises.map(ex => (
                  <option key={ex.id} value={ex.id}>{ex.name}</option>
                ))}
              </select>
            </div>

            <div className="blocks-section">
              <div className="blocks-header">
                <h3>{blockLabel}s</h3>
                <button className="btn btn-secondary btn-sm" onClick={addBlock}>{addLabel}</button>
              </div>
              <BlockRows
                blocks={blocks}
                exerciseType={exerciseType}
                durationUnit={durationUnit}
                blockLabel={blockLabel}
                onUpdate={updateBlock}
                onDuplicate={duplicateBlock}
                onRemove={removeBlock}
              />
            </div>
          </>
        )}

        <div className="form-group" style={{ marginTop: 20 }}>
          <label>
            Notes <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(optional · markdown supported)</span>
          </label>
          <textarea
            value={notes}
            onChange={e => setNotes(e.target.value)}
            placeholder="How did it feel? Any observations..."
            rows={4}
            style={{ resize: 'vertical' }}
          />
        </div>

        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onCancel}>Cancel</button>
          <button className="btn btn-primary" onClick={handleSubmit} disabled={!canSubmit}>
            {isEdit ? 'Save Changes' : 'Create Session'}
          </button>
        </div>
      </div>
    </div>
  );
}
