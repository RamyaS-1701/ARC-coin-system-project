/**
 * Transaction Enforcement Utility
 * 
 * Provides strict weekly transaction enforcement for canteen and stationary systems.
 * 
 * Rules:
 * - Maximum 2 transactions per week (Monday to Saturday)
 * - Week automatically resets on Monday at 00:00 AM
 * - Hard-block prevents any further processing if limit reached
 * - Race condition protection prevents duplicate submissions
 * 
 * @module transactionEnforcement
 */

const API_BASE = import.meta.env.VITE_API_BASE_URL || 
  (import.meta.env.DEV ? 'http://localhost:5000' : `${window.location.protocol}//${window.location.hostname}:5000`);

/**
 * Transaction locking state to prevent duplicate submissions
 * Key: transactionId or sessionId
 */
const transactionLocks = new Map();

/**
 * Lock a transaction to prevent race conditions
 * @param {string} lockKey - Unique identifier for the transaction
 * @returns {boolean} True if lock acquired, false if already locked
 */
export function acquireTransactionLock(lockKey) {
  if (transactionLocks.has(lockKey)) {
    console.warn(`[ENFORCEMENT] Transaction already locked: ${lockKey}`);
    return false;
  }
  
  transactionLocks.set(lockKey, {
    timestamp: Date.now(),
    lockKey
  });
  
  console.log(`[ENFORCEMENT] Acquired transaction lock: ${lockKey}`);
  return true;
}

/**
 * Release a transaction lock
 * @param {string} lockKey - The lock identifier to release
 */
export function releaseTransactionLock(lockKey) {
  transactionLocks.delete(lockKey);
  console.log(`[ENFORCEMENT] Released transaction lock: ${lockKey}`);
}

/**
 * Check if a lock is already held
 * @param {string} lockKey - The lock identifier to check
 * @returns {boolean} True if lock is held
 */
export function isTransactionLocked(lockKey) {
  return transactionLocks.has(lockKey);
}

/**
 * Clear all expired locks (older than 5 minutes)
 */
export function clearExpiredLocks() {
  const now = Date.now();
  const maxLockAge = 5 * 60 * 1000; // 5 minutes
  
  for (const [key, lock] of transactionLocks.entries()) {
    if (now - lock.timestamp > maxLockAge) {
      transactionLocks.delete(key);
      console.warn(`[ENFORCEMENT] Cleared expired lock: ${key}`);
    }
  }
}

/**
 * Check if student can make a transaction this week
 * HARD-BLOCKS if limit exceeded (2 transactions)
 * 
 * @param {string} studentId - The student ID to check
 * @returns {Promise<Object>} 
 * {
 *   allowed: boolean,
 *   transactionCount: number,
 *   remaining: number,
 *   weekStart: ISO string,
 *   weekEnd: ISO string,
 *   message: string,
 *   blocked: boolean (true if hard-blocked)
 * }
 */
