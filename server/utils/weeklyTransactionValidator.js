/**
 * Weekly Transaction Validator for Canteen
 * 
 * Enforces a 2-transaction-per-week limit for students using the canteen service.
 * Week is defined as Monday (00:00:00) to Saturday (23:59:59)
 * Week automatically resets on Monday
 */

import Transaction from '../models/Transaction.js';

/**
 * Get the current week's Monday date at 00:00:00
 * Week: Monday to Saturday
 * @returns {Date} Monday of the current week
 */
export function getWeekStartDate() {
  const now = new Date();
  const day = now.getDay(); // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
  
  // Calculate days to subtract to get to Monday
  // If today is Sunday (0), we need to go back 6 days to last Monday
  // If today is Monday (1), we're already at Monday (0 days back)
  // If today is Saturday (6), we're 5 days from Monday (5 days back)
  const daysToMonday = day === 0 ? 6 : day - 1;
  
  const weekStart = new Date(now);
  weekStart.setDate(now.getDate() - daysToMonday);
  weekStart.setHours(0, 0, 0, 0);
  
  return weekStart;
}

/**
 * Get the current week's Saturday date at 23:59:59
 * @returns {Date} Saturday of the current week
 */
export function getWeekEndDate() {
  const weekStart = getWeekStartDate();
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekStart.getDate() + 5); // Monday + 5 days = Saturday
  weekEnd.setHours(23, 59, 59, 999);
  
  return weekEnd;
}

/**
 * Count canteen transactions for a student in the current week
 * @param {string} studentId - The student's ID
 * @returns {Promise<number>} Number of canteen transactions this week
 */
export async function getWeeklyCanteenTransactionCount(studentId) {
  try {
    const weekStart = getWeekStartDate();
    const weekEnd = getWeekEndDate();
    
    const count = await Transaction.countDocuments({
      studentId: studentId,
      createdBy: 'canteen',
      timestamp: {
        $gte: weekStart,
        $lte: weekEnd
      },
      status: 'completed' // Only count completed transactions
    });
    
    return count;
  } catch (error) {
    console.error('Error counting weekly canteen transactions:', error);
    throw error;
  }
}

/**
 * Check if a student can make a canteen transaction this week
 * @param {string} studentId - The student's ID
 * @returns {Promise<Object>} { allowed: boolean, transactionCount: number, weekStart: Date, weekEnd: Date, message: string }
 */
export async function canMakeCanteenTransaction(studentId) {
  try {
    const transactionCount = await getWeeklyCanteenTransactionCount(studentId);
    const weekStart = getWeekStartDate();
    const weekEnd = getWeekEndDate();
    
    const allowed = transactionCount < 2;
    
    return {
      allowed,
      transactionCount,
      remainingTransactions: Math.max(0, 2 - transactionCount),
      weekStart,
      weekEnd,
      message: allowed 
        ? `Transaction allowed. You have made ${transactionCount} of 2 transactions this week.`
        : 'Limit exceeded – weekly usage completed. Please try again next week.'
    };
  } catch (error) {
    console.error('Error checking canteen transaction limit:', error);
    throw error;
  }
}

/**
 * Get transaction history for a student for the current week
 * @param {string} studentId - The student's ID
 * @returns {Promise<Array>} Array of transaction objects
 */
export async function getWeeklyCanteenTransactions(studentId) {
  try {
    const weekStart = getWeekStartDate();
    const weekEnd = getWeekEndDate();
    
    const transactions = await Transaction.find({
      studentId: studentId,
      createdBy: 'canteen',
      timestamp: {
        $gte: weekStart,
        $lte: weekEnd
      },
      status: 'completed'
    }).sort({ timestamp: -1 });
    
    return transactions;
  } catch (error) {
    console.error('Error fetching weekly canteen transactions:', error);
    throw error;
  }
}

export default {
  getWeekStartDate,
  getWeekEndDate,
  getWeeklyCanteenTransactionCount,
  canMakeCanteenTransaction,
  getWeeklyCanteenTransactions
};
