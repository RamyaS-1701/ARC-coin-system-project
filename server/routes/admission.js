import express from 'express';
import mongoose from 'mongoose';
import { randomBytes } from 'crypto';
import Student from '../models/Student.js';
import Transaction from '../models/Transaction.js';
import Block from '../models/Block.js';
import blockchain from '../lib/blockchain.js';
import supportsTransactions from '../lib/txnSupport.js';

const router = express.Router();

// Conversion rate: 1 rupee = 1 EduCoin (can be adjusted)
const CONVERSION_RATE = 1;

const toEduCoins = (rupees) => {
  const n = Number(rupees || 0);
  return Number((n * CONVERSION_RATE).toFixed(2));
};

/**
 * POST /api/admin/admission/enroll
 * Complete student admission with optional parent deposit
 */
router.post('/admission/enroll', async (req, res) => {
  try {
    const {
      name,
      roll,
      dept,
      section,
      sem,
      email,
      phone,
      dob,
      parentName,
      parentEmail,
      parentPhone,
      imageUrl,
      password,
      depositAmount,
      notes
    } = req.body || {};

    // Validation
    if (!name || !roll || !dept) {
      return res.status(400).json({ success: false, message: 'Missing required fields: name, roll, dept' });
    }

    // Check if student already exists
    const existingStudent = await Student.findOne({ roll });
    if (existingStudent) {
      return res.status(400).json({ success: false, message: `Student with roll ${roll} already exists` });
    }

    // Calculate coins from deposit
    const depositAmt = Number(depositAmount || 0);
    const coinsFromDeposit = toEduCoins(depositAmt);
    const initialCoins = 50; // Welcome bonus coins
    const totalCoinsEarned = initialCoins + coinsFromDeposit;

    // Create new student (non-transactional)
    const newStudent = new Student({
      name,
      roll,
      dept,
      section,
      sem,
      email,
      phone,
      dob: dob ? new Date(dob) : undefined,
      parentName,
      parentEmail,
      parentPhone,
      imageUrl,
      password,
      coins: initialCoins,
      wallet_balance: coinsFromDeposit, // Store parent deposit separately
      totalCoinsEarned: totalCoinsEarned,
      admissionDate: new Date(),
      notes: notes || '',
      status: 'active'
    });

    await newStudent.save();

    // If deposit was made, create transaction record (best-effort)
    let depositRecord = null;
    if (depositAmt > 0) {
      const transactionId = randomBytes(8).toString('hex').toUpperCase();
      try {
        await Transaction.create({
          txID: transactionId,
          studentId: newStudent._id,
          studentRoll: roll,
          items: [{ itemName: 'Admission Deposit - EduCoin Credit', quantity: 1, price: depositAmt }],
          amount: coinsFromDeposit,
          debitAmount: 0,
          creditAmount: coinsFromDeposit,
          studentBalanceAfter: initialCoins,
          description: `Admission deposit of ₹${depositAmt} converted to ${coinsFromDeposit} EduCoins`,
          timestamp: new Date(),
          status: 'completed',
          createdBy: 'parent',
          meta: { depositAmount, conversionRate: CONVERSION_RATE, parentName, parentPhone, coinsAdded: coinsFromDeposit }
        });

        depositRecord = { amount: depositAmt, coinsAdded: coinsFromDeposit, transaction: transactionId, description: `Admission deposit of ₹${depositAmt}` };
      } catch (e) {
        console.warn('Failed to create admission transaction (non-critical):', e && e.message);
      }

      try {
        await blockchain.addBlock({
          transactionId,
          studentId: String(newStudent._id),
          studentRoll: roll,
          type: 'admission-deposit',
          amount: coinsFromDeposit,
          direction: 'credit',
          description: `Admission deposit: ₹${depositAmt} → ${coinsFromDeposit} EduCoins`,
          payload: { studentName: name, studentRoll: roll, parentName, parentPhone, depositAmount, coinsAdded: coinsFromDeposit, conversionRate: CONVERSION_RATE, timestamp: new Date().toISOString() }
        });
      } catch (blockErr) {
        console.warn('Blockchain record creation failed (non-critical):', blockErr && blockErr.message);
      }
    }

    return res.json({
      success: true,
      message: depositAmt > 0 ? `Student admitted successfully! Initial 50 coins + ₹${depositAmt} deposited → ${coinsFromDeposit} wallet coins. Total: ${initialCoins + coinsFromDeposit} EduCoins.` : 'Student admitted successfully! Initial 50 welcome coins added.',
      student: { _id: newStudent._id, name: newStudent.name, roll: newStudent.roll, dept: newStudent.dept, section: newStudent.section, sem: newStudent.sem, parentName: newStudent.parentName, parentPhone: newStudent.parentPhone, coins: newStudent.coins, wallet_balance: newStudent.wallet_balance, totalCoins: initialCoins + coinsFromDeposit, totalCoinsEarned: newStudent.totalCoinsEarned, admissionDate: newStudent.admissionDate, status: newStudent.status },
      deposit: depositRecord,
      conversionRate: CONVERSION_RATE
    });
  } catch (error) {
    console.error('Error in admission enrollment:', error);
    if (error.name === 'ValidationError') {
      const details = {};
      for (const key in error.errors) details[key] = error.errors[key].message;
      return res.status(400).json({ success: false, message: 'Validation failed', details });
    }
    if (error.code === 11000) {
      const field = Object.keys(error.keyPattern)[0];
      return res.status(400).json({ success: false, message: `${field} already exists` });
    }
    return res.status(500).json({ success: false, message: error.message || 'Server error' });
  }
});


