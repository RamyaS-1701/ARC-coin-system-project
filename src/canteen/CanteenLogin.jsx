import React, { useState } from 'react';
import './CanteenLogin.css';
import { useNavigate } from 'react-router-dom';

export default function CanteenLogin(){
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const API_BASE = import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? 'http://localhost:5000' : `${window.location.protocol}//${window.location.hostname}:5000`);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!username.trim() || !password.trim()) {
      setError('Please enter username and password');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/canteen/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: username.trim(), password: password })
      });
      if (!res.ok) {
        if (res.status === 401) setError('Invalid id or password');
        else setError('Login failed. Please try again');
        setLoading(false);
        return;
      }
      const data = await res.json();
      if (data && data.success) {
        navigate('/canteen');
      } else {
        setError(data?.message || 'Invalid id or password');
      }
    } catch (err) {
      console.error('Login error', err);
      setError('Network error. Check server.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-container">
      <div className="left-panel">
        <div className="logo-box">🍽️</div>
        <h1>Canteen Management</h1>
        <p>CMR Institute of Technology</p>
        <p>Process student purchases efficiently</p>
        <div className="notice-box">
          <h3>Notice Board</h3>
          <p>Sign in to the canteen system to scan QR codes, process transactions, and manage orders.</p>
        </div>
      </div>

      <div className="right-panel">
        <div className="staff-icon">🍳</div>
        <h2>Canteen Staff Login</h2>
        <form className="login-form" onSubmit={handleSubmit}>
          <label>Username</label>
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Enter your Username"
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
