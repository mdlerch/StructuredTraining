const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 3001;
const DB_PATH = path.join(__dirname, 'data', 'db.json');

app.use(cors());
app.use(express.json());

function readDb() {
  return JSON.parse(fs.readFileSync(DB_PATH, 'utf-8'));
}

function writeDb(data) {
  fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2));
}

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// --- Auth ---

function requireAuth(req, res, next) {
  const auth = req.headers['authorization'];
  if (!auth || !auth.startsWith('Bearer ')) return res.status(401).json({ error: 'Unauthorized' });
  const token = auth.slice(7);
  const db = readDb();
  const userId = db.tokens[token];
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });
  const user = db.users.find(u => u.id === userId);
  if (!user) return res.status(401).json({ error: 'Unauthorized' });
  req.userId = userId;
  req.token = token;
  next();
}

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body;
  const db = readDb();
  const user = db.users.find(u => u.username === username && u.password === password);
  if (!user) return res.status(401).json({ error: 'Invalid username or password' });
  const token = generateId() + generateId();
  db.tokens[token] = user.id;
  writeDb(db);
  res.json({ token, username: user.username });
});

app.post('/api/auth/logout', requireAuth, (req, res) => {
  const db = readDb();
  delete db.tokens[req.token];
  writeDb(db);
  res.status(204).end();
});

app.post('/api/auth/register', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Username and password required' });
  const db = readDb();
  if (db.users.find(u => u.username === username)) {
    return res.status(409).json({ error: 'Username already taken' });
  }
  const user = {
    id: generateId(),
    username,
    password,
    data: { exercises: [], sessions: [], profile: { ftpHistory: [], weightHistory: [] } },
  };
  db.users.push(user);
  const token = generateId() + generateId();
  db.tokens[token] = user.id;
  writeDb(db);
  res.status(201).json({ token, username: user.username });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  const db = readDb();
  const user = db.users.find(u => u.id === req.userId);
  res.json({ username: user.username });
});

app.put('/api/auth/password', requireAuth, (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!newPassword) return res.status(400).json({ error: 'New password required' });
  const db = readDb();
  const user = db.users.find(u => u.id === req.userId);
  if (user.password !== currentPassword) return res.status(401).json({ error: 'Current password is incorrect' });
  user.password = newPassword;
  writeDb(db);
  res.status(204).end();
});

// --- User prefs ---

app.get('/api/prefs', requireAuth, (req, res) => {
  const db = readDb();
  const user = db.users.find(u => u.id === req.userId);
  res.json(user.prefs || { weightUnit: 'kg' });
});

app.put('/api/prefs', requireAuth, (req, res) => {
  const db = readDb();
  const user = db.users.find(u => u.id === req.userId);
  user.prefs = { ...(user.prefs || {}), ...req.body };
  writeDb(db);
  res.json(user.prefs);
});

// --- Data export / import ---

app.get('/api/data/export', requireAuth, (req, res) => {
  const db = readDb();
  const userData = getUserData(db, req.userId);
  res.json(userData);
});

app.post('/api/data/import', requireAuth, (req, res) => {
  const incoming = req.body;
  if (!incoming || !Array.isArray(incoming.exercises) || !Array.isArray(incoming.sessions) || !incoming.profile) {
    return res.status(400).json({ error: 'Invalid data format' });
  }
  const db = readDb();
  const user = db.users.find(u => u.id === req.userId);
  user.data = {
    exercises: incoming.exercises,
    sessions: incoming.sessions,
    profile: incoming.profile,
  };
  writeDb(db);
  res.status(204).end();
});

// Helper: get the current user's data object (mutable reference into db)
function getUserData(db, userId) {
  return db.users.find(u => u.id === userId).data;
}

// --- Profile ---

function migrateProfile(profile) {
  if (!profile.ftpHistory) {
    profile.ftpHistory = profile.ftp != null
      ? [{ id: generateId(), date: new Date().toISOString().slice(0, 10), value: profile.ftp }]
      : [];
    delete profile.ftp;
  }
  if (!profile.weightHistory) {
    profile.weightHistory = profile.weight != null
      ? [{ id: generateId(), date: new Date().toISOString().slice(0, 10), value: profile.weight }]
      : [];
    delete profile.weight;
  }
}

function sortedHistory(history) {
  return history.slice().sort((a, b) => a.date.localeCompare(b.date));
}

app.get('/api/profile', requireAuth, (req, res) => {
  const db = readDb();
  const userData = getUserData(db, req.userId);
  migrateProfile(userData.profile);
  writeDb(db);
  res.json({
    ftpHistory: sortedHistory(userData.profile.ftpHistory),
    weightHistory: sortedHistory(userData.profile.weightHistory),
  });
});

