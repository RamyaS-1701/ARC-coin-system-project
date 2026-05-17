import React, { useState, useEffect } from 'react';
import { CheckCircle2, Lock, ArrowRight, Zap } from 'lucide-react';
import './TaskLevels.css';

const TaskLevels = ({ studentId = 'test-student-id', onBack }) => {
  const [taskData, setTaskData] = useState({
    tasksUnlocked: false,
    currentLevel: 'Bronze',
    currentLevelIndex: 0,
    totalCoins: 450,
    levelProgress: 0,
    levels: [
      {
        id: 1,
        name: 'Bronze',
        icon: '🟢',
        requiredCoins: 0,
        minCoins: 0,
        maxCoins: 999,
        tasks: [
          'Complete first attendance',
          'Make first canteen purchase',
          'Visit library',
        ],
        unlocked: true,
        completed: false,
      },
      {
        id: 2,
        name: 'Silver',
        icon: '🔵',
        requiredCoins: 1000,
        minCoins: 1000,
        maxCoins: 2499,
        tasks: [
          'Maintain 90% attendance',
          'Complete 5 canteen transactions',
          'Borrow 3 library books',
        ],
        unlocked: false,
        completed: false,
      },
      {
        id: 3,
        name: 'Gold',
        icon: '🟣',
        requiredCoins: 2500,
        minCoins: 2500,
        maxCoins: 4999,
        tasks: [
          'Perfect attendance (100%)',
          'Complete 10 canteen transactions',
          'Return all borrowed books',
        ],
        unlocked: false,
        completed: false,
      },
      {
        id: 4,
        name: 'Platinum',
        icon: '🟡',
        requiredCoins: 5000,
        minCoins: 5000,
        maxCoins: 9999,
        tasks: [
          'Maintain perfect attendance for semester',
          'Complete 20 canteen transactions',
          'Active library member',
        ],
        unlocked: false,
        completed: false,
      },
    ],
  });

  const [selectedLevel, setSelectedLevel] = useState(0);
  const [showLevels, setShowLevels] = useState(false);

  useEffect(() => {
    // In a real app, fetch task data from API
    const fetchTaskData = async () => {
      try {
        // const response = await fetch(`/api/student/${studentId}/tasks`);
        // const data = await response.json();
        // setTaskData(data);
      } catch (error) {
        console.error('Error fetching task data:', error);
      }
    };

    // fetchTaskData();
  }, [studentId]);

  return (
    <div className="task-levels-container">
      {/* Header */}
      <div className="task-levels-header">
        <div className="header-content">
          <button className="back-btn" onClick={onBack}>
            ← Back
          </button>
          <div>
            <h1>Task Levels</h1>
            <p className="header-subtitle">Complete activities to unlock levels and earn rewards</p>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="task-levels-main">
        {/* Progress Bar */}
        <div className="progress-section">
          <div className="progress-header">
            <span className="progress-label">Current Level: {taskData.currentLevel}</span>
            <span className="progress-coins">💰 {taskData.totalCoins} coins</span>
          </div>
          <div className="progress-bar-wrapper">
            <div className="progress-bar">
              <div
                className="progress-fill"
                style={{ width: `${taskData.levelProgress}%` }}
              />
            </div>
            <span className="progress-text">{taskData.levelProgress}% to next level</span>
          </div>
        </div>

        {/* Empty State or Levels View */}
        {!showLevels && !taskData.tasksUnlocked ? (
          <section className="empty-state-section">
            <div className="empty-state-card">
              <div className="empty-state-icon">📋</div>
              <h2 className="empty-state-title">No tasks unlocked yet</h2>
              <p className="empty-state-description">
                Complete activities to unlock levels and earn rewards
              </p>
              <button
                className="empty-state-btn"
                onClick={() => setShowLevels(true)}
              >
                <CheckCircle2 size={18} />
                View Levels
                <ArrowRight size={18} />
              </button>
            </div>
          </section>
        ) : (
          <section className="levels-section">
            <div className="levels-header">
              <h2>Available Levels</h2>
              <p>Unlock tasks by completing activities</p>
            </div>

            <div className="levels-grid">
              {taskData.levels.map((level, index) => (
                <div
                  key={level.id}
                  className={`level-card ${
                    index === taskData.currentLevelIndex ? 'current-level' : ''
                  } ${!level.unlocked ? 'locked-level' : ''}`}
                  onClick={() => level.unlocked && setSelectedLevel(index)}
                >
                  {!level.unlocked && (
                    <div className="lock-badge">
                      <Lock size={20} />
                    </div>
                  )}

                  <div className="level-icon">{level.icon}</div>
                  <h3 className="level-name">{level.name}</h3>
                  <p className="level-requirement">
                    {level.requiredCoins.toLocaleString()} coins
                  </p>

                  {index === taskData.currentLevelIndex && (
                    <div className="current-badge">CURRENT</div>
                  )}
                </div>
              ))}
            </div>

            {/* Level Details Panel */}
            <div className="level-details-panel">
              <div className="details-header">
                <div className="details-icon">{taskData.levels[selectedLevel].icon}</div>
                <div>
                  <h3>{taskData.levels[selectedLevel].name} Level</h3>
                  <p>
                    Requires {taskData.levels[selectedLevel].requiredCoins.toLocaleString()} coins
                  </p>
                </div>
              </div>

              <div className="tasks-list">
                <h4 className="tasks-title">📝 Tasks to Complete</h4>
                <ul className="tasks-items">
                  {taskData.levels[selectedLevel].tasks.map((task, idx) => (
                    <li key={idx} className="task-item">
                      <span className="task-checkbox">☐</span>
                      {task}
                    </li>
                  ))}
                </ul>
              </div>

              {!taskData.levels[selectedLevel].unlocked && (
                <div className="locked-info">
                  <Lock size={16} />
                  <p>Earn more coins to unlock this level</p>
                </div>
              )}
            </div>
          </section>
        )}
      </main>
    </div>
  );
};

export default TaskLevels;
