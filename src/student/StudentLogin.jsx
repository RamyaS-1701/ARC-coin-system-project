import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './StudentLogin.css';
import { getApiBaseUrl } from '../utils/apiBase';

const StudentLogin = () => {
  const [studentId, setStudentId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleLogin = (e) => {
    e.preventDefault();
    setError('');
    if (!studentId.trim() || !password.trim()) {
      setError('Please enter Student ID and Password.');
      return;
    }

    (async () => {
      setLoading(true);
      try {
        const apiBase = getApiBaseUrl();
        const r = await fetch(`${apiBase}/api/admin/student/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ studentId: studentId.trim(), password: password.trim() })
        });

        // if response is not JSON (e.g. HTML from dev server), surface helpful message
        const ct = r.headers.get('content-type') || '';
        if (!ct.includes('application/json')) {
          const text = await r.text();
          console.error('Login response was not JSON:', text.slice(0, 500));
          setError('Unexpected response from server (not JSON). Check server logs.');
          return;
        }
        const data = await r.json();
        if (!data || !data.success) {
          setError(data && data.message ? data.message : 'Invalid ID or password');
          return;
        }

        // Choose identifier to fetch authoritative student record: prefer _id returned by login, otherwise roll
        const returned = data.student || {};
        const identifier = returned._id || returned.roll || studentId.trim();

        // Fetch fresh student details from backend (this endpoint omits password)
        try {
          const apiBase = getApiBaseUrl();
          const rr = await fetch(`${apiBase}/api/admin/student/${encodeURIComponent(identifier)}`);

          const ct2 = rr.headers.get('content-type') || '';
          if (!ct2.includes('application/json')) {
            const txt = await rr.text();
            console.error('Student detail response not JSON:', txt.slice(0,500));
            setError('Unexpected response fetching student details (not JSON)');
            return;
          }
          const payload = await rr.json();
          if (rr.ok && payload && payload.success && payload.student) {
            try { localStorage.setItem('student', JSON.stringify(payload.student)); } catch (e) {}
            navigate('/student');
            return;
          }
          // If fetch didn't return fresh data, fall back to what login returned
          if (returned && Object.keys(returned).length) {
            try { localStorage.setItem('student', JSON.stringify(returned)); } catch (e) {}
            navigate('/student');
            return;
          }

          setError(payload && payload.message ? payload.message : 'Failed to load student details');
        } catch (fetchErr) {
          console.error('Error fetching student after login', fetchErr);
          // fallback to storing returned student if present
          if (returned && Object.keys(returned).length) {
            try { localStorage.setItem('student', JSON.stringify(returned)); } catch (e) {}
            navigate('/student');
            return;
          }
          setError('Server error while fetching student details');
        }
      } catch (err) {
        console.error('Login error', err);
        setError('Server error during login');
      } finally {
        setLoading(false);
      }
    })();
  };

  return (
    <div className="login-container">
      <div className="left-panel">
        <img
          src="https://gyaanarth.com/wp-content/uploads/2022/06/69371587_113373146697972_1942403185863819264_n.png"
          alt="CMRIT Logo"
          className="logo"
        />
      
        <p>CMR Institute of Technology</p>
        <p>AECS LAYOUT, Bangalore - 560037</p>
        <p>https://www.cmrit.ac.in/</p>
        <div className="notice-box">
          <h3>Notice Board</h3>
          <p>Welcome to the preview of the new mobile-friendly parent portal</p>
        </div>
      </div>

      <div className="right-panel">
        <img
          src="https://cdn-icons-png.flaticon.com/512/3135/3135755.png"
          alt="Student Icon"
          className="student-icon"
        />
        <h2>Login to Your Account</h2>
        <form className="login-form" onSubmit={handleLogin}>
          <label>Student ID</label>
          <input
            type="text"
            placeholder="Enter your Student ID"
            value={studentId}
            onChange={(e) => setStudentId(e.target.value)}
          />

          <label>Password</label>
          <input
            type="password"
            placeholder="Enter your Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          <button type="submit" disabled={loading}>{loading ? 'Logging in…' : 'LOGIN'}</button>
          {error && <p className="error-message">{error}</p>}
        </form>
      </div>
    </div>
  );
};

export default StudentLogin;