/**
 * POST /api/admin/admission/deposit
 * Add deposit to an existing student
 */
router.post('/admission/deposit', async (req, res) => {
  try {
    console.log('[POST /admission/deposit] body:', req.body);
    const { studentId, depositAmount, parentName, parentPhone } = req.body || {};

    const depositAmt = Number(depositAmount);
    if (!studentId || !Number.isFinite(depositAmt) || depositAmt <= 0) {
      return res.status(400).json({ success: false, message: 'Missing or invalid studentId or depositAmount' });
    }

    // Find student (normalize id/roll)
    const orConditions = [];
    if (mongoose.Types.ObjectId.isValid(studentId)) orConditions.push({ _id: studentId });
    orConditions.push({ roll: studentId });

    const coinsFromDeposit = toEduCoins(depositAmt);
    const transactionId = randomBytes(8).toString('hex').toUpperCase();

    // Non-transactional: always perform sequential updates (works on standalone mongod)
    console.log('[deposit] finding student with:', orConditions);
    const student = await Student.findOne({ $or: orConditions });
    console.log('[deposit] student found:', !!student, student && student._id);
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });

    const oldWalletBalance = student.wallet_balance || 0;
    student.wallet_balance = oldWalletBalance + coinsFromDeposit;
    student.totalCoinsEarned = (student.totalCoinsEarned || 0) + coinsFromDeposit;
    if (parentName) student.parentName = parentName;
    if (parentPhone) student.parentPhone = parentPhone;

    console.log('[deposit] saving student wallet update...');
    await student.save();
    console.log('[deposit] student saved');

    try {
      console.log('[deposit] creating transaction record');
      await Transaction.create({
        txID: transactionId,
        studentId: student._id,
        studentRoll: student.roll,
        items: [{ itemName: 'Parent Deposit - EduCoin Credit', quantity: 1, price: depositAmt }],
        amount: coinsFromDeposit,
        debitAmount: 0,
        creditAmount: coinsFromDeposit,
        studentBalanceAfter: student.coins + student.wallet_balance,
        description: `Parent deposit of ₹${depositAmt} converted to ${coinsFromDeposit} EduCoins`,
        timestamp: new Date(),
        status: 'completed',
        createdBy: 'parent',
        meta: {
          depositAmount,
          conversionRate: CONVERSION_RATE,
          parentName,
          parentPhone,
          coinsAdded: coinsFromDeposit,
          walletBalanceBefore: oldWalletBalance,
          walletBalanceAfter: student.wallet_balance,
          initialCoins: student.coins
        }
      });
    } catch (e) { console.warn('Failed to create transaction record (non-critical):', e && e.message); }

    try {
      console.log('[deposit] adding blockchain block (best-effort)');
      await blockchain.addBlock({
        transactionId,
        studentId: String(student._id),
        studentRoll: student.roll,
        type: 'parent-deposit',
        amount: coinsFromDeposit,
        direction: 'credit',
        description: `Parent deposit: ₹${depositAmt} → ${coinsFromDeposit} EduCoins to wallet`,
        payload: {
          studentName: student.name,
          studentRoll: student.roll,
          parentName: parentName || student.parentName,
          parentPhone: parentPhone || student.parentPhone,
          depositAmount,
          coinsAdded: coinsFromDeposit,
          walletBalanceBefore: oldWalletBalance,
          walletBalanceAfter: student.wallet_balance,
          initialCoins: student.coins,
          totalCoinsBalance: student.coins + student.wallet_balance,
          conversionRate: CONVERSION_RATE,
          timestamp: new Date().toISOString()
        }
      });
    } catch (blockErr) { console.warn('Blockchain record creation failed (non-critical):', blockErr && blockErr.message); }

    return res.json({
      success: true,
      message: `₹${depositAmt} deposited successfully! Added ${coinsFromDeposit} EduCoins to wallet. Wallet balance updated.`,
      student: {
        _id: student._id,
        name: student.name,
        roll: student.roll,
        coins: student.coins,
        wallet_balance: student.wallet_balance,
        totalCoins: student.coins + student.wallet_balance,
        totalCoinsEarned: student.totalCoinsEarned
      },
      deposit: {
        amount: depositAmt,
        coinsAdded: coinsFromDeposit,
        transaction: transactionId,
        walletBalanceBefore: oldWalletBalance,
        walletBalanceAfter: student.wallet_balance,
        initialCoins: student.coins,
        totalCoinsBalance: student.coins + student.wallet_balance
      }
    });
  } catch (error) {
    console.error('Error processing deposit:', error);
    return res.status(500).json({ success: false, message: error.message || 'Server error' });
  }
});


