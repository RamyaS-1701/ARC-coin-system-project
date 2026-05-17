import React, { useState, useEffect } from 'react';
import { Trophy, Coins, Lock, Star, Zap } from 'lucide-react';
import ProgressLevelsModal from './ProgressLevelsModal';
import './ProgressLevels.css';

const ProgressLevels = ({ studentId, studentData = {} }) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [levelData, setLevelData] = useState({
    currentLevel: 'Silver',
    currentLevelIndex: 1,
    totalCoins: 2450,
    progressPercentage: 65,
    levels: [
      {
        name: 'Bronze',
        icon: 'bronze',
        requiredCoins: 0,
        minCoins: 0,
        maxCoins: 999,
        benefits: ['Basic rewards', 'Standard support', 'Access to events'],
        unlocked: true,
        completed: true,
      },
      {
        name: 'Silver',
        icon: 'silver',
        requiredCoins: 1000,
        minCoins: 1000,
        maxCoins: 2499,
        benefits: ['Enhanced rewards', 'Priority support', 'Special access'],
        unlocked: true,
        completed: false,
      },
      {
        name: 'Gold',
        icon: 'gold',
        requiredCoins: 2500,
        minCoins: 2500,
        maxCoins: 4999,
        benefits: ['Premium rewards', 'VIP support', 'Exclusive perks'],
        unlocked: false,
        completed: false,
      },
      {
        name: 'Platinum',
        icon: 'platinum',
        requiredCoins: 5000,
        minCoins: 5000,
        maxCoins: 9999,
        benefits: ['Maximum rewards', 'Concierge support', 'Elite status'],
        unlocked: false,
        completed: false,
      },
    ],
    achievements: [
      { id: 1, name: 'First Steps', icon: 'star', unlocked: true },
      { id: 2, name: 'Spender', icon: 'zap', unlocked: true },
      { id: 3, name: 'Elite', icon: 'crown', unlocked: false },
      { id: 4, name: 'Legend', icon: 'legend', unlocked: false },
    ],
  });

  useEffect(() => {
    // In a real app, fetch level data from API
    const fetchLevelData = async () => {
      try {
        // const response = await fetch(`/api/student/${studentId}/levels`);
        // const data = await response.json();
        // setLevelData(data);
      } catch (error) {
        console.error('Error fetching level data:', error);
      }
    };

    // fetchLevelData();
  }, [studentId]);

  return (
    <>
      <div className="progress-levels-card" onClick={() => setIsModalOpen(true)}>
        <div className="card-header">
          <div className="card-icon-wrapper">
            <Trophy size={28} className="card-icon" />
          </div>
          <div className="card-content">
            <h3 className="card-title">Progress & Levels</h3>
            <p className="card-subtitle">{levelData.currentLevel} • {levelData.totalCoins.toLocaleString()} coins</p>
          </div>
        </div>

        <div className="card-footer">
          <div className="mini-progress-bar">
            <div 
              className="mini-progress-fill" 
              style={{ width: `${levelData.progressPercentage}%` }}
            />
          </div>
          <p className="progress-text">{levelData.progressPercentage}% to next level</p>
        </div>

        <div className="card-overlay">Click to view details</div>
      </div>

      {isModalOpen && (
        <ProgressLevelsModal 
          levelData={levelData} 
          onClose={() => setIsModalOpen(false)}
        />
      )}
    </>
  );
};

export default ProgressLevels;