app.post('/api/profile/:metric', requireAuth, (req, res) => {
  const { metric } = req.params;
  const key = metric === 'ftp' ? 'ftpHistory' : metric === 'weight' ? 'weightHistory' : null;
  if (!key) return res.status(400).json({ error: 'Invalid metric' });

  const db = readDb();
  const userData = getUserData(db, req.userId);
  migrateProfile(userData.profile);
  const { date, value } = req.body;
  const existing = userData.profile[key].find(e => e.date === date);
  if (existing) {
    existing.value = value;
    writeDb(db);
    res.json(existing);
  } else {
    const entry = { id: generateId(), date, value };
    userData.profile[key].push(entry);
    writeDb(db);
    res.status(201).json(entry);
  }
});

app.put('/api/profile/:metric/:id', requireAuth, (req, res) => {
  const { metric, id } = req.params;
  const key = metric === 'ftp' ? 'ftpHistory' : metric === 'weight' ? 'weightHistory' : null;
  if (!key) return res.status(400).json({ error: 'Invalid metric' });

  const db = readDb();
  const userData = getUserData(db, req.userId);
  migrateProfile(userData.profile);
  const idx = userData.profile[key].findIndex(e => e.id === id);
  if (idx === -1) return res.status(404).json({ error: 'Not found' });

  const { date, value } = req.body;
  const conflict = date !== userData.profile[key][idx].date && userData.profile[key].find(e => e.date === date);
  if (conflict) return res.status(409).json({ error: 'An entry already exists for that date' });

  userData.profile[key][idx] = { ...userData.profile[key][idx], date, value };
  writeDb(db);
  res.json(userData.profile[key][idx]);
});

app.delete('/api/profile/:metric/:id', requireAuth, (req, res) => {
  const { metric, id } = req.params;
  const key = metric === 'ftp' ? 'ftpHistory' : metric === 'weight' ? 'weightHistory' : null;
  if (!key) return res.status(400).json({ error: 'Invalid metric' });

  const db = readDb();
  const userData = getUserData(db, req.userId);
  migrateProfile(userData.profile);
  userData.profile[key] = userData.profile[key].filter(e => e.id !== id);
  writeDb(db);
  res.status(204).end();
});

// --- Exercises ---

function migrateExercise(ex) {
  if (!ex.targetHistory) {
    ex.targetHistory = ex.targetWattage != null
      ? [{ id: generateId(), date: new Date().toISOString().slice(0, 10), value: ex.targetWattage, type: 'watts', duration: null }]
      : [];
    delete ex.targetWattage;
  }
  if (ex.targetDurationHistory) {
    const durByDate = {};
    ex.targetDurationHistory.forEach(d => { durByDate[d.date] = d.value; });
    ex.targetHistory.forEach(t => {
      if (!('duration' in t)) t.duration = durByDate[t.date] ?? null;
    });
    const wattageDates = new Set(ex.targetHistory.map(t => t.date));
    ex.targetDurationHistory.forEach(d => {
      if (!wattageDates.has(d.date)) {
        ex.targetHistory.push({ id: generateId(), date: d.date, value: null, type: null, duration: d.value });
      }
    });
    delete ex.targetDurationHistory;
  }
  ex.targetHistory.forEach(t => {
    if (!('duration' in t)) t.duration = null;
    if (!('reps' in t)) t.reps = null;
    if (!('weight' in t)) t.weight = null;
  });
  if (!ex.type) ex.type = 'cycling';
  if (!ex.durationUnit) ex.durationUnit = 'min';
}

function migrateExercises(exercises) {
  exercises.forEach(migrateExercise);
}

app.get('/api/exercises', requireAuth, (req, res) => {
  const db = readDb();
  const userData = getUserData(db, req.userId);
  migrateExercises(userData.exercises);
  writeDb(db);
  res.json(userData.exercises);
});

app.post('/api/exercises', requireAuth, (req, res) => {
  const db = readDb();
  const userData = getUserData(db, req.userId);
  migrateExercises(userData.exercises);
  const { name, type, durationUnit } = req.body;
  const exercise = { id: generateId(), name, type: type || 'cycling', durationUnit: durationUnit || 'min', targetHistory: [] };
  userData.exercises.push(exercise);
  writeDb(db);
  res.status(201).json(exercise);
});

