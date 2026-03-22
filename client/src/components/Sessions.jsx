import { useState, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import { api } from '../api.js';
import SessionForm from './SessionForm.jsx';

function formatDate(dateStr) {
  // Parse as local date to avoid timezone shift
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-US', {
    weekday: 'short', year: 'numeric', month: 'short', day: 'numeric',
  });
}

function blockSummary(blocks) {
  if (!blocks?.length) return 'No blocks';
  const total = blocks.reduce((sum, b) => sum + (b.duration || 0), 0);
  const avgW = blocks.filter(b => b.wattage).reduce((sum, b) => sum + b.wattage, 0) / blocks.filter(b => b.wattage).length;
  let parts = [`${blocks.length} block${blocks.length !== 1 ? 's' : ''}`];
  if (total > 0) parts.push(`${total} min`);
  if (avgW > 0) parts.push(`~${Math.round(avgW)} W avg`);
  return parts.join(' · ');
}

function compoundSummary(session, getExerciseName) {
  const groups = session.groups || [];
  const names = groups.map(g => getExerciseName(g.exerciseId)).join(', ');
  const totalSets = groups.reduce((sum, g) => sum + (g.blocks?.length || 0), 0);
  const parts = [names];
  if (totalSets > 0) parts.push(`${totalSets} set${totalSets !== 1 ? 's' : ''}`);
  return parts.join(' · ');
}

function NotesModal({ session, onClose }) {
  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ maxWidth: 620 }}>
        <div className="modal-header">
          <h2>{session.name || formatDate(session.date)}</h2>
          <button className="btn-ghost" onClick={onClose} style={{ fontSize: 20, lineHeight: 1 }}>×</button>
        </div>
        <div className="markdown-preview">
          <ReactMarkdown>{session.notes}</ReactMarkdown>
        </div>
        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}

export default function Sessions() {
  const [sessions, setSessions] = useState([]);
  const [exercises, setExercises] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [editingSession, setEditingSession] = useState(null);
  const [currentFtp, setCurrentFtp] = useState(null);
  const [selected, setSelected] = useState(new Set());
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [previewSession, setPreviewSession] = useState(null);

  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10);
    Promise.all([api.getSessions(), api.getExercises(), api.getProfile()])
      .then(([s, e, profile]) => {
        setSessions(s.slice().sort((a, b) => b.date.localeCompare(a.date)));
        setExercises(e);
        const sorted = (profile.ftpHistory || []).slice().sort((a, b) => b.date.localeCompare(a.date));
        const cur = sorted.find(entry => entry.date <= today) ?? sorted[0];
        setCurrentFtp(cur?.value ?? null);
      })
      .catch(console.error);
  }, []);

  function exerciseName(id) {
    return exercises.find(e => e.id === id)?.name ?? '—';
  }

  async function handleSave(data) {
    if (editingSession) {
      const updated = await api.updateSession(editingSession.id, data);
      setSessions(prev =>
        prev.map(s => s.id === editingSession.id ? updated : s)
            .sort((a, b) => b.date.localeCompare(a.date))
      );
    } else {
      const created = await api.createSession(data);
      setSessions(prev => [created, ...prev].sort((a, b) => b.date.localeCompare(a.date)));
    }
    setShowForm(false);
    setEditingSession(null);
  }

  function handleSelect(id, checked) {
    setSelected(prev => {
      const next = new Set(prev);
      checked ? next.add(id) : next.delete(id);
      return next;
    });
    setConfirmDelete(false);
  }

  async function handleDeleteSelected() {
    await Promise.all([...selected].map(id => api.deleteSession(id)));
    setSessions(prev => prev.filter(s => !selected.has(s.id)));
    setSelected(new Set());
    setConfirmDelete(false);
  }

  function openEdit(session) {
    setEditingSession(session);
    setShowForm(true);
    setConfirmDelete(false);
  }

  function closeForm() {
    setShowForm(false);
    setEditingSession(null);
  }

  return (
    <div>
      <div className="section-header">
        <h2>Sessions</h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {selected.size > 0 && (
            confirmDelete ? (
              <>
                <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                  Delete {selected.size} session{selected.size !== 1 ? 's' : ''}?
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
          <button className="btn btn-primary" onClick={() => setShowForm(true)}>
            + New Session
          </button>
        </div>
      </div>

      {sessions.length === 0 ? (
        <div className="empty-state">
          <p>No sessions yet. Create your first workout.</p>
          <button className="btn btn-primary" onClick={() => setShowForm(true)}>
            + New Session
          </button>
        </div>
      ) : (
        <div className="item-list">
          {sessions.map(session => (
            <div key={session.id} className="list-item" style={{ gap: 12 }}>
              <input
                type="checkbox"
                checked={selected.has(session.id)}
                onChange={e => handleSelect(session.id, e.target.checked)}
                style={{ width: 16, height: 16, flexShrink: 0, cursor: 'pointer', accentColor: 'var(--accent)' }}
              />
              <div className="list-item-info">
                <span className="list-item-title">
                  {session.name || formatDate(session.date)}
                </span>
                <span className="list-item-meta">
                  {session.name ? `${formatDate(session.date)} · ` : ''}
                  {session.compound
                    ? compoundSummary(session, exerciseName)
                    : `${exerciseName(session.exerciseId)} · ${blockSummary(session.blocks)}`
                  }
                </span>
              </div>
              {session.compound && <span className="compound-badge">Compound</span>}
              <div className="list-item-actions">
                {session.notes && (
                  <button className="btn btn-secondary btn-sm" onClick={() => setPreviewSession(session)}>
                    Notes
                  </button>
                )}
                <button className="btn btn-secondary btn-sm" onClick={() => openEdit(session)}>
                  Edit
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {previewSession && (
        <NotesModal session={previewSession} onClose={() => setPreviewSession(null)} />
      )}

      {showForm && (
        <SessionForm
          session={editingSession}
          exercises={exercises}
          ftp={currentFtp}
          onSave={handleSave}
          onCancel={closeForm}
        />
      )}
    </div>
  );
}