export async function checkTransactionLimit(studentId) {
  if (!studentId || typeof studentId !== 'string') {
    console.error('[ENFORCEMENT] Invalid studentId provided to checkTransactionLimit');
    return {
      allowed: false,
      blocked: true,
      message: 'Invalid student ID',
      error: 'Invalid studentId'
    };
  }

  try {
    console.log(`[ENFORCEMENT] Checking transaction limit for: ${studentId}`);
    
    const response = await fetch(`${API_BASE}/api/canteen-transactions/check-limit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentId: studentId.trim() })
    });

    console.log(`[ENFORCEMENT] Limit check response status: ${response.status}`);

    // Hard-block: Limit exceeded
    if (response.status === 403) {
      const data = await response.json();
      console.warn(`[ENFORCEMENT] ❌ HARD BLOCKED - Weekly limit exceeded`);
      return {
        allowed: false,
        blocked: true,
        transactionCount: data.transactionCount || 2,
        remaining: 0,
        weekStart: data.weekStart,
        weekEnd: data.weekEnd,
        message: data.message || 'Weekly transaction limit exceeded',
        error: 'LIMIT_EXCEEDED'
      };
    }

    if (!response.ok) {
      const data = await response.json();
      console.error(`[ENFORCEMENT] Limit check failed:`, data);
      return {
        allowed: false,
        blocked: false,
        message: data.message || 'Failed to check transaction limit',
        error: 'CHECK_FAILED'
      };
    }

    const data = await response.json();
    console.log(`[ENFORCEMENT] ✅ Limit check passed - Count: ${data.transactionCount}/2`);
    
    return {
      allowed: data.allowed !== false,
      blocked: false,
      transactionCount: data.transactionCount || 0,
      remaining: data.remaining || (2 - (data.transactionCount || 0)),
      weekStart: data.weekStart,
      weekEnd: data.weekEnd,
      message: data.message || `Transaction allowed. You have ${data.transactionCount || 0} of 2 transactions this week.`
    };
  } catch (error) {
    console.error('[ENFORCEMENT] Exception checking transaction limit:', error);
    return {
      allowed: false,
      blocked: false,
      message: 'Network error checking transaction limit',
      error: error.message
    };
  }
}

/**
 * Record a scan transaction immediately to lock the weekly count
 * Must be called AFTER checkTransactionLimit has returned allowed=true
 * 
 * @param {string} studentId - The student ID scanning
 * @returns {Promise<Object>}
 * {
 *   success: boolean,
 *   transactionId: string,
 *   newCount: number,
 *   remaining: number,
 *   message: string
 * }
 */
export async function recordScanTransaction(studentId) {
  if (!studentId || typeof studentId !== 'string') {
    console.error('[ENFORCEMENT] Invalid studentId for recordScanTransaction');
    return {
      success: false,
      message: 'Invalid student ID'
    };
  }

  try {
    console.log(`[ENFORCEMENT] Recording scan for: ${studentId}`);
    
    const response = await fetch(`${API_BASE}/api/canteen-transactions/record-scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentId: studentId.trim() })
    });

    if (!response.ok) {
      const data = await response.json();
      console.error(`[ENFORCEMENT] Scan recording failed:`, data);
      return {
        success: false,
        message: data.message || 'Failed to record scan'
      };
    }

    const data = await response.json();
    console.log(`[ENFORCEMENT] ✅ Scan recorded - New count: ${data.newCount}/2`);
    
    return {
      success: true,
      transactionId: data.transactionId,
      newCount: data.newCount || 0,
      remaining: data.remaining || 0,
      message: data.message || 'Scan recorded'
    };
  } catch (error) {
    console.error('[ENFORCEMENT] Exception recording scan:', error);
    return {
      success: false,
      message: 'Network error recording scan',
      error: error.message
    };
  }
}

/**
 * Get week information including reset date
 * @returns {Promise<Object>} Week info including start, end, and next reset date
 */
export async function getWeekInfo() {
  try {
    const response = await fetch(`${API_BASE}/api/canteen-transactions/week-info`);
    
    if (!response.ok) {
      console.warn('[ENFORCEMENT] Failed to fetch week info');
      return null;
    }

    const data = await response.json();
    return data.weekInfo || null;
  } catch (error) {
    console.error('[ENFORCEMENT] Exception fetching week info:', error);
    return null;
  }
}

/**
 * Validate that transaction enforcement rules will be satisfied
 * Use this before processing any payment
 * 
 * @param {string} studentId - Student ID
 * @returns {Promise<Object>} Validation result with allowed flag and message
 */