app.put('/api/exercises/:id', requireAuth, (req, res) => {
  const db = readDb();
  const userData = getUserData(db, req.userId);
  migrateExercises(userData.exercises);
  const idx = userData.exercises.findIndex(e => e.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  if (req.body.name != null) userData.exercises[idx].name = req.body.name;
  if (req.body.type != null) userData.exercises[idx].type = req.body.type;
  if (req.body.durationUnit != null) userData.exercises[idx].durationUnit = req.body.durationUnit;
  writeDb(db);
  res.json(userData.exercises[idx]);
});

app.delete('/api/exercises/:id', requireAuth, (req, res) => {
  const db = readDb();
  const userData = getUserData(db, req.userId);
  userData.exercises = userData.exercises.filter(e => e.id !== req.params.id);
  writeDb(db);
  res.status(204).end();
});

app.post('/api/exercises/:id/target', requireAuth, (req, res) => {
  const db = readDb();
  const userData = getUserData(db, req.userId);
  migrateExercises(userData.exercises);
  const ex = userData.exercises.find(e => e.id === req.params.id);
  if (!ex) return res.status(404).json({ error: 'Not found' });

  const { date, value, type, duration, reps, weight } = req.body;
  const existing = ex.targetHistory.find(t => t.date === date);
  if (existing) {
    existing.value = value ?? null;
    existing.type = type ?? null;
    existing.duration = duration ?? null;
    existing.reps = reps ?? null;
    existing.weight = weight ?? null;
    writeDb(db);
    return res.json(existing);
  }
  const entry = { id: generateId(), date, value: value ?? null, type: type ?? null, duration: duration ?? null, reps: reps ?? null, weight: weight ?? null };
  ex.targetHistory.push(entry);
  writeDb(db);
  res.status(201).json(entry);
});

app.put('/api/exercises/:id/target/:tid', requireAuth, (req, res) => {
  const db = readDb();
  const userData = getUserData(db, req.userId);
  migrateExercises(userData.exercises);
  const ex = userData.exercises.find(e => e.id === req.params.id);
  if (!ex) return res.status(404).json({ error: 'Not found' });

  const idx = ex.targetHistory.findIndex(t => t.id === req.params.tid);
  if (idx === -1) return res.status(404).json({ error: 'Not found' });

  const { date, value, type, duration, reps, weight } = req.body;
  const conflict = date !== ex.targetHistory[idx].date && ex.targetHistory.find(t => t.date === date);
  if (conflict) return res.status(409).json({ error: 'An entry already exists for that date' });

  ex.targetHistory[idx] = { ...ex.targetHistory[idx], date, value: value ?? null, type: type ?? null, duration: duration ?? null, reps: reps ?? null, weight: weight ?? null };
  writeDb(db);
  res.json(ex.targetHistory[idx]);
});

app.delete('/api/exercises/:id/target/:tid', requireAuth, (req, res) => {
  const db = readDb();
  const userData = getUserData(db, req.userId);
  const ex = userData.exercises.find(e => e.id === req.params.id);
  if (!ex) return res.status(404).json({ error: 'Not found' });
  ex.targetHistory = (ex.targetHistory || []).filter(t => t.id !== req.params.tid);
  writeDb(db);
  res.status(204).end();
});

// --- Sessions ---

app.get('/api/sessions', requireAuth, (req, res) => {
  const db = readDb();
  const userData = getUserData(db, req.userId);
  res.json(userData.sessions);
});

function buildSessionGroups(groups) {
  return (groups || []).map(g => ({
    id: g.id || generateId(),
    exerciseId: g.exerciseId ?? null,
    blocks: (g.blocks || []).map(b => ({ id: b.id || generateId(), ...b })),
  }));
}

app.post('/api/sessions', requireAuth, (req, res) => {
  const db = readDb();
  const userData = getUserData(db, req.userId);
  let session;
  if (req.body.compound) {
    session = {
      id: generateId(),
      name: req.body.name ?? null,
      date: req.body.date,
      compound: true,
      notes: req.body.notes ?? null,
      groups: buildSessionGroups(req.body.groups),
    };
  } else {
    session = {
      id: generateId(),
      ...req.body,
      blocks: (req.body.blocks || []).map(b => ({ id: generateId(), ...b })),
    };
  }
  userData.sessions.push(session);
  writeDb(db);
  res.status(201).json(session);
});

app.put('/api/sessions/:id', requireAuth, (req, res) => {
  const db = readDb();
  const userData = getUserData(db, req.userId);
  const idx = userData.sessions.findIndex(s => s.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  if (req.body.compound) {
    userData.sessions[idx] = {
      id: req.params.id,
      name: req.body.name ?? null,
      date: req.body.date,
      compound: true,
      notes: req.body.notes ?? null,
      groups: buildSessionGroups(req.body.groups),
    };
  } else {
    userData.sessions[idx] = {
      id: req.params.id,
      name: req.body.name ?? null,
      date: req.body.date,
      exerciseId: req.body.exerciseId ?? null,
      notes: req.body.notes ?? null,
      blocks: (req.body.blocks || []).map(b => ({ id: b.id || generateId(), ...b })),
    };
  }
  writeDb(db);
  res.json(userData.sessions[idx]);
});

app.delete('/api/sessions/:id', requireAuth, (req, res) => {
  const db = readDb();
  const userData = getUserData(db, req.userId);
  userData.sessions = userData.sessions.filter(s => s.id !== req.params.id);
  writeDb(db);
  res.status(204).end();
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
