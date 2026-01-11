const API_BASE = import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? 'http://localhost:5000' : `${window.location.protocol}//${window.location.hostname}:5000`);

/**
 * Check if student can make a transaction this week
 * Returns: { success, allowed, transactionCount, remaining, message }
 */
export async function checkTransactionLimit(studentId) {
  try {
    const res = await fetch(`${API_BASE}/api/canteen-transactions/check-limit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentId })
    });
    const data = await res.json();
    return {
      success: res.ok,
      allowed: data.allowed,
      status: res.status,
      transactionCount: data.transactionCount,
      remaining: data.remaining,
      message: data.message
    };
  } catch (err) {
    console.error('Failed to check transaction limit', err);
    return { success: false, allowed: false, error: err.message };
  }
}

/**
 * Record a scan as a transaction
 */
export async function recordScan(studentId) {
  try {
    const res = await fetch(`${API_BASE}/api/canteen-transactions/record-scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentId })
    });
    const data = await res.json();
    return {
      success: res.ok,
      transactionId: data.transactionId,
      transactionCount: data.transactionCount,
      remaining: data.remaining,
      message: data.message
    };
  } catch (err) {
    console.error('Failed to record scan', err);
    return { success: false, error: err.message };
  }
}

/**
 * Get week information
 */
export async function getWeekInfo() {
  try {
    const res = await fetch(`${API_BASE}/api/canteen-transactions/week-info`);
    const data = await res.json();
    return { success: res.ok, weekInfo: data.weekInfo };
  } catch (err) {
    console.error('Failed to get week info', err);
    return { success: false, error: err.message };
  }
}

// Keep old functions for backward compatibility
export async function saveCanteenTransaction(transaction) {
  try {
    // Transaction is already saved by record-scan endpoint
    // This function just needs to log it for backward compatibility
    console.log('[Service] Transaction already recorded by scanner:', transaction);
    return { 
      success: true, 
      message: 'Transaction already recorded',
      data: transaction
    };
  } catch (err) {
    console.error('Failed to save canteen transaction', err);
    return { success: false, error: err.message };
  }
}

export async function getCanteenTransactions(studentId) {
  try {
    // Use the debug endpoint to fetch weekly transactions
    const res = await fetch(`${API_BASE}/api/canteen-transactions/debug/student/${studentId}`);
    const data = await res.json();
    return { 
      success: res.ok, 
      transactions: data.thisWeekTransactions || [],
      count: data.thisWeekCount || 0
    };
  } catch (err) {
    console.error('Failed to fetch canteen transactions', err);
    return { success: false, error: err.message, transactions: [], count: 0 };
  }
}