/**
 * GET /api/admin/admission/deposit-history/:studentId
 * Get all deposit transactions for a student
 */
router.get('/admission/deposit-history/:studentId', async (req, res) => {
  try {
    const { studentId } = req.params;

    // Find student first to normalize the ID
    const orConditions = [];
    if (mongoose.Types.ObjectId.isValid(studentId)) {
      orConditions.push({ _id: studentId });
    }
    orConditions.push({ roll: studentId });

    const student = await Student.findOne({ $or: orConditions }).lean();
    if (!student) {
      return res.status(404).json({ 
        success: false, 
        message: 'Student not found' 
      });
    }

    // Get all deposit transactions
    const transactions = await Transaction.find({
      $or: [
        { studentId: student._id },
        { studentId: String(student._id) },
        { studentRoll: student.roll }
      ],
      createdBy: { $in: ['parent', 'admission'] }
    }).sort({ timestamp: -1 }).lean();

    const deposits = transactions.map(tx => ({
      transactionId: tx.txID,
      amount: tx.meta?.depositAmount || tx.amount,
      coinsAdded: tx.meta?.coinsAdded || tx.creditAmount,
      timestamp: tx.timestamp,
      status: tx.status,
      description: tx.description,
      type: tx.meta?.type || 'deposit'
    }));

    const totalDeposited = transactions.reduce((sum, tx) => 
      sum + (tx.meta?.depositAmount || 0), 0
    );
    const totalCoinsFromDeposits = transactions.reduce((sum, tx) => 
      sum + (tx.meta?.coinsAdded || tx.creditAmount || 0), 0
    );

    return res.json({
      success: true,
      student: {
        name: student.name,
        roll: student.roll,
        coins: student.coins
      },
      deposits,
      totalDeposited,
      totalCoinsFromDeposits,
      count: deposits.length
    });

  } catch (error) {
    console.error('Error fetching deposit history:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
});

export default router;
