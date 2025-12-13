import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './LibrarianLogin.css';

export default function LibrarianLogin(){
  const [id, setId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const API_BASE = import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? 'http://localhost:5000' : `${window.location.protocol}//${window.location.hostname}:5000`);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!id.trim() || !password) { setError('Enter id and password'); return; }
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/library/login`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: id.trim(), password })
      }).catch(()=>null);
      if (res) {
        if (!res.ok) {
          const j = await res.json().catch(()=>({message:'Login failed'}));
          setError(j.message || 'Invalid credentials');
          setLoading(false);
          return;
        }
        navigate('/library');
        return;
      }
      navigate('/library');
    } catch (err) {
      console.error('Librarian login error', err);
      setError('Network error');
    } finally { setLoading(false); }
  };

  return (
    <div className="login-container">
      <div className="left-panel">
        <div className="logo-box">📚</div>
        <h1>Library Management</h1>
        <p>CMR Institute of Technology</p>
        <p>Manage books, issuance and returns</p>
        <div className="notice-box">
          <h3>Notice Board</h3>
          <p>Sign in to the library system to manage book inventory, track issuance, and monitor penalties.</p>
        </div>
      </div>

      <div className="right-panel">
        <div className="librarian-icon">👨‍💼</div>
        <h2>Librarian Login</h2>
        <form className="login-form" onSubmit={handleSubmit}>
          <label>Staff ID</label>
          <input
            type="text"
            value={id}
            onChange={(e) => setId(e.target.value)}
            placeholder="Enter your Staff ID"
            required
          />

          <label>Password</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your Password"
            required
          />

          <button type="submit" disabled={loading}>
            {loading ? 'Signing in...' : 'LOGIN'}
          </button>

          {error && <p className="error-message">{error}</p>}

          <div className="back-link">
            <a href="/">Back to Home</a>
          </div>
        </form>
      </div>
    </div>
  );
}
