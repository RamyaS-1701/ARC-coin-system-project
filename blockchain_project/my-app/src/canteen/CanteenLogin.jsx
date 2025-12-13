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
        // success — redirect to canteen page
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
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
      <div className="w-full max-w-md bg-white rounded-lg shadow p-6">
        <h1 className="text-2xl font-semibold mb-2">Canteen Staff Login</h1>
        <p className="text-sm text-gray-500 mb-4">Sign in to open the canteen scanner and process student purchases.</p>
        <form onSubmit={handleSubmit}>
          <label className="block text-sm font-medium text-gray-700">Username</label>
          <input value={username} onChange={(e)=>setUsername(e.target.value)} className="mt-1 mb-3 block w-full rounded border p-2" />

          <label className="block text-sm font-medium text-gray-700">Password</label>
          <input type="password" value={password} onChange={(e)=>setPassword(e.target.value)} className="mt-1 mb-3 block w-full rounded border p-2" />

          {error && <div className="text-sm text-red-600 mb-2">{error}</div>}

          <button type="submit" className="w-full bg-blue-600 text-white py-2 rounded">Sign in</button>
        </form>
      </div>
    </div>
  );
}
