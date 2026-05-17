import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  LogOut,
  Wallet,
  Plus,
  History,
  User,
  Search,
  UtensilsCrossed,
  PencilRuler,
  BookOpen,
  AlertTriangle,
  Filter,
  CreditCard,
  RefreshCw
} from 'lucide-react';
import { getApiBaseUrl } from '../utils/apiBase';
import './ParentDashboard.css';

const CATEGORY_CONFIG = {
  canteen: {
    label: 'Canteen',
    icon: UtensilsCrossed,
    chipClass: 'cat-canteen'
  },
  stationary: {
    label: 'Stationery',
    icon: PencilRuler,
    chipClass: 'cat-stationery'
  },
  library: {
    label: 'Library',
    icon: BookOpen,
    chipClass: 'cat-library'
  }
};

const CATEGORY_ALIASES = {
  stationery: 'stationary',
  stationary: 'stationary'
};

const DATE_FILTERS = {
  all: 'All Time',
  today: 'Today',
  week: 'This Week',
  month: 'This Month'
};

const DEFAULT_LIMITS = {
  enabled: true,
  dailyLimit: 100,
  categoryLimits: {
    canteen: 50,
    stationary: 0,
    library: 0
  }
};

const ParentDashboard = () => {
  const [parent, setParent] = useState(null);
  const [student, setStudent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');
  const [depositAmount, setDepositAmount] = useState('');
  const [depositError, setDepositError] = useState('');
  const [depositSuccess, setDepositSuccess] = useState('');
  const [transactions, setTransactions] = useState([]);
  const [imageError, setImageError] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('month');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [limits, setLimits] = useState(DEFAULT_LIMITS);
  const [limitsSavedMessage, setLimitsSavedMessage] = useState('');
  const navigate = useNavigate();

  const totalCoins = (student?.coins || 0) + (student?.wallet_balance || 0);
  const eduCoinsFromDeposit = student?.wallet_balance || 0;

  // No client-side max/min limits — parents may deposit any positive amount
  const CONVERSION_RATE = 1;

  const resolveImageUrl = (url) => {
    const raw = String(url || '').trim();
    if (!raw) return '';
    if (/^(https?:|data:)/i.test(raw)) return raw;
    const apiBase = getApiBaseUrl();
    return raw.startsWith('/') ? `${apiBase}${raw}` : `${apiBase}/${raw}`;
  };

  useEffect(() => {
    const parentData = localStorage.getItem('parent');
    if (parentData) {
      const parsed = JSON.parse(parentData);
      setParent(parsed);
      setImageError(false);
      // Fetch associated student
      // If login saved multiple students, use them directly
      const cached = localStorage.getItem('parent_students');
      if (cached) {
        try {
          const list = JSON.parse(cached);
          if (Array.isArray(list) && list.length > 0) {
            setStudent(list[0]);
            loadTransactions(list[0]._id);
            setLoading(false);
            return;
          }
        } catch (e) { /* ignore parse errors */ }
      }
      fetchStudentData(parsed);
    } else {
      navigate('/parent/login');
    }
  }, [navigate]);

  useEffect(() => {
    if (!student?._id) return;

    const loadLimits = async () => {
      try {
        const res = await fetch(`/api/parent/spending-limits/${student._id}`);
        const data = await res.json();
        if (data?.success && data?.limits) {
          setLimits({
            enabled: Boolean(data.limits.enabled),
            dailyLimit: Number(data.limits.dailyLimit || 0),
            categoryLimits: {
              canteen: Number(data.limits.categoryLimits?.canteen || 0),
              stationary: Number(data.limits.categoryLimits?.stationary || 0),
              library: Number(data.limits.categoryLimits?.library || 0)
            }
          });
          return;
        }
      } catch (e) {
        console.warn('Failed to load backend limits, using local fallback');
      }

      const saved = localStorage.getItem(`parent_spending_limits_${student._id}`);
      if (!saved) {
        setLimits(DEFAULT_LIMITS);
        return;
      }

      try {
        const parsed = JSON.parse(saved);
        setLimits({
          enabled: Boolean(parsed.enabled),
          dailyLimit: Number(parsed.dailyLimit || 0),
          categoryLimits: {
            canteen: Number(parsed.categoryLimits?.canteen || 0),
            stationary: Number(parsed.categoryLimits?.stationary || 0),
            library: Number(parsed.categoryLimits?.library || 0)
          }
        });
      } catch (err) {
        setLimits(DEFAULT_LIMITS);
      }
    };

    loadLimits();
  }, [student?._id]);

  useEffect(() => {
    if (!student?._id) return;
    const interval = setInterval(() => {
      loadTransactions(student._id, true);
    }, 15000);

    const handleTransactionUpdate = () => {
      loadTransactions(student._id, true);
    };

    const handleStorageEvent = (event) => {
      if (event.key === 'educoin:canteenTransactionUpdated') {
        handleTransactionUpdate();
      }
    };

    window.addEventListener('educoinCanteenTransactionUpdated', handleTransactionUpdate);
    window.addEventListener('storage', handleStorageEvent);

    return () => {
      clearInterval(interval);
      window.removeEventListener('educoinCanteenTransactionUpdated', handleTransactionUpdate);
      window.removeEventListener('storage', handleStorageEvent);
    };
  }, [student?._id]);

  const fetchStudentData = async (parentData) => {
    try {
      const res = await fetch(`/api/admin/student`);
      const data = await res.json();
      
      if (data.students && data.students.length > 0) {
        // Find student associated with parent
        const studentData = data.students.find(s => 
          s.parentName === parentData.name || 
          s.parentEmail === parentData.email ||
          s.parentPhone === parentData.phone
        ) || data.students[0];
        
        setStudent(studentData);
        loadTransactions(studentData._id);
      }
    } catch (err) {
      console.error('Error fetching student data:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadTransactions = async (studentId, silent = false) => {
    try {
      if (!silent) setIsRefreshing(true);
      const res = await fetch(`/api/admin/transactions?studentId=${studentId}`);
      const data = await res.json();
      if (data.transactions) {
        setTransactions(data.transactions.slice(0, 300));
        setLastSyncedAt(new Date());
      }
    } catch (err) {
      console.error('Error loading transactions:', err);
    } finally {
      if (!silent) setIsRefreshing(false);
    }
  };

  const normalizeCategory = (tx) => {
    const raw = String(tx?.createdBy || '').toLowerCase().trim();
    const mappedRaw = CATEGORY_ALIASES[raw] || raw;
    if (CATEGORY_CONFIG[mappedRaw]) return mappedRaw;

    // Resolve by metadata when createdBy is a staff id or non-standard source.
    if (tx?.meta?.canteenId) return 'canteen';
    if (tx?.meta?.stationaryId || tx?.meta?.stationeryId) return 'stationary';
    if (tx?.meta?.librarianId || tx?.meta?.actionType) return 'library';

    // Handle legacy/staff-id style creators.
    if (/^can\d+/i.test(raw) || raw.includes('canteen')) return 'canteen';
    if (raw.includes('stationary') || raw.includes('stationery')) return 'stationary';
    if (raw.includes('library')) return 'library';

    const source = `${tx?.description || ''} ${tx?.items?.map((it) => it?.itemName || '').join(' ')}`.toLowerCase();
    if (source.includes('canteen') || source.includes('sandwich') || source.includes('snack')) return 'canteen';
    if (source.includes('stationery') || source.includes('stationary') || source.includes('notebook') || source.includes('pen')) return 'stationary';
    if (source.includes('library') || source.includes('book') || source.includes('fine') || source.includes('penalty')) return 'library';

    return null;
  };

  const getItemDescription = (tx) => {
    if (tx?.description) return tx.description;
    if (Array.isArray(tx?.items) && tx.items.length > 0) {
      return tx.items.map((it) => `${it.quantity || 1}x ${it.itemName || 'Item'}`).join(', ');
    }
    return 'Transaction item';
  };

  const getPaymentMethod = (tx) => {
    const raw = String(tx?.meta?.paymentMethod || tx?.meta?.method || '').toLowerCase();
    if (raw.includes('card')) return 'Card';
    return 'Wallet';
  };

  const categoryTransactions = useMemo(() => {
    return (transactions || [])
      .map((tx) => {
        const amount = Number(tx?.debitAmount ?? tx?.amount ?? tx?.creditAmount ?? 0);
        return {
          ...tx,
          normalizedCategory: normalizeCategory(tx),
          amountSpent: Math.abs(amount),
          displayDescription: getItemDescription(tx),
          paymentMethod: getPaymentMethod(tx),
          displayStatus: String(tx?.status || 'completed').toLowerCase(),
          displayTime: tx?.timestamp || tx?.createdAt || new Date().toISOString()
        };
      })
      .filter((tx) => Boolean(tx.normalizedCategory));
  }, [transactions]);

  const monthTransactions = useMemo(() => {
    const now = new Date();
    return categoryTransactions.filter((tx) => {
      const dt = new Date(tx.displayTime);
      return dt.getMonth() === now.getMonth() && dt.getFullYear() === now.getFullYear();
    });
  }, [categoryTransactions]);

  const filteredTransactions = useMemo(() => {
    const now = new Date();
    const min = minAmount !== '' ? Number(minAmount) : null;
    const max = maxAmount !== '' ? Number(maxAmount) : null;
    const q = searchQuery.trim().toLowerCase();

    const passDate = (dt) => {
      if (dateFilter === 'all') return true;
      const date = new Date(dt);
      if (dateFilter === 'today') {
        return date.toDateString() === now.toDateString();
      }
      if (dateFilter === 'week') {
        const start = new Date(now);
        const day = start.getDay();
        const diff = day === 0 ? -6 : 1 - day;
        start.setDate(start.getDate() + diff);
        start.setHours(0, 0, 0, 0);
        return date >= start;
      }
      if (dateFilter === 'month') {
        return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
      }
      return true;
    };

    return categoryTransactions
      .filter((tx) => categoryFilter === 'all' || tx.normalizedCategory === categoryFilter)
      .filter((tx) => passDate(tx.displayTime))
      .filter((tx) => (min === null ? true : tx.amountSpent >= min))
      .filter((tx) => (max === null ? true : tx.amountSpent <= max))
      .filter((tx) => {
        if (!q) return true;
        return `${tx.displayDescription} ${tx.studentRoll || ''}`.toLowerCase().includes(q);
      })
      .sort((a, b) => new Date(b.displayTime) - new Date(a.displayTime));
  }, [categoryTransactions, categoryFilter, dateFilter, minAmount, maxAmount, searchQuery]);

  const monthlyCategoryTotals = useMemo(() => {
    const totals = { canteen: 0, stationary: 0, library: 0 };
    monthTransactions.forEach((tx) => {
      totals[tx.normalizedCategory] += Number(tx.amountSpent || 0);
    });
    return totals;
  }, [monthTransactions]);

  const weeklySpending = useMemo(() => {
    const labels = [];
    const data = [];
    const today = new Date();
    const start = new Date(today);
    start.setDate(today.getDate() - 6);
    start.setHours(0, 0, 0, 0);

    for (let i = 0; i < 7; i += 1) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const dayLabel = d.toLocaleDateString('en-IN', { weekday: 'short' });
      labels.push(dayLabel);

      const dayTotal = categoryTransactions
        .filter((tx) => {
          const txDate = new Date(tx.displayTime);
          return txDate.toDateString() === d.toDateString();
        })
        .reduce((sum, tx) => sum + Number(tx.amountSpent || 0), 0);

      data.push(dayTotal);
    }

    return { labels, data, max: Math.max(1, ...data) };
  }, [categoryTransactions]);

  const monitorSummary = useMemo(() => {
    const spentMonth = monthTransactions.reduce((sum, tx) => sum + Number(tx.amountSpent || 0), 0);
    return {
      spentMonth,
      remainingBalance: Number(totalCoins || 0),
      transactionCount: monthTransactions.length
    };
  }, [monthTransactions, totalCoins]);

  const limitsInsight = useMemo(() => {
    const today = new Date().toDateString();
    const todayTx = categoryTransactions.filter((tx) => new Date(tx.displayTime).toDateString() === today);
    const todayTotal = todayTx.reduce((sum, tx) => sum + Number(tx.amountSpent || 0), 0);

    const todayByCategory = {
      canteen: 0,
      stationary: 0,
      library: 0
    };

    todayTx.forEach((tx) => {
      todayByCategory[tx.normalizedCategory] += Number(tx.amountSpent || 0);
    });

    const blockedCategories = Object.keys(todayByCategory).filter((cat) => {
      const cap = Number(limits.categoryLimits?.[cat] || 0);
      return limits.enabled && cap > 0 && todayByCategory[cat] >= cap;
    });

    const dailyBlocked = limits.enabled && Number(limits.dailyLimit || 0) > 0 && todayTotal >= Number(limits.dailyLimit);

    return {
      todayTotal,
      todayByCategory,
      blockedCategories,
      dailyBlocked
    };
  }, [categoryTransactions, limits]);

  const alerts = useMemo(() => {
    const list = [];
    const lowBalanceThreshold = Math.max(20, Number(limits.dailyLimit || 0));

    if (Number(totalCoins || 0) <= lowBalanceThreshold) {
      list.push({
        type: 'low',
        title: 'Low balance warning',
        message: `Wallet balance is ${Number(totalCoins || 0).toFixed(2)}. Consider adding money soon.`
      });
    }

    const values = monthTransactions.map((tx) => Number(tx.amountSpent || 0)).filter((n) => n > 0);
    if (values.length >= 4) {
      const avg = values.reduce((s, n) => s + n, 0) / values.length;
      const highest = Math.max(...values);
      if (highest > avg * 2.2) {
        list.push({
          type: 'unusual',
          title: 'Unusual spending alert',
          message: `A high transaction (₹${highest.toFixed(2)}) was detected compared to your monthly average.`
        });
      }
    }

    if (limitsInsight.dailyBlocked || limitsInsight.blockedCategories.length > 0) {
      list.push({
        type: 'limit',
        title: 'Spending limit block active',
        message: limitsInsight.dailyBlocked
          ? 'Daily limit has been reached for today.'
          : `${limitsInsight.blockedCategories.map((c) => CATEGORY_CONFIG[c].label).join(', ')} limit reached today.`
      });
    }

    return list;
  }, [limits, limitsInsight, monthTransactions, totalCoins]);

  const pieTotal = monthlyCategoryTotals.canteen + monthlyCategoryTotals.stationary + monthlyCategoryTotals.library;
  const canteenPercent = pieTotal ? (monthlyCategoryTotals.canteen / pieTotal) * 100 : 0;
  const stationaryPercent = pieTotal ? (monthlyCategoryTotals.stationary / pieTotal) * 100 : 0;

  const saveLimits = async () => {
    if (!student?._id) return;
    localStorage.setItem(`parent_spending_limits_${student._id}`, JSON.stringify(limits));
    try {
      await fetch(`/api/parent/spending-limits/${student._id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(limits)
      });
      setLimitsSavedMessage('Spending controls saved and active.');
    } catch (err) {
      setLimitsSavedMessage('Saved locally. Backend sync unavailable.');
    }
    setTimeout(() => setLimitsSavedMessage(''), 2200);
  };

  const handleDeposit = async (e) => {
    e.preventDefault();
    setDepositError('');
    setDepositSuccess('');

    const amount = parseFloat(depositAmount);

    if (!amount || isNaN(amount)) {
      setDepositError('Please enter a valid amount');
      return;
    }

    // no client-side max limit; only require a positive amount
    if (amount <= 0) {
      setDepositError('Please enter an amount greater than zero');
      return;
    }

    try {
      const res = await fetch('/api/admin/admission/deposit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: student._id,
          depositAmount: amount,
          parentName: parent.name,
          parentPhone: parent.phone,
        }),
      });

      const data = await res.json();

      if (data.success) {
        const updatedStudent = {
          ...student,
          wallet_balance: data.student.wallet_balance,
          coins: data.student.coins,
        };
        setStudent(updatedStudent);
        setDepositSuccess(`Successfully added ₹${amount} → ${(amount * CONVERSION_RATE).toFixed(2)} EduCoins!`);
        setDepositAmount('');
        loadTransactions(student._id);
      } else {
        setDepositError(data.message || 'Failed to process deposit');
      }
    } catch (err) {
      console.error('Deposit error:', err);
      setDepositError('Server error while processing deposit');
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('parent');
    navigate('/parent/login');
  };

  if (loading) {
    return (
      <div className="loading-container">
        <p>Loading parent dashboard...</p>
      </div>
    );
  }

  if (!parent || !student) {
    return (
      <div className="loading-container">
        <p>Student information not found</p>
      </div>
    );
  }

  return (
    <div className="parent-dashboard">
      {/* Header */}
      <div className="dashboard-header">
        <div className="header-content">
          <h1>Parent Dashboard</h1>
          <p>Welcome, {parent.name || parent.parentId}!</p>
        </div>
        <button className="logout-btn" onClick={handleLogout}>
          <LogOut size={18} />
          Logout
        </button>
      </div>

      {/* Navigation Tabs */}
      <div className="nav-tabs">
        <button
          className={`tab ${activeTab === 'overview' ? 'active' : ''}`}
          onClick={() => setActiveTab('overview')}
        >
          <User size={18} /> Overview
        </button>
        <button
          className={`tab ${activeTab === 'wallet' ? 'active' : ''}`}
          onClick={() => setActiveTab('wallet')}
        >
          <Wallet size={18} /> Wallet
        </button>
      </div>

      {/* Content Sections */}
      <div className="dashboard-content">
        {/* 1️⃣ OVERVIEW TAB */}
        {activeTab === 'overview' && (
          <div className="section overview-section">
            <h2>📋 Student Overview</h2>
            <div className="student-card">
              <div className="student-photo">
                {student.imageUrl && !imageError ? (
                  <img
                    src={resolveImageUrl(student.imageUrl)}
                    alt={student.name}
                    onError={() => setImageError(true)}
                  />
                ) : (
                  <div className="photo-placeholder">
                    <User size={48} />
                  </div>
                )}
              </div>
              <div className="student-info">
                <div className="info-row">
                  <label>Name</label>
                  <span>{student.name}</span>
                </div>
                <div className="info-row">
                  <label>Roll Number</label>
                  <span>{student.roll}</span>
                </div>
                <div className="info-row">
                  <label>Class/Department</label>
                  <span>{student.dept}</span>
                </div>
                <div className="info-row">
                  <label>Section</label>
                  <span>{student.section || '-'}</span>
                </div>
                <div className="info-row">
                  <label>Semester</label>
                  <span>{student.sem}</span>
                </div>
                <div className="info-row">
                  <label>Email</label>
                  <span>{student.email}</span>
                </div>
              </div>
            </div>

            {/* Quick Stats */}
            <div className="quick-stats">
              <div className="stat-card">
                <h4>💰 EduCoins Balance</h4>
                <p className="stat-value">{totalCoins}</p>
              </div>
            </div>
          </div>
        )}

        {/* 2️⃣ WALLET TAB */}
        {activeTab === 'wallet' && (
          <div className="section wallet-section">
            <h2>💰 EduCoin Wallet</h2>

            {/* Wallet Balance Card */}
            <div className="wallet-card wallet-hero">
              <div className="balance-display">
                <p className="balance-label">Current Balance</p>
                <p className="balance-amount">{totalCoins} EduCoins</p>
              </div>
              <div className="balance-breakdown">
                <p>Initial Coins: <strong>{student.coins || 0}</strong></p>
                <p>From Deposit: <strong>{eduCoinsFromDeposit}</strong></p>
              </div>
              <div className="wallet-hero-art" aria-hidden>
                <span className="wallet-hero-coin">₹</span>
              </div>
            </div>

            <div className="wallet-grid">
              {/* Add Money Section */}
              <div className="add-money-section">
                <h3><Plus size={20} /> Add Money to Wallet</h3>
                <form onSubmit={handleDeposit} className="deposit-form">
                  <div className="form-group">
                      <label htmlFor="depositAmount">Amount in Rupees</label>
                    <div className="input-group">
                      <span className="currency-symbol">₹</span>
                      <input
                        id="depositAmount"
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min={0}
                        placeholder="Enter amount"
                        value={depositAmount}
                        onChange={(e) => setDepositAmount(e.target.value)}
                      />
                    </div>

                  </div>

                  {/* Real-time Preview */}
                  {depositAmount && !isNaN(parseFloat(depositAmount)) && (
                    <div className="conversion-preview">
                      <p>
                        ₹{parseFloat(depositAmount).toLocaleString('en-IN')} →{' '}
                        <strong>{(parseFloat(depositAmount) * CONVERSION_RATE).toLocaleString('en-IN', { maximumFractionDigits: 2 })} EduCoins</strong>
                      </p>
                      <p className="conversion-rate">1 Rupee = 1 EduCoin</p>
                    </div>
                  )}

                  {depositError && <p className="error-message">{depositError}</p>}
                  {depositSuccess && <p className="success-message">{depositSuccess}</p>}

                  <button type="submit" className="submit-btn">
                    Add to Wallet
                  </button>
                </form>
              </div>

              {/* Transaction History */}
              <div className="transaction-history">
                <div className="tx-monitor-header">
                  <h3><History size={20} /> Parent Transaction Monitor</h3>
                  <button
                    type="button"
                    className="refresh-btn"
                    onClick={() => loadTransactions(student._id)}
                    disabled={isRefreshing}
                  >
                    <RefreshCw size={15} className={isRefreshing ? 'spin' : ''} />
                    {isRefreshing ? 'Refreshing...' : 'Refresh'}
                  </button>
                </div>

                <div className="sync-note">
                  Live tracking active • Last synced: {lastSyncedAt ? lastSyncedAt.toLocaleTimeString('en-IN') : 'just now'}
                </div>

                <div className="tx-summary-grid">
                  <div className="tx-summary-card">
                    <p>Total spent this month</p>
                    <h4>₹{monitorSummary.spentMonth.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</h4>
                  </div>
                  <div className="tx-summary-card">
                    <p>Remaining balance</p>
                    <h4>{monitorSummary.remainingBalance.toLocaleString('en-IN', { maximumFractionDigits: 2 })} ED</h4>
                  </div>
                  <div className="tx-summary-card">
                    <p>Number of transactions</p>
                    <h4>{monitorSummary.transactionCount}</h4>
                  </div>
                </div>

                <div className="alert-wrap">
                  {alerts.length > 0 ? alerts.map((alert, idx) => (
                    <div key={`${alert.type}-${idx}`} className={`alert-card alert-${alert.type}`}>
                      <AlertTriangle size={16} />
                      <div>
                        <p className="alert-title">{alert.title}</p>
                        <p className="alert-message">{alert.message}</p>
                      </div>
                    </div>
                  )) : (
                    <div className="alert-card alert-ok">
                      <AlertTriangle size={16} />
                      <div>
                        <p className="alert-title">No warnings</p>
                        <p className="alert-message">Spending pattern looks normal today.</p>
                      </div>
                    </div>
                  )}
                </div>

                <div className="tx-controls">
                  <div className="search-box">
                    <Search size={16} />
                    <input
                      type="text"
                      placeholder="Search item or description"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </div>

                  <div className="filter-row">
                    <div className="filter-label">
                      <Filter size={14} />
                      Filters
                    </div>
                    <select value={dateFilter} onChange={(e) => setDateFilter(e.target.value)}>
                      {Object.entries(DATE_FILTERS).map(([value, label]) => (
                        <option key={value} value={value}>{label}</option>
                      ))}
                    </select>
                    <input
                      type="number"
                      inputMode="decimal"
                      placeholder="Min ₹"
                      value={minAmount}
                      onChange={(e) => setMinAmount(e.target.value)}
                    />
                    <input
                      type="number"
                      inputMode="decimal"
                      placeholder="Max ₹"
                      value={maxAmount}
                      onChange={(e) => setMaxAmount(e.target.value)}
                    />
                  </div>

                  <div className="category-tabs">
                    <button
                      type="button"
                      className={`category-tab ${categoryFilter === 'all' ? 'active' : ''}`}
                      onClick={() => setCategoryFilter('all')}
                    >
                      All Transactions
                    </button>
                    <button
                      type="button"
                      className={`category-tab tab-canteen ${categoryFilter === 'canteen' ? 'active' : ''}`}
                      onClick={() => setCategoryFilter('canteen')}
                    >
                      Canteen
                    </button>
                    <button
                      type="button"
                      className={`category-tab tab-stationery ${categoryFilter === 'stationary' ? 'active' : ''}`}
                      onClick={() => setCategoryFilter('stationary')}
                    >
                      Stationery
                    </button>
                    <button
                      type="button"
                      className={`category-tab tab-library ${categoryFilter === 'library' ? 'active' : ''}`}
                      onClick={() => setCategoryFilter('library')}
                    >
                      Library
                    </button>
                  </div>
                </div>

                <div className="chart-grid">
                  <div className="chart-card">
                    <h4>Category-wise Spending</h4>
                    <div className="pie-wrap">
                      <div
                        className="pie-chart"
                        style={{
                          background: `conic-gradient(#f59e0b 0 ${canteenPercent}%, #3b82f6 ${canteenPercent}% ${canteenPercent + stationaryPercent}%, #22c55e ${canteenPercent + stationaryPercent}% 100%)`
                        }}
                      />
                      <div className="pie-legend">
                        <p><span className="dot canteen-dot" /> Canteen ₹{monthlyCategoryTotals.canteen.toFixed(2)}</p>
                        <p><span className="dot stationery-dot" /> Stationery ₹{monthlyCategoryTotals.stationary.toFixed(2)}</p>
                        <p><span className="dot library-dot" /> Library ₹{monthlyCategoryTotals.library.toFixed(2)}</p>
                      </div>
                    </div>
                  </div>

                  <div className="chart-card">
                    <h4>Weekly Spending</h4>
                    <div className="bar-chart">
                      {weeklySpending.data.map((val, idx) => (
                        <div key={`${weeklySpending.labels[idx]}-${idx}`} className="bar-col">
                          <div
                            className="bar"
                            style={{ height: `${Math.max(8, (val / weeklySpending.max) * 100)}%` }}
                            title={`₹${val.toFixed(2)}`}
                          />
                          <span>{weeklySpending.labels[idx]}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="limits-card">
                  <h4>Spending Limits</h4>
                  <div className="limits-toggle">
                    <label>
                      <input
                        type="checkbox"
                        checked={limits.enabled}
                        onChange={(e) => setLimits((prev) => ({ ...prev, enabled: e.target.checked }))}
                      />
                      Enable blocking rules
                    </label>
                  </div>
                  <div className="limits-grid">
                    <label>
                      Daily limit (₹)
                      <input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        value={limits.dailyLimit}
                        onChange={(e) => setLimits((prev) => ({ ...prev, dailyLimit: Number(e.target.value || 0) }))}
                      />
                    </label>
                    <label>
                      Canteen limit (₹)
                      <input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        value={limits.categoryLimits.canteen}
                        onChange={(e) => setLimits((prev) => ({
                          ...prev,
                          categoryLimits: { ...prev.categoryLimits, canteen: Number(e.target.value || 0) }
                        }))}
                      />
                    </label>
                    <label>
                      Stationery limit (₹)
                      <input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        value={limits.categoryLimits.stationary}
                        onChange={(e) => setLimits((prev) => ({
                          ...prev,
                          categoryLimits: { ...prev.categoryLimits, stationary: Number(e.target.value || 0) }
                        }))}
                      />
                    </label>
                    <label>
                      Library limit (₹)
                      <input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        value={limits.categoryLimits.library}
                        onChange={(e) => setLimits((prev) => ({
                          ...prev,
                          categoryLimits: { ...prev.categoryLimits, library: Number(e.target.value || 0) }
                        }))}
                      />
                    </label>
                  </div>
                  <div className="limits-info">
                    Today spent: ₹{limitsInsight.todayTotal.toFixed(2)}
                    {limits.enabled && limitsInsight.dailyBlocked ? ' • Daily block active' : ''}
                  </div>
                  <button type="button" className="save-limits-btn" onClick={saveLimits}>Save Limits</button>
                  {limitsSavedMessage ? <p className="limits-saved-msg">{limitsSavedMessage}</p> : null}
                </div>

                {filteredTransactions.length > 0 ? (
                  <div className="transaction-list transaction-list-detailed">
                    {filteredTransactions.map((tx, idx) => {
                      const cat = CATEGORY_CONFIG[tx.normalizedCategory];
                      const CategoryIcon = cat.icon;
                      const isPending = tx.displayStatus === 'pending';
                      return (
                        <div key={`${tx.txID || 'tx'}-${idx}`} className={`transaction-item transaction-card ${cat.chipClass}`}>
                          <div className="tx-leading-icon">
                            <CategoryIcon size={16} />
                          </div>
                          <div className="tx-main">
                            <p className="tx-description">{tx.displayDescription}</p>
                            <div className="tx-meta-row">
                              <span>{new Date(tx.displayTime).toLocaleString('en-IN')}</span>
                              <span className="tx-bullet">•</span>
                              <span>{cat.label}</span>
                              <span className="tx-bullet">•</span>
                              <span className="tx-method"><CreditCard size={12} /> {tx.paymentMethod}</span>
                            </div>
                          </div>
                          <div className="tx-right">
                            <div className="tx-amount debit">₹{tx.amountSpent.toFixed(2)}</div>
                            <div className={`tx-status-text ${isPending ? 'status-pending' : 'status-successful'}`}>
                              {isPending ? 'pending' : 'successful'}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="no-data">No transactions match your filters.</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 3️⃣ REWARDS TAB */}
        {activeTab === 'rewards' && (
          <div className="section rewards-section">
            <h2>🏆 Rewards & Performance</h2>
            <div className="rewards-grid">
              <div className="reward-card">
                <h4>💸 Total Spent</h4>
                <p className="reward-value">{student.totalCoinsSpent || 0}</p>
                <p className="reward-source">Canteen + Library + Stationary</p>
              </div>
            </div>
            <div className="rewards-info">
              <h4>How to Earn Coins:</h4>
              <ul>
                <li>✅ Academic Excellence - High marks bonus</li>
                <li>✅ Activities - Participation in events</li>
                <li>✅ Parent Deposit - Initial wallet funding</li>
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ParentDashboard;
