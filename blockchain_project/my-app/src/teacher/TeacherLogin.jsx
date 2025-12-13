import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './TeacherLogin.css';

const TeacherLogin = () => {
  const [studentId, setStudentId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const handleLogin = (e) => {
    e.preventDefault();

    if (studentId.trim() && password.trim()) {
      // on successful login navigate to the teacher profile page
      navigate(`/teacher/${studentId}`);
    } else {
      setError('Please enter Teacher ID and Password.');
    }
  };

  return (
    <div className="login-container">
      <div className="left-panel">
        <img
          src="https://upload.wikimedia.org/wikipedia/en/e/e0/RNS_Institute_of_Technology_logo.png"
          alt="RNSIT Logo"
          className="logo"
        />
        <h1>RNS INSTITUTE OF TECHNOLOGY</h1>
        <p>An Autonomous Institute under VTU</p>
        <p>Channasandra, Bangalore - 560098</p>
        <p>www.rnsit.ac.in</p>
        <div className="notice-box">
          <h3>Notice Board</h3>
          <p>Welcome to the preview of the new mobile-friendly parent portal</p>
        </div>
      </div>

      <div className="right-panel">
        <img
          src="https://cdn-icons-png.flaticon.com/512/1077/1077012.png"
          alt="Teacher Icon"
          className="student-icon"
        />
        <h2>Teacher Login</h2>
        <form className="login-form" onSubmit={handleLogin}>
          <label>Teacher ID</label>
          <input
            type="text"
            placeholder="Enter your Teacher ID"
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

          <button type="submit">LOGIN</button>
          {error && <p className="error-message">{error}</p>}
        </form>
      </div>
    </div>
  );
};

export default TeacherLogin;
