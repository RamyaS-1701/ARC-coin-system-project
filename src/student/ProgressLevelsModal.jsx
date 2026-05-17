import React, { useState } from 'react';
import { X, Lock, Star, Zap, Crown, Award, TrendingUp } from 'lucide-react';
import './ProgressLevels.css';

const ProgressLevelsModal = ({ levelData, onClose }) => {
  const [selectedLevel, setSelectedLevel] = useState(levelData.currentLevelIndex);

  const getLevelColor = (levelName) => {
    const colors = {
      Bronze: '#CD7F32',
      Silver: '#C0C0C0',
      Gold: '#FFD700',
      Platinum: '#E5E4E2',
    };
    return colors[levelName] || '#6B7280';
  };

  const getAchievementIcon = (icon) => {
    const icons = {
      star: <Star size={20} />,
      zap: <Zap size={20} />,
      crown: <Crown size={20} />,
      legend: <Award size={20} />,
    };
    return icons[icon] || <Star size={20} />;
  };

  return (
    <>
      <div className="levels-modal-overlay" onClick={onClose} />
      
      <div className="levels-modal">
        {/* Header */}
        <div className="modal-header">
          <div className="header-title">
            <h2>Your Progress Journey</h2>
            <p>Unlock rewards as you climb the levels</p>
          </div>
          <button className="close-btn" onClick={onClose}>
            <X size={24} />
          </button>
        </div>

        {/* Coins Display */}
        <div className="coins-display">
          <div className="coins-badge">
            <span className="coins-label">Total EduCoins</span>
            <div className="coins-amount">
              <span className="coin-icon">💰</span>
              <span className="coin-value">{levelData.totalCoins.toLocaleString()}</span>
            </div>
          </div>
        </div>

        {/* Levels Grid */}
        <div className="levels-grid">
          {levelData.levels.map((level, index) => (
            <div
              key={index}
              className={`level-card ${
                index === levelData.currentLevelIndex ? 'current-level' : ''
              } ${index < levelData.currentLevelIndex ? 'completed-level' : ''} ${
                !level.unlocked ? 'locked-level' : ''
              }`}
              onClick={() => level.unlocked && setSelectedLevel(index)}
              style={{
                '--level-color': getLevelColor(level.name),
              }}
            >
              {!level.unlocked && (
                <div className="lock-overlay">
                  <Lock size={32} />
                </div>
              )}

              <div className="level-header">
                <div className="level-number">{index + 1}</div>
                {index === levelData.currentLevelIndex && (
                  <span className="current-badge">Current</span>
                )}
                {index < levelData.currentLevelIndex && (
                  <span className="completed-badge">
                    <Star size={14} fill="currentColor" />
                    Completed
                  </span>
                )}
              </div>

              <div className="level-name">{level.name}</div>
              <div className="level-coins">{level.requiredCoins.toLocaleString()} coins</div>

              {index === levelData.currentLevelIndex && (
                <div className="progress-bar-container">
                  <div className="progress-bar">
                    <div
                      className="progress-fill"
                      style={{ width: `${levelData.progressPercentage}%` }}
                    />
                  </div>
                  <span className="progress-label">{levelData.progressPercentage}%</span>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Level Details Panel */}
        <div className="level-details-panel">
          <div className="details-header">
            <div className="details-level-info">
              <div 
                className="details-level-badge"
                style={{ backgroundColor: getLevelColor(levelData.levels[selectedLevel].name) }}
              >
                {selectedLevel + 1}
              </div>
              <div>
                <h3>{levelData.levels[selectedLevel].name}</h3>
                <p>Requires {levelData.levels[selectedLevel].requiredCoins.toLocaleString()} coins</p>
              </div>
            </div>
          </div>

          <div className="benefits-section">
            <h4 className="benefits-title">
              <TrendingUp size={18} />
              Unlockable Benefits
            </h4>
            <ul className="benefits-list">
              {levelData.levels[selectedLevel].benefits.map((benefit, idx) => (
                <li key={idx} className="benefit-item">
                  <span className="benefit-dot" />
                  {benefit}
                </li>
              ))}
            </ul>
          </div>

          {!levelData.levels[selectedLevel].unlocked && (
            <div className="locked-info">
              <Lock size={16} />
              <p>Earn more coins to unlock this level</p>
            </div>
          )}
        </div>

        {/* Achievements Section */}
        <div className="achievements-section">
          <h4 className="achievements-title">
            <Award size={18} />
            Achievements
          </h4>
          <div className="achievements-grid">
            {levelData.achievements.map((achievement) => (
              <div
                key={achievement.id}
                className={`achievement-item ${
                  achievement.unlocked ? 'unlocked' : 'locked'
                }`}
              >
                <div className="achievement-icon">
                  {achievement.unlocked ? (
                    getAchievementIcon(achievement.icon)
                  ) : (
                    <Lock size={20} />
                  )}
                </div>
                <p className="achievement-name">{achievement.name}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Footer CTA */}
        <div className="modal-footer">
          <p className="footer-text">Keep earning coins to level up and unlock exclusive rewards!</p>
        </div>
      </div>
    </>
  );
};

export default ProgressLevelsModal;
