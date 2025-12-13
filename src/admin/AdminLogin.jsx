import React, { useState } from 'react';
import './AdminLogin.css';
import { useNavigate } from 'react-router-dom';
import { getApiBaseUrl } from '../utils/apiBase';

const AdminLogin = () => {
  const [adminId, setAdminId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e.preventDefault();
    if (adminId.trim() && password.trim()) {
      try {
        // Call backend API to verify admin credentials
        const apiBase = getApiBaseUrl();
        const response = await fetch(`${apiBase}/api/admin/login`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ adminId, password }),
        });
        const result = await response.json();
        if (result.success) {
          // If backend indicates this is a stationary admin, send them to stationary dashboard
          if (result.role === 'stationary') {
            navigate('/stationary');
            return;
          }
          // default admin dashboard
          navigate("/admin/dashboard");
        } else {
          setError("Invalid Admin ID or Password.");
        }
      } catch (err) {
        setError("Server error. Please try again later.");
      }
    } else {
      setError("Please enter Admin ID and Password.");
    }
  };

  return (
    <div className="login-container">
      <div className="left-panel">
        <img
          src="https://cdn-icons-png.flaticon.com/512/3135/3135715.png"
          alt="Admin Icon"
          className="student-icon"
        />
        <h2>Admin Login</h2>
        <form className="login-form" onSubmit={handleLogin}>
          <label htmlFor="adminId">Admin ID</label>
          <input
            id="adminId"
            name="adminId"
            type="text"
            placeholder="Enter your Admin ID"
            value={adminId}
            onChange={(e) => setAdminId(e.target.value)}
            aria-label="Admin ID"
          />

          <label htmlFor="adminPassword">Password</label>
          <input
            id="adminPassword"
            name="adminPassword"
            type="password"
            placeholder="Enter your Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-label="Password"
          />

          <button type="submit" title="Login Button">LOGIN</button>
          {error && <p className="error-message">{error}</p>}
        </form>
      </div>
    </div>
  );
};

export default AdminLogin;
