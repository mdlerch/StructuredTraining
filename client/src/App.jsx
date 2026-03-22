import { useState, useEffect } from 'react';
import Sessions from './components/Sessions.jsx';
import Exercises from './components/Exercises.jsx';
import Profile from './components/Profile.jsx';
import Login from './components/Login.jsx';
import { api, getToken, clearToken } from './api.js';

const TABS = [
  { id: 'sessions', label: 'Sessions' },
  { id: 'exercises', label: 'Exercises' },
  { id: 'profile', label: 'Profile' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState('sessions');
  const [username, setUsername] = useState(null); // null = not checked yet, false = logged out
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setUsername(false);
      setAuthChecked(true);
      return;
    }
    api.me()
      .then(data => setUsername(data.username))
      .catch(() => { clearToken(); setUsername(false); })
      .finally(() => setAuthChecked(true));
  }, []);

  useEffect(() => {
    function handleExpired() { setUsername(false); }
    window.addEventListener('auth:expired', handleExpired);
    return () => window.removeEventListener('auth:expired', handleExpired);
  }, []);

  async function handleLogout() {
    try { await api.logout(); } catch (_) {}
    clearToken();
    setUsername(false);
  }

  if (!authChecked) return null;

  if (!username) {
    return <Login onLogin={name => setUsername(name)} />;
  }

  return (
    <>
      <header className="app-header">
        <div className="app-header-row">
          <div>
            <h1>Exercise Tracker</h1>
            <p>Track your structured training</p>
          </div>
          <div className="app-header-user">
            <span className="header-username">{username}</span>
            <button className="btn btn-secondary btn-sm" onClick={handleLogout}>Sign out</button>
          </div>
        </div>
      </header>

      <nav className="tabs">
        {TABS.map(tab => (
          <button
            key={tab.id}
            className={`tab-btn${activeTab === tab.id ? ' active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {activeTab === 'sessions' && <Sessions />}
      {activeTab === 'exercises' && <Exercises />}
      {activeTab === 'profile' && <Profile username={username} />}
    </>
  );
}
