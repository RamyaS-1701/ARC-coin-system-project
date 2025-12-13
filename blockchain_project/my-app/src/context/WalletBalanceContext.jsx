import React, { createContext, useContext, useState, useEffect } from 'react';

const WalletBalanceContext = createContext();

export const WalletBalanceProvider = ({ children }) => {
  const [balance, setBalance] = useState(0);
  const [student, setStudent] = useState(null);

  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('student'));
      if (stored) {
        setStudent(stored);
        setBalance(stored.coins || 0);
      }
    } catch (e) {
      console.warn('Failed to load student from localStorage', e);
    }
  }, []);

  const updateBalance = (newBalance) => {
    setBalance(newBalance);
  };

  return (
    <WalletBalanceContext.Provider value={{ balance, updateBalance, student, setStudent }}>
      {children}
    </WalletBalanceContext.Provider>
  );
};

export const useWalletBalance = () => {
  const context = useContext(WalletBalanceContext);
  if (!context) {
    throw new Error('useWalletBalance must be used within WalletBalanceProvider');
  }
  return context;
};
