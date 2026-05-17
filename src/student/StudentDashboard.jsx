// StudentDashboard.jsx - Complete Example Implementation
// This is a full working example showing how to integrate Progress & Levels

import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import ProgressLevels from './ProgressLevels';
import TaskLevels from './TaskLevels';
import { CheckCircle2 } from 'lucide-react';
import './StudentDashboard.css';

const StudentDashboard = ({ studentId = 'test-student-id' }) => {
  const navigate = useNavigate();
  const [studentData, setStudentData] = useState({
    name: 'John Doe',
    email: 'john@school.com',
    balance: 2450,
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showTaskLevels, setShowTaskLevels] = useState(false);

  useEffect(() => {
    // Optional: Fetch student data from API
    const fetchStudentData = async () => {
      setLoading(true);
      try {
        // const response = await fetch(`/api/student/${studentId}`);
        // const data = await response.json();
        // setStudentData(data);
      } catch (err) {
        setError(err.message);
        console.error('Error fetching student data:', err);
      } finally {
        setLoading(false);
      }
    };

    // Uncomment if you want to fetch from API
    // fetchStudentData();
  }, [studentId]);

  if (loading) {
    return <div className="loading">Loading dashboard...</div>;
  }

  if (error) {
    return <div className="error">Error: {error}</div>;
  }

  // Show TaskLevels page when tasks button is clicked
  if (showTaskLevels) {
    return <TaskLevels studentId={studentId} onBack={() => setShowTaskLevels(false)} />;
  }

  return (
    <div className="student-dashboard">
      {/* Header Section */}
      <header className="dashboard-header">
        <div className="header-content">
          <h1>Welcome back, {studentData.name}! 👋</h1>
          <p className="header-subtitle">Track your progress and earn rewards</p>
        </div>
      </header>

      {/* Main Content */}
      <main className="dashboard-main">
        {/* Top Row - Progress & Quick Stats */}
        <section className="dashboard-grid-primary">
          {/* Progress & Levels Card */}
          <div className="dashboard-card-wrapper">
            <ProgressLevels 
              studentId={studentId} 
              studentData={studentData}
            />
          </div>

          {/* Wallet Card */}
          <div className="dashboard-card-wrapper">
            <div className="quick-stats-card">
              <div className="stat-header">
                <span className="stat-icon">💳</span>
                <h3>Your Balance</h3>
              </div>
              <div className="stat-amount">${studentData.balance}</div>
              <div className="stat-actions">
                <button className="stat-btn">Add Money</button>
                <button className="stat-btn secondary">History</button>
              </div>
            </div>
          </div>
        </section>

        {/* Middle Row - Quick Actions */}
        <section className="quick-actions-section">
          <h3 className="section-title">Quick Access</h3>
          <div className="actions-grid">
            <button 
              className="action-btn tasks-btn"
              onClick={() => setShowTaskLevels(true)}
            >
              <span className="action-icon">✅</span>
              <span>Tasks</span>
            </button>
            
            <button className="action-btn">
              <span className="action-icon">🍽️</span>
              <span>Canteen</span>
            </button>
            <button className="action-btn">
              <span className="action-icon">📚</span>
              <span>Library</span>
            </button>
            <button className="action-btn">
              <span className="action-icon">✏️</span>
              <span>Stationery</span>
            </button>
            <button className="action-btn">
              <span className="action-icon">🎓</span>
              <span>Attendance</span>
            </button>
          </div>
        </section>

        {/* Bottom Row - Recent Transactions */}
        <section className="recent-section">
          <h3 className="section-title">Recent Transactions</h3>
          <div className="transactions-list">
            <div className="transaction-item">
              <div className="transaction-info">
                <span className="transaction-icon">🍽️</span>
                <div>
                  <p className="transaction-name">Canteen Purchase</p>
                  <p className="transaction-time">2 hours ago</p>
                </div>
              </div>
              <span className="transaction-amount">-$15.50</span>
            </div>

            <div className="transaction-item">
              <div className="transaction-info">
                <span className="transaction-icon">✏️</span>
                <div>
                  <p className="transaction-name">Stationery Supplies</p>
                  <p className="transaction-time">1 day ago</p>
                </div>
              </div>
              <span className="transaction-amount">-$8.75</span>
            </div>

            <div className="transaction-item">
              <div className="transaction-info">
                <span className="transaction-icon">🎁</span>
                <div>
                  <p className="transaction-name">Reward Bonus</p>
                  <p className="transaction-time">3 days ago</p>
                </div>
              </div>
              <span className="transaction-amount success">+$10.00</span>
            </div>

            <div className="transaction-item">
              <div className="transaction-info">
                <span className="transaction-icon">📚</span>
                <div>
                  <p className="transaction-name">Library Fine Paid</p>
                  <p className="transaction-time">5 days ago</p>
                </div>
              </div>
              <span className="transaction-amount">-$2.50</span>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};

export default StudentDashboard;