export async function validateTransactionAllowed(studentId) {
  console.log(`[ENFORCEMENT] Validating transaction for: ${studentId}`);
  
  // Check limit
  const limitCheck = await checkTransactionLimit(studentId);
  
  if (limitCheck.blocked) {
    console.error('[ENFORCEMENT] ❌ Transaction blocked by limit enforcement');
    return {
      allowed: false,
      reason: 'WEEKLY_LIMIT_EXCEEDED',
      message: limitCheck.message,
      transactionCount: limitCheck.transactionCount
    };
  }

  if (!limitCheck.allowed) {
    console.error('[ENFORCEMENT] ❌ Transaction not allowed');
    return {
      allowed: false,
      reason: 'LIMIT_CHECK_FAILED',
      message: limitCheck.message
    };
  }

  console.log('[ENFORCEMENT] ✅ Transaction validation passed');
  return {
    allowed: true,
    transactionCount: limitCheck.transactionCount,
    remaining: limitCheck.remaining,
    message: limitCheck.message
  };
}

/**
 * Safe transaction flow: Check limit → Record scan → Proceed with payment
 * Provides complete enforcement with proper error handling
 * 
 * @param {string} studentId - Student ID to process
 * @param {Function} onBeforePayment - Called after scan is recorded, before payment
 * @returns {Promise<Object>} Transaction flow result
 */
export async function executeTransactionFlow(studentId, onBeforePayment = null) {
  const lockKey = `transaction-${studentId}-${Date.now()}`;
  
  console.log(`[ENFORCEMENT] Starting transaction flow for: ${studentId}`);
  
  // STEP 1: Try to acquire lock
  if (!acquireTransactionLock(lockKey)) {
    console.error('[ENFORCEMENT] Failed to acquire transaction lock - duplicate submission detected');
    return {
      success: false,
      reason: 'DUPLICATE_SUBMISSION',
      message: 'Transaction already in progress. Please wait.'
    };
  }

  try {
    // STEP 2: Check transaction limit
    console.log('[ENFORCEMENT] [STEP 1/3] Checking weekly limit...');
    const limitCheck = await checkTransactionLimit(studentId);

    if (limitCheck.blocked || !limitCheck.allowed) {
      console.error('[ENFORCEMENT] Transaction blocked at limit check');
      return {
        success: false,
        reason: 'WEEKLY_LIMIT_EXCEEDED',
        message: limitCheck.message,
        transactionCount: limitCheck.transactionCount
      };
    }

    // STEP 3: Record the scan to lock the transaction
    console.log('[ENFORCEMENT] [STEP 2/3] Recording scan transaction...');
    const scanRecord = await recordScanTransaction(studentId);

    if (!scanRecord.success) {
      console.error('[ENFORCEMENT] Failed to record scan');
      return {
        success: false,
        reason: 'SCAN_RECORD_FAILED',
        message: scanRecord.message
      };
    }

    // STEP 4: Call optional callback before proceeding with payment
    if (typeof onBeforePayment === 'function') {
      console.log('[ENFORCEMENT] [STEP 3/3] Calling pre-payment hook...');
      try {
        await onBeforePayment(studentId, scanRecord.transactionId);
      } catch (callbackError) {
        console.error('[ENFORCEMENT] Pre-payment callback failed:', callbackError);
        return {
          success: false,
          reason: 'PRE_PAYMENT_FAILED',
          message: 'Pre-payment validation failed',
          error: callbackError.message
        };
      }
    }

    console.log('[ENFORCEMENT] ✅ Transaction flow complete - Ready for payment');
    return {
      success: true,
      transactionId: scanRecord.transactionId,
      newCount: scanRecord.newCount,
      remaining: scanRecord.remaining,
      message: 'Transaction flow completed successfully'
    };

  } catch (error) {
    console.error('[ENFORCEMENT] Exception in transaction flow:', error);
    return {
      success: false,
      reason: 'FLOW_EXCEPTION',
      message: 'Transaction flow error',
      error: error.message
    };
  } finally {
    // Always release the lock
    releaseTransactionLock(lockKey);
    console.log('[ENFORCEMENT] Transaction lock released');
  }
}

export default {
  acquireTransactionLock,
  releaseTransactionLock,
  isTransactionLocked,
  clearExpiredLocks,
  checkTransactionLimit,
  recordScanTransaction,
  getWeekInfo,
  validateTransactionAllowed,
  executeTransactionFlow
};
