/**
 * Canteen Transaction Validation Routes
 * 
 * Handles checking weekly transaction limits for students
 * before allowing canteen transactions
 */

import express from 'express';
import { canMakeCanteenTransaction, getWeeklyCanteenTransactions } from '../utils/weeklyTransactionValidator.js';

const router = express.Router();

/**
 * POST /api/canteen-transactions/check-limit
 * Check if a student can make a canteen transaction this week
 * 
 * Returns:
 * - 200: { allowed: true, transactionCount, remainingTransactions, message }
 * - 403: { allowed: false, transactionCount, message } - Limit exceeded
 */
router.post('/check-limit', async (req, res) => {
  try {
    const { studentId } = req.body;

    if (!studentId) {
      return res.status(400).json({
        success: false,
        message: 'Missing studentId'
      });
    }

    const validationResult = await canMakeCanteenTransaction(studentId);

    if (!validationResult.allowed) {
      return res.status(403).json({
        success: false,
        allowed: false,
        transactionCount: validationResult.transactionCount,
        message: validationResult.message
      });
    }

    return res.json({
      success: true,
      allowed: true,
      transactionCount: validationResult.transactionCount,
      remainingTransactions: validationResult.remainingTransactions,
      message: validationResult.message
    });
  } catch (error) {
    console.error('Error checking canteen transaction limit:', error.message, error.stack);
    return res.status(500).json({
      success: false,
      message: 'Server error while checking transaction limit',
      error: error.message
    });
  }
});

/**
 * GET /api/canteen-transactions/weekly/:studentId
 * Get all canteen transactions for a student in the current week
 */
router.get('/weekly/:studentId', async (req, res) => {
  try {
    const { studentId } = req.params;

    if (!studentId) {
      return res.status(400).json({
        success: false,
        message: 'Missing studentId'
      });
    }

    const transactions = await getWeeklyCanteenTransactions(studentId);

    return res.json({
      success: true,
      count: transactions.length,
      transactions
    });
  } catch (error) {
    console.error('Error fetching weekly canteen transactions:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error while fetching transactions'
    });
  }
});

export default router;
