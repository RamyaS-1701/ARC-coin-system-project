import express from "express";
import cors from "cors";
import bodyParser from "body-parser";
import connectDB from "./config/db.js";
import mongoose from 'mongoose';
import supportsTransactions from './lib/txnSupport.js';
import adminRoutes from "./routes/admin.js";
import admissionRoutes from "./routes/admission.js";
import eventsRouter from './routes/events.js';
import educoinRouter from './routes/educoinRequests.js';
import blockchainRouter from './routes/blockchain.js';
import redeemEducoinRouter from './routes/redeemEducoin.js';
import canteenTransactionsRouter from './routes/canteenTransactions.js';
import parentRouter from './routes/parent.js';
import path from 'path';
import fs from 'fs';
import { randomBytes } from 'crypto';
import coinEmitter from './lib/coinEmitter.js';
import Student from './models/Student.js';
import Block from './models/Block.js';
import Transaction from './models/Transaction.js';
import Book from './models/Book.js';
import IssuedBook from './models/IssuedBook.js';
import { cleanupOrphanServiceTransactions, filterTransactionsForExistingStudents } from './lib/transactionCleanup.js';
// Ensure calls to mongoose.startSession() are safe on standalone MongoDB.
// If the DB does not support transactions, replace startSession with a noop session
// that provides a `withTransaction` helper which simply runs the callback.
{
  const origStart = mongoose.startSession.bind(mongoose);
  mongoose.startSession = async function safeStartSession() {
    try {
      const ok = await supportsTransactions();
      if (ok) return origStart();
    } catch (e) {
      // treat as not supported
    }
    return {
      withTransaction: async (cb) => { return await cb(); },
      startTransaction: () => {},
      abortTransaction: async () => {},
      commitTransaction: async () => {},
      endSession: () => {}
    };
  };
}

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(bodyParser.json());
app.use(express.urlencoded({ extended: true }));
const uploadsDir = path.join(process.cwd(), 'server', 'uploads');
try { fs.mkdirSync(uploadsDir, { recursive: true }); } catch (e) { /* ignore */ }
app.use('/uploads', express.static(uploadsDir));
app.use('/api/admin', adminRoutes);
app.use('/api/admin', admissionRoutes);
app.use('/api/events', eventsRouter);
app.use('/api/educoinRequests', educoinRouter);
app.use('/api/blockchain', blockchainRouter);
app.use('/api/redeem-educoin', redeemEducoinRouter);
app.use('/api/canteen-transactions', canteenTransactionsRouter);
app.use('/api/parent', parentRouter);

async function checkParentSpendingLimit({ studentId, studentRoll, category, amount }) {
  try {
    const amt = Number(amount || 0);
    if (!category || !amt || amt <= 0) return { allowed: true };

    const studentKey = String(studentId || '').trim();
    const rollKey = String(studentRoll || '').trim();
    if (!studentKey && !rollKey) return { allowed: true };

    const limitColl = mongoose.connection.collection('parent_spending_limits');
    const limitDoc = await limitColl.findOne({
      $or: [
        ...(studentKey ? [{ studentId: studentKey }] : []),
        ...(rollKey ? [{ studentId: rollKey }] : [])
      ]
    });

    if (!limitDoc || limitDoc.enabled === false) return { allowed: true };

    const normalizedCategory = category === 'stationery' ? 'stationary' : category;
    const txCategoryMatch =
      normalizedCategory === 'stationary'
        ? { $in: ['stationary', 'stationery'] }
        : normalizedCategory;

    const dayStart = new Date();
    dayStart.setHours(0, 0, 0, 0);

    const dayEnd = new Date();
    dayEnd.setHours(23, 59, 59, 999);

    const identityMatch = {
      $or: [
        ...(studentKey && mongoose.Types.ObjectId.isValid(studentKey) ? [{ studentId: new mongoose.Types.ObjectId(studentKey) }] : []),
        ...(studentKey ? [{ studentRoll: studentKey }] : []),
        ...(rollKey ? [{ studentRoll: rollKey }] : [])
      ]
    };

    const dailyTxs = await Transaction.find({
      ...identityMatch,
      status: 'completed',
      timestamp: { $gte: dayStart, $lte: dayEnd }
    }).select({ amount: 1, debitAmount: 1 }).lean();

    const dailySpent = (dailyTxs || []).reduce((sum, tx) => sum + Number(tx.debitAmount || tx.amount || 0), 0);
    const dailyLimit = Number(limitDoc.dailyLimit || 0);

    if (dailyLimit > 0 && dailySpent + amt > dailyLimit) {
      return {
        allowed: false,
        code: 'DAILY_LIMIT_EXCEEDED',
        message: `Daily limit exceeded. Allowed ₹${dailyLimit.toFixed(2)}, attempted ₹${(dailySpent + amt).toFixed(2)}.`
      };
    }

    const categoryTxs = await Transaction.find({
      ...identityMatch,
      status: 'completed',
      createdBy: txCategoryMatch,
      timestamp: { $gte: dayStart, $lte: dayEnd }
    }).select({ amount: 1, debitAmount: 1 }).lean();

    const categorySpent = (categoryTxs || []).reduce((sum, tx) => sum + Number(tx.debitAmount || tx.amount || 0), 0);
    const categoryLimit = Number(limitDoc.categoryLimits?.[normalizedCategory] || 0);

    if (categoryLimit > 0 && categorySpent + amt > categoryLimit) {
      return {
        allowed: false,
        code: 'CATEGORY_LIMIT_EXCEEDED',
        message: `${normalizedCategory} limit exceeded. Allowed ₹${categoryLimit.toFixed(2)}, attempted ₹${(categorySpent + amt).toFixed(2)}.`
      };
    }

    return { allowed: true };
  } catch (err) {
    console.warn('Parent spending limit check skipped due to error:', err && err.message ? err.message : err);
    return { allowed: true };
  }
}

// Canteen staff login: checks the `canteen` collection in the DB for a matching id/password
app.post('/api/canteen/login', async (req, res) => {
  try {
    const { id, password } = req.body || {};
    if (!id || !password) return res.status(400).json({ success: false, message: 'Missing id or password' });

    // Use the raw collection since there's no Mongoose model defined for the `canteen` collection
    const coll = mongoose.connection.collection('canteen');

    // match id case-insensitively if possible
    const user = await coll.findOne({ $or: [{ id }, { id: { $regex: `^${id}$`, $options: 'i' } }] });
    if (!user) return res.status(401).json({ success: false, message: 'Invalid credentials' });

    // NOTE: this assumes passwords are stored in plaintext in the collection. If you store hashes,
    // replace this comparison with a bcrypt.compare call.
    if (String(user.password) !== String(password)) return res.status(401).json({ success: false, message: 'Invalid credentials' });

    // Successful login
    return res.json({ success: true, staff: { id: user.id || user._id, name: user.name || user.staffName || '' } });
  } catch (err) {
    console.error('Canteen login error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Get canteen wallet balance and transactions (ONLY credit view of unified transactions)
app.get('/api/canteen/wallet/:id', async (req, res) => {
  try {
    const cleanup = await cleanupOrphanServiceTransactions();
    if (cleanup?.deletedCount) {
      console.log(`[cleanup] Deleted ${cleanup.deletedCount} orphan service transaction(s) before canteen wallet read`);
    }

    const { id } = req.params;
    const coll = mongoose.connection.collection('canteen');
    const canteen = await coll.findOne({ $or: [{ id }, { id: { $regex: `^${id}$`, $options: 'i' } }] });
    
    const balance = canteen?.amount_credited || 0;
    
    // Fetch all canteen transactions (each represents a student purchase = canteen credit)
    const transactionsRaw = await Transaction.find({ 
      createdBy: 'canteen'
    }).sort({ timestamp: -1 }).limit(200).lean();

    const transactions = await filterTransactionsForExistingStudents(transactionsRaw);
    
    // Format as credit view (what canteen received). Drop any rows without a student roll
    const creditView = transactions
      .filter(tx => tx && tx.studentRoll)
      .map(tx => ({
        txID: tx.txID,
        studentRoll: tx.studentRoll,
        studentName: tx.studentName || '',
        items: tx.items,
        creditAmount: tx.creditAmount,  // What canteen received
        timestamp: tx.timestamp,
        status: tx.status,
        type: 'credit',
        role: 'canteen',
        description: `Received ${tx.creditAmount} ED from ${tx.studentRoll}`
      }));
    
    // Temporary debug log: output brief canteen wallet payload for troubleshooting
    try {
      console.log('CANTEEN_WALLET_RESPONSE', { id: id, balance: balance, transactionsCount: (creditView || []).length });
    } catch (e) { /* ignore logging errors */ }

    return res.json({ 
      success: true, 
      balance, 
      transactions: creditView,
      canteen 
    });
  } catch (err) {
    console.error('Canteen wallet error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Get blockchain ledger - ALL unified transactions with full debit/credit info
app.get('/api/blockchain/ledger', async (req, res) => {
  try {
    const cleanup = await cleanupOrphanServiceTransactions();
    if (cleanup?.deletedCount) {
      console.log(`[cleanup] Deleted ${cleanup.deletedCount} orphan service transaction(s) before blockchain ledger read`);
    }

    const limit = Math.min(500, Math.max(1, parseInt(req.query.limit || '100')));
    
    // Fetch ALL unified transaction records (each contains both debit and credit info)
    const transactionsRaw = await Transaction.find({ 
      createdBy: 'canteen'
    }).sort({ timestamp: -1 }).limit(limit).lean();

    const transactions = await filterTransactionsForExistingStudents(transactionsRaw);
    
    // Format for blockchain ledger display (shows complete transaction info)
    const ledger = transactions.map(tx => ({
      txID: tx.txID,
      studentId: tx.studentId,
      studentRoll: tx.studentRoll,
      items: tx.items,
      amount: tx.amount,
      debitAmount: tx.debitAmount,
      creditAmount: tx.creditAmount,
      timestamp: tx.timestamp,
      status: tx.status,
      description: `${tx.studentRoll} purchased items - Debit: -${tx.debitAmount} ED, Credit: +${tx.creditAmount} ED`
    }));
    
    return res.json({ 
      success: true, 
      transactions: ledger,
      count: ledger.length
    });
  } catch (err) {
    console.error('Blockchain ledger error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Library staff login: checks the `library` collection in the DB for a matching id/password
app.post('/api/library/login', async (req, res) => {
  try {
    const { id, password } = req.body || {};
    if (!id || !password) return res.status(400).json({ success: false, message: 'Missing id or password' });

    const coll = mongoose.connection.collection('library');
    const user = await coll.findOne({ $or: [{ id }, { id: { $regex: `^${id}$`, $options: 'i' } }] });
    if (!user) return res.status(401).json({ success: false, message: 'Invalid credentials' });

    // Plaintext comparison — replace with bcrypt if you store hashes
    if (String(user.password) !== String(password)) return res.status(401).json({ success: false, message: 'Invalid credentials' });

    return res.json({ success: true, staff: { id: user.id || user._id, name: user.name || user.staffName || '' } });
  } catch (err) {
    console.error('Library login error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Return canteen document by id (read-only)
app.get('/api/canteen/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const coll = mongoose.connection.collection('canteen');
    const doc = await coll.findOne({ $or: [{ id }, { id: { $regex: `^${id}$`, $options: 'i' } }] });
    if (!doc) return res.status(404).json({ success: false, message: 'Canteen not found' });
    return res.json({ success: true, canteen: doc });
  } catch (err) {
    console.error('Error in /api/canteen/:id', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ----- Library: Books CRUD -----
// Get all books
app.get('/api/library/books', async (req, res) => {
  try {
    const books = await Book.find({}).sort({ addedAt: -1 }).lean();
    return res.json({ success: true, books });
  } catch (err) {
    console.error('Error fetching books:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Issue a book to a student: atomically decrement book count (if available) and create an issuedBooks record
app.post('/api/library/issue', async (req, res) => {
  try {
    const { studentId, studentName, department, semester, section, bookId, bookTitle, issueDate, returnDate, issuedBy } = req.body || {};
    if (!studentId || !bookId || !issueDate) return res.status(400).json({ success: false, message: 'Missing required fields' });

    // find book by _id or id
    const bookFilter = (mongoose.Types.ObjectId.isValid(bookId)) ? { _id: bookId } : { $or: [{ id: bookId }, { id: { $regex: `^${bookId}$`, $options: 'i' } }] };

    // Atomically decrement count only if count > 0
    const updatedBook = await Book.findOneAndUpdate(
      { ...bookFilter, count: { $gt: 0 } },
      { $inc: { count: -1 } },
      { new: true }
    ).lean();

    if (!updatedBook) {
      return res.status(400).json({ success: false, message: 'This book is currently unavailable.' });
    }

    // Create issued book record
    const providedEdcoins = (typeof req.body?.edcoins !== 'undefined') ? Number(req.body.edcoins) : 0;

    // Resolve incoming student identifier to a canonical roll string.
    // The frontend should send studentId as the roll (preferred), but it may send an _id.
    const incomingStudent = String(req.body?.studentId || '').trim();
    let resolvedRoll = incomingStudent || '';
    let resolvedStudentDoc = null;
    try {
      if (incomingStudent) {
        // If incoming looks like an ObjectId, try to find by _id first
        if (mongoose.Types.ObjectId.isValid(incomingStudent)) {
          resolvedStudentDoc = await Student.findById(incomingStudent).lean();
        }
        // If not found by _id, try to find by roll (case-insensitive)
        if (!resolvedStudentDoc) {
          resolvedStudentDoc = await Student.findOne({ $or: [{ roll: incomingStudent }, { roll: { $regex: `^${incomingStudent}$`, $options: 'i' } }] }).lean();
        }
        if (resolvedStudentDoc && resolvedStudentDoc.roll) {
          resolvedRoll = String(resolvedStudentDoc.roll);
        }
      }
    } catch (e) {
      console.warn('Could not resolve student by id/roll', e && e.message ? e.message : e);
    }

    const issued = await IssuedBook.create({
      // store the student's roll in studentId so issued records are keyed by roll
      studentId: String(resolvedRoll || req.body?.studentRoll || req.body?.roll || studentId || ''),
      // also keep studentRoll explicitly for clarity
      studentRoll: String(req.body?.studentRoll || req.body?.roll || resolvedRoll || ''),
      studentName: String(studentName || ''),
      department: String(department || ''),
      semester: String(semester || ''),
      section: String(section || ''),
      bookId: String(updatedBook._id || updatedBook.id),
      bookTitle: String(updatedBook.title || bookTitle || updatedBook.name || ''),
      issueDate: new Date(issueDate),
      returnDate: returnDate ? new Date(returnDate) : undefined,
      issuedBy: String(issuedBy || ''),
      edcoins: providedEdcoins
    });

    // Persist/update student's canonical roll in the Student collection when provided.
    try {
      const providedRoll = String(req.body?.studentRoll || req.body?.roll || '').trim();
      if (providedRoll) {
        // try to locate the student document using the original identifier (studentId from payload)
        const origId = studentId;
        const studentFilter = (mongoose.Types.ObjectId.isValid(origId))
          ? { _id: origId }
          : { $or: [{ roll: origId }, { roll: { $regex: `^${origId}$`, $options: 'i' } }] };
        // Attempt to update the student document's roll field.
        await Student.findOneAndUpdate(studentFilter, { $set: { roll: providedRoll } }, { new: true }).lean();
      }
    } catch (e) {
      console.warn('Failed to persist student roll for issued book:', e && e.message ? e.message : e);
    }

    // Write blockchain record for the issued book (no coins deducted)
    try {
      const blockStudentId = String(resolvedStudentDoc?._id || resolvedRoll || studentId || '').trim();
      await blockchain.addBlock({
        studentId: blockStudentId,
        type: 'library-issue',
        amount: 0,
        payload: {
          action: 'book-issue',
          bookId: String(updatedBook._id || updatedBook.id || bookId),
          bookName: String(updatedBook.title || updatedBook.name || 'Book'),
          issueDate: issueDate ? new Date(issueDate) : new Date(),
          dueDate: returnDate ? new Date(returnDate) : null,
          studentRoll: resolvedRoll || studentId,
          issuedBy: issuedBy || '',
          issuedRecordId: issued?._id,
          note: 'Book issued (no EduCoins deducted)',
          category: 'library'
        }
      });
    } catch (e) {
      console.warn('Blockchain addBlock failed (library issue):', e && e.message ? e.message : e);
    }

    return res.json({ success: true, issued, book: updatedBook });
  } catch (err) {
    console.error('Error issuing book:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Get issued books. Query params:
// - active=true => only returned: false
// - studentId=... => filter by studentId
app.get('/api/library/issued', async (req, res) => {
  try {
    const { active, studentId } = req.query || {};
    const filter = {};
    if (String(active) === 'true') filter.returned = false;
    if (studentId) filter.studentId = String(studentId);

    const issued = await IssuedBook.find(filter).sort({ createdAt: -1 }).lean();
    return res.json({ success: true, issued });
  } catch (err) {
    console.error('Error fetching issued books:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Update issued book record (partial update). Example body: { edcoins: 2 }
app.put('/api/library/issued/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!id) return res.status(400).json({ success: false, message: 'Missing id' });
    const body = req.body || {};
    const update = {};
    if (typeof body.edcoins !== 'undefined') update.edcoins = Number(body.edcoins);

    if (Object.keys(update).length === 0) return res.status(400).json({ success: false, message: 'Nothing to update' });

    const updated = await IssuedBook.findOneAndUpdate({ _id: id }, { $set: update }, { new: true }).lean();
    if (!updated) return res.status(404).json({ success: false, message: 'Issued record not found' });
    return res.json({ success: true, issued: updated });
  } catch (err) {
    console.error('Error updating issued record:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

const MS_PER_DAY = 1000 * 60 * 60 * 24;

function normalizeStartOfDay(date) {
  const d = new Date(date || Date.now());
  d.setHours(0, 0, 0, 0);
  d.setMinutes(0, 0, 0, 0);
  d.setSeconds(0, 0, 0, 0);
  d.setMilliseconds(0);
  return d;
}

function computeDaysOverdue(returnDate, referenceDate = new Date()) {
  if (!returnDate) return 0;
  const due = normalizeStartOfDay(returnDate);
  const today = normalizeStartOfDay(referenceDate);
  const diff = Math.floor((today - due) / MS_PER_DAY);
  return diff > 0 ? diff : 0;
}

function libraryStudentFilter(identifier) {
  const needle = String(identifier || '').trim();
  const filters = [];
  if (!needle) return filters;
  if (mongoose.Types.ObjectId.isValid(needle)) filters.push({ _id: needle });
  filters.push({ roll: needle });
  filters.push({ roll: { $regex: `^${needle}$`, $options: 'i' } });
  return filters;
}

async function findLibraryStudent(identifier) {
  const filters = libraryStudentFilter(identifier);
  if (filters.length === 0) return null;
  return await Student.findOne({ $or: filters }).lean();
}

async function processOverduePenaltyForIssued(issued, { session = null } = {}) {
  if (!issued || issued.returned || !issued.returnDate) return null;
  const todayStart = normalizeStartOfDay(new Date());
  const overdueDays = computeDaysOverdue(issued.returnDate, todayStart);
  if (overdueDays <= 0) return null;

  const currentPenalty = Number(issued.edcoins || 0);
  const targetPenalty = overdueDays;
  const delta = Math.max(0, targetPenalty - currentPenalty);
  if (delta <= 0) {
    return {
      issuedId: String(issued._id),
      overdueDays,
      currentPenalty,
      delta: 0,
      updated: false
    };
  }

  const student = await findLibraryStudent(issued.studentRoll || issued.studentId || issued.studentId || issued.studentRoll);
  if (!student) {
    return {
      issuedId: String(issued._id),
      overdueDays,
      currentPenalty,
      delta,
      updated: false,
      error: 'Student not found'
    };
  }

  const coins = Number(student.coins || 0);
  const walletBalance = Number(student.wallet_balance || 0);
  const available = coins + walletBalance;
  if (available <= 0) {
    return {
      issuedId: String(issued._id),
      overdueDays,
      currentPenalty,
      delta,
      deducted: 0,
      updated: false,
      insufficientBalance: true
    };
  }

  // If session not provided, create a new one for this transaction
  const useSession = session || await mongoose.startSession();
  const shouldCommitSession = !session;

  try {
    if (shouldCommitSession) {
      await useSession.withTransaction(async () => {
        await performDeduction();
      });
    } else {
      await performDeduction();
    }
  } finally {
    if (shouldCommitSession) {
      await useSession.endSession();
    }
  }

  async function performDeduction() {
    const deductAmount = Math.min(delta, available);
    const inc = {};
    if (coins >= deductAmount) {
      inc.coins = -deductAmount;
    } else {
      inc.coins = -coins;
      inc.wallet_balance = -(deductAmount - coins);
    }

    const updatedStudent = await Student.findOneAndUpdate(
      { _id: student._id },
      { $inc: inc },
      { new: true, session: useSession }
    );

    if (!updatedStudent) {
      return {
        issuedId: String(issued._id),
        overdueDays,
        currentPenalty,
        delta,
        deducted: 0,
        updated: false,
        error: 'Failed to update student wallet'
      };
    }

    // Add to library wallet
    await mongoose.connection.collection('library').updateOne(
      { $or: [{ id: 'library' }, { id: { $regex: `^library$`, $options: 'i' } }] },
      { $inc: { amount_credited: deductAmount }, $setOnInsert: { id: 'library', name: 'Library' } },
      { upsert: true, session: useSession }
    );

    // Update issued book penalty
    const updatedIssued = await IssuedBook.findOneAndUpdate(
      { _id: issued._id },
      { $set: { edcoins: currentPenalty + deductAmount } },
      { new: true, session: useSession }
    );

    // Record transaction
    const txId = randomBytes(8).toString('hex').toUpperCase();
    const timestamp = new Date();
    const studentRoll = String(student.roll || issued.studentRoll || issued.studentId || '').trim();
    const totalBalanceAfter = (Number(updatedStudent.coins || 0) + Number(updatedStudent.wallet_balance || 0));
    const previousBalance = (Number(student.coins || 0) + Number(student.wallet_balance || 0));

    const txDocs = await Transaction.create([{
      txID: txId,
      studentId: updatedStudent._id,
      studentRoll: studentRoll || String(updatedStudent._id),
      items: [{ itemName: issued.bookTitle || issued.bookId || 'Book', quantity: 1, price: deductAmount }],
      amount: deductAmount,
      debitAmount: deductAmount,
      creditAmount: deductAmount,
      studentBalanceAfter: totalBalanceAfter,
      description: `Automatic overdue fine - ${issued.bookTitle || issued.bookId || 'Book'}`,
      timestamp,
      status: 'completed',
      createdBy: 'library',
      meta: {
        actionType: 'overdue-fine',
        bookId: issued.bookId,
        bookName: issued.bookTitle || issued.bookId || 'Book',
        dueDate: issued.returnDate,
        overdueDays,
        deducted: deductAmount,
        previousBalance,
        remainingBalance: totalBalanceAfter,
        studentName: issued.studentName || updatedStudent.name || '',
        direction: 'student->library'
      }
    }], { session: useSession });

    const tx = Array.isArray(txDocs) ? txDocs[0] : txDocs;

    // Record blockchain entries (fire and forget)
    try {
      await blockchain.addBlock({
        studentId: studentRoll || String(updatedStudent._id),
        type: 'library-penalty-student',
        amount: deductAmount,
        payload: {
          txID: txId,
          studentRoll,
          studentId: String(updatedStudent._id),
          bookName: issued.bookTitle || issued.bookId || 'Book',
          dueDate: issued.returnDate,
          overdueDays,
          deducted: deductAmount,
          reason: 'Automatic overdue deduction',
          actionType: 'overdue-fine',
          timestamp
        }
      });
    } catch (e) {
      console.warn('Blockchain addBlock failed (library overdue student):', e && e.message ? e.message : e);
    }

    try {
      await blockchain.addBlock({
        studentId: studentRoll || String(updatedStudent._id),
        type: 'library-penalty-library',
        amount: deductAmount,
        payload: {
          txID: txId,
          studentRoll,
          studentId: String(updatedStudent._id),
          bookName: issued.bookTitle || issued.bookId || 'Book',
          dueDate: issued.returnDate,
          overdueDays,
          deducted: deductAmount,
          reason: 'Automatic overdue deduction received',
          actionType: 'overdue-fine',
          timestamp
        }
      });
    } catch (e) {
      console.warn('Blockchain addBlock failed (library overdue library):', e && e.message ? e.message : e);
    }

    return {
      issuedId: String(issued._id),
      overdueDays,
      deducted: deductAmount,
      updated: true,
      currentPenalty: currentPenalty + deductAmount,
      remainingBalance: totalBalanceAfter,
      student: updatedStudent,
      issued: updatedIssued,
      transaction: tx
    };
  }

  return await performDeduction();
}

async function processOverdueLibraryPenalties() {
  const todayStart = normalizeStartOfDay(new Date());
  const overdueRecords = await IssuedBook.find({ returned: false, returnDate: { $lt: todayStart } }).lean();
  if (!overdueRecords || overdueRecords.length === 0) {
    return { success: true, processed: 0, deductions: 0, overdueRecords: 0 };
  }

  let processed = 0;
  let deductions = 0;
  const details = [];

  for (const issued of overdueRecords) {
    try {
      const result = await processOverduePenaltyForIssued(issued);
      if (result && result.updated) {
        processed += 1;
        deductions += Number(result.deducted || 0);
        details.push(result);
      }
    } catch (err) {
      console.error('Error processing overdue penalty for issued record', issued._id, err);
    }
  }

  return { success: true, processed, deductions, overdueRecords: overdueRecords.length, details };
}

// Batch-update edcoins for overdue issued records and apply automatic penalty deduction for each overdue day
app.post('/api/library/update-edcoins', async (req, res) => {
  try {
    const result = await processOverdueLibraryPenalties();
    return res.json({ success: true, ...result });
  } catch (err) {
    console.error('Error processing overdue library penalties:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Diagnostic: list registered routes (useful to confirm running server exposes expected endpoints)
app.get('/__routes', (req, res) => {
  try {
    const routes = [];
    function inspectStack(stack, prefix = ''){
      stack.forEach(layer => {
        if(layer.route && layer.route.path){
          const methods = Object.keys(layer.route.methods).join(',').toUpperCase();
          routes.push({ path: prefix + layer.route.path, methods });
        } else if(layer.name === 'router' && layer.handle && layer.handle.stack){
          inspectStack(layer.handle.stack, prefix + (layer.regexp && layer.regexp.source ? '' : ''));
        }
      });
    }
    if(app && app._router && app._router.stack) inspectStack(app._router.stack);
    return res.json({ success: true, routes });
  } catch (err) {
    console.error('Error listing routes', err);
    return res.status(500).json({ success: false, message: 'Could not list routes' });
  }
});

// Mark issued book as returned and increment book count
app.post('/api/library/return/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!id) return res.status(400).json({ success: false, message: 'Missing id' });

    // find issued record
    const issued = await IssuedBook.findOne({ _id: id }).lean();
    if (!issued) return res.status(404).json({ success: false, message: 'Issued record not found' });
    if (issued.returned) return res.status(400).json({ success: false, message: 'Already returned' });

    const actualReturnDate = new Date();
    // mark returned
    const updatedIssued = await IssuedBook.findOneAndUpdate(
      { _id: id },
      { $set: { returned: true, actualReturnDate, edcoins: typeof issued.edcoins === 'number' ? issued.edcoins : 0 } },
      { new: true }
    ).lean();

    // increment book count
    try{
      const bookFilter = (mongoose.Types.ObjectId.isValid(issued.bookId)) ? { _id: issued.bookId } : { $or: [{ id: issued.bookId }, { id: { $regex: `^${issued.bookId}$`, $options: 'i' } }] };
      await Book.findOneAndUpdate(bookFilter, { $inc: { count: 1 } });
    }catch(e){ console.warn('Failed to increment book count', e); }

    // Blockchain record for on-time return (no penalty)
    try {
      const blockStudentId = String(issued.studentRoll || issued.studentId || id || '').trim();
      await blockchain.addBlock({
        studentId: blockStudentId,
        type: 'library-return',
        amount: 0,
        payload: {
          action: 'book-return',
          bookId: issued.bookId,
          bookName: issued.bookTitle || issued.bookId || 'Book',
          dueDate: issued.returnDate ? new Date(issued.returnDate) : null,
          returnDate: actualReturnDate,
          penaltyAmount: 0,
          studentRoll: issued.studentRoll || issued.studentId,
          category: 'library'
        }
      });
    } catch (e) {
      console.warn('Blockchain addBlock failed (library return):', e && e.message ? e.message : e);
    }

    return res.json({ success: true, issued: updatedIssued });
  } catch (err) {
    console.error('Return error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Credit amount_credited to the library collection (used when students pay educoins to library)
// Library transaction endpoint: Handles penalty payment + blockchain recording + wallet updates
app.post('/api/library/penalty-payment', async (req, res) => {
  console.log('\n🔥🔥🔥 ===== LIBRARY PENALTY PAYMENT CALLED ===== 🔥🔥🔥');
  console.log('Request body:', JSON.stringify(req.body, null, 2));
  
  try {
    const { studentId, bookName, amount } = req.body || {};
    const penaltyAmount = Number(amount || 0);
    
    console.log(`Processing penalty: studentId=${studentId}, bookName=${bookName}, amount=${penaltyAmount}`);
    
    if (!studentId || !penaltyAmount || penaltyAmount <= 0) {
      console.log('❌ Invalid request - missing studentId or amount');
      return res.status(400).json({ success: false, message: 'studentId and positive amount required' });
    }

    const libraryGuard = await checkParentSpendingLimit({
      studentId,
      studentRoll: studentId,
      category: 'library',
      amount: penaltyAmount
    });

    if (!libraryGuard.allowed) {
      return res.status(403).json({ success: false, message: libraryGuard.message, code: libraryGuard.code, blocked: true });
    }

    // Resolve student by _id or roll
    const orConditions = [];
    if (mongoose.Types.ObjectId.isValid(studentId)) orConditions.push({ _id: studentId });
    orConditions.push({ roll: studentId });
    orConditions.push({ roll: { $regex: `^${studentId}$`, $options: 'i' } });

    // Use transaction if supported
    let result = null;
    try {
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          // 1) Deduct from student wallet (must have sufficient balance)
          const studentDoc = await Student.findOneAndUpdate(
            { $or: orConditions, coins: { $gte: penaltyAmount } },
            { $inc: { coins: -penaltyAmount } },
            { new: true, session }
          );
          
          if (!studentDoc) {
            const exists = await Student.findOne({ $or: orConditions }).session(session);
            if (!exists) {
              const err = new Error('Student not found');
              err.statusCode = 404;
              throw err;
            }
            const err = new Error('Insufficient EduCoins');
            err.statusCode = 400;
            throw err;
          }

          // 2) Credit library wallet
          const libraryColl = mongoose.connection.collection('library');
          await libraryColl.updateOne(
            { $or: [{ id: 'library' }, { id: { $regex: `^library$`, $options: 'i' } }] },
            { $inc: { amount_credited: penaltyAmount }, $setOnInsert: { id: 'library', name: 'Library' } },
            { upsert: true, session }
          );

          // 3) Create transaction record
          const txId = randomBytes(8).toString('hex').toUpperCase();
          const timestamp = new Date();
          
          await Transaction.create([{
            txID: txId,
            studentId: studentDoc._id,
            studentRoll: studentDoc.roll,
            items: [{ itemName: bookName || 'Book', quantity: 1, price: penaltyAmount }],
            amount: penaltyAmount,
            debitAmount: penaltyAmount,
            creditAmount: penaltyAmount,
            studentBalanceAfter: studentDoc.coins,
            description: `Library late return penalty - ${bookName || 'Book'}`,
            timestamp: timestamp,
            status: 'completed',
            createdBy: 'library',
            meta: { bookName: bookName || 'Book', transactionType: 'libraryPenalty' }
          }], { session });

          // 4) Create blockchain records (both student debit and library credit)
          const studentRoll = studentDoc.roll || String(studentDoc._id);
          
          // Student-side debit block
          const studentBlock = await blockchain.addBlock({
            studentId: studentRoll,
            type: 'library-penalty-student',
            amount: penaltyAmount,
            payload: {
              txID: txId,
              studentRoll: studentRoll,
              studentId: String(studentDoc._id),
              bookName: bookName || 'Book',
              reason: 'Late return penalty',
              actionType: 'penalty-debit',
              timestamp: timestamp
            }
          });

          // Library-side credit block
          const libraryBlock = await blockchain.addBlock({
            studentId: studentRoll,
            type: 'library-penalty-library',
            amount: penaltyAmount,
            payload: {
              txID: txId,
              studentRoll: studentRoll,
              studentId: String(studentDoc._id),
              bookName: bookName || 'Book',
              reason: 'Late return penalty received',
              actionType: 'penalty-credit',
              timestamp: timestamp
            }
          });

          console.log(`✅ Library penalty recorded: ${penaltyAmount} ED from ${studentRoll} for ${bookName}`);
          console.log(`   Student block:`, studentBlock.transactionId);
          console.log(`   Library block:`, libraryBlock.transactionId);

          result = {
            success: true,
            studentId: String(studentDoc._id),
            studentRoll: studentRoll,
            coins: studentDoc.coins,
            penaltyAmount: penaltyAmount,
            bookName: bookName,
            studentBlockId: studentBlock.transactionId,
            libraryBlockId: libraryBlock.transactionId,
            txId: txId,
            timestamp: timestamp
          };
        }, { readPreference: 'primary' });
      } finally {
        session.endSession();
      }
    } catch (txErr) {
      console.warn('Transaction failed, attempting fallback:', txErr?.message);
      // Fallback to non-transactional (best-effort)
      const studentDoc = await Student.findOneAndUpdate(
        { $or: orConditions, coins: { $gte: penaltyAmount } },
        { $inc: { coins: -penaltyAmount } },
        { new: true }
      );
      
      if (!studentDoc) {
        const exists = await Student.findOne({ $or: orConditions });
        if (!exists) return res.status(404).json({ success: false, message: 'Student not found' });
        return res.status(400).json({ success: false, message: 'Insufficient EduCoins' });
      }

      // Credit library
      await mongoose.connection.collection('library').updateOne(
        { $or: [{ id: 'library' }, { id: { $regex: `^library$`, $options: 'i' } }] },
        { $inc: { amount_credited: penaltyAmount }, $setOnInsert: { id: 'library', name: 'Library' } },
        { upsert: true }
      );

      // Create transaction
      const txId = randomBytes(8).toString('hex').toUpperCase();
      const timestamp = new Date();
      await Transaction.create({
        txID: txId,
        studentId: studentDoc._id,
        studentRoll: studentDoc.roll,
        items: [{ itemName: bookName || 'Book', quantity: 1, price: penaltyAmount }],
        amount: penaltyAmount,
        debitAmount: penaltyAmount,
        creditAmount: penaltyAmount,
        studentBalanceAfter: studentDoc.coins,
        description: `Library late return penalty - ${bookName || 'Book'}`,
        timestamp: timestamp,
        status: 'completed',
        createdBy: 'library',
        meta: { bookName: bookName || 'Book', transactionType: 'libraryPenalty' }
      });

      // Create blockchain blocks (fallback)
      const studentRoll = studentDoc.roll || String(studentDoc._id);
      
      const studentBlock = await blockchain.addBlock({
        studentId: studentRoll,
        type: 'library-penalty-student',
        amount: penaltyAmount,
        payload: {
          txID: txId,
          studentRoll: studentRoll,
          bookName: bookName || 'Book',
          reason: 'Late return penalty',
          timestamp: timestamp
        }
      });

      const libraryBlock = await blockchain.addBlock({
        studentId: studentRoll,
        type: 'library-penalty-library',
        amount: penaltyAmount,
        payload: {
          txID: txId,
          studentRoll: studentRoll,
          bookName: bookName || 'Book',
          reason: 'Late return penalty received',
          timestamp: timestamp
        }
      });

      result = {
        success: true,
        studentId: String(studentDoc._id),
        studentRoll: studentRoll,
        coins: studentDoc.coins,
        penaltyAmount: penaltyAmount,
        bookName: bookName,
        studentBlockId: studentBlock.transactionId,
        libraryBlockId: libraryBlock.transactionId,
        txId: txId,
        timestamp: timestamp
      };
    }

    return res.json(result);
  } catch (err) {
    console.error('Error processing library penalty payment:', err);
    return res.status(500).json({ success: false, message: 'Server error', error: err?.message });
  }
});

// Get library transaction history (all penalties paid)
app.get('/api/library/history', async (req, res) => {
  try {
    const limit = Math.min(500, Math.max(10, parseInt(req.query.limit || '200')));

    const txFilter = {
      createdBy: 'library',
      $or: [
        { 'meta.actionType': 'late-return-penalty' },
        { 'meta.direction': 'student->library' }
      ]
    };

    const txs = await Transaction.find(txFilter)
      .sort({ timestamp: -1, createdAt: -1 })
      .limit(limit)
      .lean();

    const entries = (txs || []).map((tx) => {
      const meta = tx.meta || {};
      return {
        txId: tx.txID,
        studentRoll: tx.studentRoll || (meta.studentRoll || '—'),
        studentName: meta.studentName || '',
        bookName: (Array.isArray(tx.items) && tx.items[0]?.itemName) || meta.bookName || 'Book',
        amount: Number(tx.amount || 0),
        overdueDays: Number(meta.overdueDays || 0),
        previousBalance: Number(meta.previousBalance || 0),
        remainingBalance: Number(meta.remainingBalance || tx.studentBalanceAfter || 0),
        newBalance: Number(meta.remainingBalance || 0),
        libraryWalletCredit: Number(meta.libraryWalletCredit || tx.creditAmount || 0),
        paymentStatus: meta.paymentStatus || tx.status || 'completed',
        fineReason: meta.fineReason || '',
        timestamp: tx.timestamp || tx.createdAt,
        status: `Book Returned Successfully – ${Number(tx.amount || 0)} EduCoins Deducted`
      };
    });

    if (entries.length > 0) {
      return res.json({ success: true, entries, count: entries.length });
    }

    // Fallback to blockchain history if no transactions are found
    const blocks = await Block.find({ type: 'library-penalty-library' })
      .sort({ timestamp: -1, createdAt: -1 })
      .limit(limit)
      .lean();

    const blockEntries = (blocks || []).map((b) => {
      const payload = b.payload || {};
      return {
        txId: b.transactionId,
        hash: b.currentHash,
        studentRoll: payload.studentRoll || payload.roll || b.studentId || '—',
        studentId: payload.studentId || '—',
        bookName: payload.bookName || 'Book',
        amount: Math.abs(Number(b.amount || payload.penaltyAmount || 0)),
        timestamp: b.timestamp || b.createdAt,
        status: 'Verified on Blockchain'
      };
    });

    return res.json({ success: true, entries: blockEntries, count: blockEntries.length });
  } catch (err) {
    console.error('Error fetching library history:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Get library overdue summary for active overdue issued records
app.get('/api/library/overdue-summary', async (req, res) => {
  try {
    const todayStart = normalizeStartOfDay(new Date());
    const issued = await IssuedBook.find({ returned: false, returnDate: { $lt: todayStart } }).lean();
    const entries = await Promise.all((issued || []).map(async (item) => {
      const overdueDays = computeDaysOverdue(item.returnDate, todayStart);
      const student = await findLibraryStudent(item.studentRoll || item.studentId);
      const remainingBalance = student ? (Number(student.coins || 0) + Number(student.wallet_balance || 0)) : null;
      return {
        issuedId: String(item._id),
        studentId: item.studentId,
        studentRoll: item.studentRoll,
        studentName: item.studentName || '',
        bookName: item.bookTitle || item.bookId || 'Book',
        dueDate: item.returnDate,
        overdueDays,
        currentPenalty: Number(item.edcoins || 0),
        pendingFine: Math.max(0, overdueDays - Number(item.edcoins || 0)),
        remainingBalance
      };
    }));

    const totalOverdueDays = entries.reduce((sum, item) => sum + Number(item.overdueDays || 0), 0);
    const totalEduCoinsDeducted = entries.reduce((sum, item) => sum + Number(item.currentPenalty || 0), 0);
    const totalPendingFine = entries.reduce((sum, item) => sum + Number(item.pendingFine || 0), 0);

    return res.json({
      success: true,
      count: entries.length,
      totalOverdueDays,
      finePerDay: 1,
      totalEduCoinsDeducted,
      totalPendingFine,
      entries
    });
  } catch (err) {
    console.error('Error fetching overdue summary:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Legacy endpoint for backward compatibility
app.post('/api/library/credit', async (req, res) => {
  try {
    const amount = Number(req.body?.amount || 0);
    if (!amount || amount <= 0) return res.status(400).json({ success: false, message: 'Invalid amount' });

    const coll = mongoose.connection.collection('library');
    const result = await coll.updateOne(
      { $or: [{ id: 'library' }, { id: { $regex: `^library$`, $options: 'i' } }] },
      { $inc: { amount_credited: amount }, $setOnInsert: { id: 'library', name: 'Library' } },
      { upsert: true }
    );

    return res.json({ success: true, updated: (result.modifiedCount || result.upsertedCount || 1) });
  } catch (err) {
    console.error('Error crediting library amount:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Library ledger transaction endpoint: handles coin transfer + blockchain record
app.post('/api/library/ledger', async (req, res) => {
  try {
    const { studentId, librarianId, actionType, amount, description } = req.body || {};
    const amt = Number(amount || 0);
    if (!studentId || !amt) return res.status(400).json({ success: false, message: 'studentId and non-zero amount required' });

    if (amt > 0) {
      const libraryLedgerGuard = await checkParentSpendingLimit({
        studentId,
        studentRoll: studentId,
        category: 'library',
        amount: Math.abs(amt)
      });

      if (!libraryLedgerGuard.allowed) {
        return res.status(403).json({ success: false, message: libraryLedgerGuard.message, code: libraryLedgerGuard.code, blocked: true });
      }
    }

    // Resolve student by _id or roll
    const orConditions = [];
    if (mongoose.Types.ObjectId.isValid(studentId)) orConditions.push({ _id: studentId });
    orConditions.push({ roll: studentId });
    orConditions.push({ roll: { $regex: `^${studentId}$`, $options: 'i' } });

    const absAmt = Math.abs(amt);
    let studentDoc = null;

    if (amt > 0) {
      // Student pays library: debit student
      studentDoc = await Student.findOneAndUpdate({ $or: orConditions, coins: { $gte: absAmt } }, { $inc: { coins: -absAmt } }, { new: true }).lean();
      if (!studentDoc) {
        const exists = await Student.findOne({ $or: orConditions }).lean();
        if (!exists) return res.status(404).json({ success: false, message: 'Student not found' });
        return res.status(400).json({ success: false, message: 'Insufficient EduCoins' });
      }
    } else {
      // Library rewards student: credit student
      studentDoc = await Student.findOneAndUpdate({ $or: orConditions }, { $inc: { coins: absAmt } }, { new: true }).lean();
      if (!studentDoc) return res.status(404).json({ success: false, message: 'Student not found' });
    }

    // Update library wallet (amount_credited)
    const coll = mongoose.connection.collection('library');
    const libInc = amt > 0 ? absAmt : -absAmt;
    await coll.updateOne(
      { $or: [{ id: 'library' }, { id: { $regex: `^library$`, $options: 'i' } }] },
      { $inc: { amount_credited: libInc }, $setOnInsert: { id: 'library', name: 'Library' } },
      { upsert: true }
    );

    const txId = randomBytes(8).toString('hex').toUpperCase();
    const ts = new Date();
    const resolvedRoll = studentDoc?.roll || studentId;
    const isDebitForStudent = amt > 0;

    const tx = await Transaction.create({
      txID: txId,
      studentId: studentDoc?._id,
      studentRoll: resolvedRoll,
      items: [],
      amount: absAmt,
      debitAmount: isDebitForStudent ? absAmt : 0,
      creditAmount: absAmt,
      timestamp: ts,
      status: 'completed',
      createdBy: 'library',
      meta: { librarianId: librarianId || '', actionType: actionType || '', direction: isDebitForStudent ? 'student->library' : 'library->student' }
    });

    try {
      await blockchain.addBlock({
        txID: txId,
        studentId: studentDoc?._id,
        studentRoll: resolvedRoll,
        items: [],
        amount: absAmt,
        debitAmount: isDebitForStudent ? absAmt : 0,
        creditAmount: absAmt,
        timestamp: ts,
        status: '✔ Verified',
        type: 'library-transaction',
        actionType: actionType || ''
      });
    } catch (e) {
      console.warn('Blockchain addBlock failed (library ledger):', e && e.message);
    }

    try { coinEmitter.emit('coinUpdate', { roll: resolvedRoll, coins: studentDoc?.coins }); } catch (e) { /* ignore */ }

    return res.json({ success: true, transaction: tx, student: studentDoc });
  } catch (err) {
    console.error('Error in /api/library/ledger', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Get current library credited amount
app.get('/api/library/credit', async (req, res) => {
  try {
    const coll = mongoose.connection.collection('library');
    // fetch all matching docs; prefer the second document if present
    const docs = await coll.find({}).toArray();
    let doc = null;
    if (docs && docs.length >= 2) {
      doc = docs[1]; // second object (index 1)
    } else if (docs && docs.length === 1) {
      doc = docs[0];
    } else {
      // fallback: try to find by id 'library'
      doc = await coll.findOne({ $or: [{ id: 'library' }, { id: { $regex: `^library$`, $options: 'i' } }] });
    }

    // support both field names: credited_amount or amount_credited
    const amount = (doc && (typeof doc.credited_amount === 'number' ? doc.credited_amount : (typeof doc.amount_credited === 'number' ? doc.amount_credited : Number(doc.credited_amount || doc.amount_credited || 0)))) || 0;
    return res.json({ success: true, amount_credited: amount, library: doc || null });
  } catch (err) {
    console.error('Error fetching library credit:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Student-facing library ledger: penalties paid (student debit blocks)
app.get('/api/library/ledger/student', async (req, res) => {
  try {
    const { studentId, roll } = req.query || {};
    console.log('\n========== 📚 LIBRARY LEDGER STUDENT REQUEST =========');
    console.log(`📚 GET /api/library/ledger/student`);
    console.log(`  Query studentId: "${studentId}"`);
    console.log(`  Query roll: "${roll}"`);
    
    if (!studentId && !roll) {
      console.warn('  ⚠️ ERROR: No studentId or roll provided');
      return res.status(400).json({ success: false, message: 'studentId or roll is required' });
    }

    // CRITICAL: Prioritize roll over studentId because blocks are created with roll as studentId
      const needle = String(roll || studentId || '').trim();
    const limit = Math.min(300, Math.max(10, parseInt(req.query.limit || '120')));
    console.log(`  Normalized needle: "${needle}"`);
    console.log(`  Limit: ${limit}`);

    const txFilter = {
      createdBy: 'library',
      $or: [
        { 'meta.actionType': 'late-return-penalty' },
        { 'meta.direction': 'student->library' }
      ]
    };
    if (mongoose.Types.ObjectId.isValid(needle)) {
      txFilter.$or.push({ studentId: mongoose.Types.ObjectId(needle) });
    }
    txFilter.$or.push({ studentRoll: needle });

    const txs = await Transaction.find(txFilter)
      .sort({ timestamp: -1, createdAt: -1 })
      .limit(limit)
      .lean();

    if (txs && txs.length > 0) {
      const entries = txs.map((tx) => {
        const meta = tx.meta || {};
        return {
          txId: tx.txID,
          hash: tx._id,
          action: 'Penalty',
          bookName: (Array.isArray(tx.items) && tx.items[0]?.itemName) || meta.bookName || 'Book',
          eduCoins: Number(tx.amount || 0),
          overdueDays: Number(meta.overdueDays || 0),
          dueDate: meta.dueDate || null,
          returnDate: meta.returnDate || null,
          remainingBalance: Number(meta.remainingBalance || tx.studentBalanceAfter || 0),
          timestamp: tx.timestamp || tx.createdAt,
          status: meta.paymentStatus ? `Book Returned Successfully – ${Number(tx.amount || 0)} EduCoins Deducted` : tx.status,
          fineReason: meta.fineReason || 'Overdue Return'
        };
      });
      console.log(`  ✅ Returning ${entries.length} transaction entries`);
      console.log('========== END REQUEST =========\n');
      return res.json({ success: true, entries, count: entries.length });
    }

    // Fallback to student penalty blocks (debit records)
    const filter = { 
      type: 'library-penalty-student',
      $or: [
        { studentId: needle },
        { 'payload.studentRoll': needle },
        { 'payload.studentId': needle }
      ]
    };
    console.log(`  Filter:`, JSON.stringify(filter, null, 2));

    // Query student penalty blocks (debit records)
    const blocks = await Block.find(filter)
      .sort({ timestamp: -1, createdAt: -1 })
      .limit(limit)
      .lean();

    console.log(`  📍 Found ${blocks?.length || 0} blocks from database`);
    
    if (blocks && blocks.length > 0) {
      console.log(`  Block details:`);
      blocks.forEach((b, idx) => {
        console.log(`    [${idx}] txId=${b.transactionId}, amount=${b.amount}, type=${b.type}`);
        console.log(`         studentId=${b.studentId}, roll=${b.payload?.studentRoll}`);
      });
    }

    const entries = (blocks || []).map((b) => {
      const payload = b.payload || {};
      const amount = Math.abs(Number(b.amount || payload.penaltyAmount || 0));
      const description = payload.bookName ? `Book Returned Successfully – ${amount} EduCoins Deducted` : `Fine Paid – ${amount} EduCoins`;
      return {
        txId: b.transactionId,
        hash: b.currentHash,
        action: 'Penalty',
        bookName: payload.bookName || 'Book',
        eduCoins: amount,
        dueDate: null,
        returnDate: payload.returnDate || null,
        timestamp: b.timestamp || b.createdAt,
        status: description,
        fineReason: payload.fineReason || 'Overdue Return'
      };
    });

    console.log(`  ✅ Returning ${entries.length} mapped entries`);
    console.log('========== END REQUEST =========\n');
    return res.json({ success: true, entries, count: entries.length });
  } catch (err) {
    console.error('❌ Error fetching student library ledger:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Student-facing attendance rewards ledger: event attendance rewards (blockchain)
app.get('/api/attendance/ledger/student', async (req, res) => {
  try {
    const { studentId, roll } = req.query || {};
    console.log('\n========== 📝 ATTENDANCE LEDGER STUDENT REQUEST =========');
    console.log(`📝 GET /api/attendance/ledger/student`);
    console.log(`  Query studentId: "${studentId}"`);
    console.log(`  Query roll: "${roll}"`);
    
    if (!studentId && !roll) {
      console.warn('  ⚠️ ERROR: No studentId or roll provided');
      return res.status(400).json({ success: false, message: 'studentId or roll is required' });
    }

    // CRITICAL: Prioritize roll over studentId because blocks are created with roll as studentId
    const needle = String(roll || studentId || '').trim();
    const limit = Math.min(300, Math.max(10, parseInt(req.query.limit || '120')));
    console.log(`  Normalized needle: "${needle}"`);
    console.log(`  Limit: ${limit}`);

    // Query attendance reward blocks
    const blocks = await Block.find({ 
      type: 'attendance-reward',
      $or: [
        { studentId: needle },
        { studentId: { $regex: `^${needle}$`, $options: 'i' } },
        { 'payload.studentRoll': needle },
        { 'payload.studentRoll': { $regex: `^${needle}$`, $options: 'i' } }
      ]
    })
      .sort({ timestamp: -1, createdAt: -1 })
      .limit(limit)
      .lean();

    console.log(`  📍 Found ${blocks?.length || 0} attendance-reward blocks from database`);
    
    if (blocks && blocks.length > 0) {
      console.log(`  Block details:`);
      blocks.forEach((b, idx) => {
        console.log(`    [${idx}] txId=${b.transactionId}, amount=${b.amount}, event=${b.payload?.eventName}`);
      });
    }

    const entries = (blocks || []).map((b) => {
      const payload = b.payload || {};
      const amount = Math.abs(Number(b.amount || 0));
      
      return {
        txId: b.transactionId,
        hash: b.currentHash,
        action: 'Event Reward',
        eventName: payload.eventName || 'Event',
        duration: payload.durationMinutes || 0,
        eduCoins: amount,
        dueDate: null,
        returnDate: null,
        timestamp: b.timestamp || b.createdAt,
        status: 'Verified on Blockchain'
      };
    });

    console.log(`  ✅ Returning ${entries.length} mapped entries`);
    console.log('========== END REQUEST =========\n');
    return res.json({ success: true, entries, count: entries.length });
  } catch (err) {
    console.error('❌ Error fetching student attendance ledger:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Student-facing class attendance rewards: Regular class attendance marked as present
app.get('/api/attendance/class/student', async (req, res) => {
  try {
    const { studentId, roll } = req.query || {};
    console.log('\n========== 📚 CLASS ATTENDANCE REWARDS REQUEST =========');
    console.log(`📚 GET /api/attendance/class/student`);
    console.log(`  Query studentId: "${studentId}"`);
    console.log(`  Query roll: "${roll}"`);
    
    if (!studentId && !roll) {
      console.warn('  ⚠️ ERROR: No studentId or roll provided');
      return res.status(400).json({ success: false, message: 'studentId or roll is required' });
    }

    // Prioritize roll over studentId
    const needle = String(roll || studentId || '').trim();
    const limit = Math.min(300, Math.max(10, parseInt(req.query.limit || '120')));
    console.log(`  Normalized needle: "${needle}"`);
    console.log(`  Limit: ${limit}`);

    // First, get ALL attendance records to debug
    console.log(`  📋 Checking database for ANY attendance records...`);
    const allAttendance = await mongoose.connection.collection('attendance').find({}).limit(3).toArray();
    console.log(`  📋 Sample attendance records (first 3):`, JSON.stringify(allAttendance, null, 2));

    // Find Attendance records where student was marked Present
    console.log(`  🔍 Querying for student with roll: "${needle}"`);
    const attendanceRecords = await mongoose.connection.collection('attendance').find({
      $or: [
        { 'attendanceList.roll': needle },
        { 'attendanceList.roll': { $regex: `^${needle}$`, $options: 'i' } }
      ]
    })
      .sort({ date: -1 })
      .limit(limit)
      .toArray();

    console.log(`  📍 Found ${attendanceRecords?.length || 0} attendance records for roll ${needle}`);
    if (attendanceRecords.length > 0) {
      console.log(`  📋 First record:`, JSON.stringify(attendanceRecords[0], null, 2));
    }

    const entries = [];
    
    // Process each attendance record
    attendanceRecords.forEach((record, idx) => {
      const attendanceList = record.attendanceList || [];
      console.log(`  📝 Record ${idx}: ${attendanceList.length} students in attendance list`);
      
      const student = attendanceList.find(s => 
        String(s.roll).toLowerCase() === needle.toLowerCase() ||
        String(s.roll) === needle
      );

      if (student) {
        console.log(`    ✓ Found student: ${student.roll} - Status: ${student.status}`);
        
        if (student.status === 'Present') {
          // Each present attendance gives +1 ED reward
          entries.push({
            txId: `ATT-${record._id}-${student.roll}`,
            hash: null,
            action: 'Class Attendance',
            eventName: record.subject || 'Class',
            duration: null,
            eduCoins: 1,
            subject: record.subject || 'Unknown',
            date: record.date,
            timestamp: record.date,
            status: 'Class Attended',
            type: 'class-attendance'
          });
        }
      } else {
        console.log(`    ✗ Student not found in attendance list for this record`);
      }
    });

    console.log(`  ✅ Returning ${entries.length} class attendance entries`);
    console.log('========== END REQUEST =========\n');
    return res.json({ success: true, entries, count: entries.length });
  } catch (err) {
    console.error('❌ Error fetching class attendance:', err);
    return res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
});

// Library-facing penalty ledger (credits received) pulled from blockchain
app.get('/api/library/ledger/penalties', async (req, res) => {
  try {
    const limit = Math.min(500, Math.max(10, parseInt(req.query.limit || '200')));
    // Only query library-penalty-library blocks (library-side records)
    const typeSet = ['library-penalty-library'];

    const blocks = await Block.find({ type: { $in: typeSet } })
      .sort({ timestamp: -1, createdAt: -1 })
      .limit(limit)
      .lean();

    console.log('📚 Library penalties query - found blocks:', blocks?.length || 0, 'typeSet:', typeSet);

    const entries = (blocks || []).map((b) => {
      const payload = b.payload || {};
      // Use amount from block (should be the penalty amount)
      const amount = Math.abs(Number(b.amount || payload.penaltyAmount || 0));
      console.log('  📌 Block:', { type: b.type, blockAmount: b.amount, payloadAmount: payload.penaltyAmount, calculatedAmount: amount, studentRoll: payload.studentRoll });
      return {
        txId: b.transactionId,
        hash: b.currentHash,
        studentRoll: payload.studentRoll || payload.roll || b.studentId || '—',
        bookName: payload.bookName || payload.bookTitle || payload.bookId || 'Book',
        eduCoins: amount,
        timestamp: b.timestamp || b.createdAt,
        rawType: b.type,
        status: 'Verified on Blockchain'
      };
    });

    // Fallback: if no blockchain entries, show Transaction records created by library
    if (entries.length === 0) {
      const txs = await Transaction.find({ createdBy: 'library' })
        .sort({ timestamp: -1 })
        .limit(limit)
        .lean();
      
      const fallbackEntries = (txs || []).filter(tx => Number(tx.creditAmount || 0) > 0).map((tx) => ({
        txId: tx.txID || tx._id,
        hash: tx.meta?.verificationHash || '—',
        studentRoll: tx.studentRoll || tx.studentId || '—',
        bookName: (tx.meta?.bookName) || (tx.items?.[0]?.itemName) || 'Book',
        eduCoins: Math.abs(Number(tx.creditAmount || 0)),
        timestamp: tx.timestamp || tx.createdAt,
        rawType: 'transaction-fallback',
        status: 'Verified on Blockchain'
      }));
      
      console.log('📚 Library penalties - using fallback transactions:', fallbackEntries.length);
      return res.json({ success: true, entries: fallbackEntries, count: fallbackEntries.length });
    }

    console.log('📚 Library penalties - returning blockchain entries:', entries.length);
    return res.json({ success: true, entries, count: entries.length });
  } catch (err) {
    console.error('Error fetching library penalty ledger:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Complete return + educoin transfer in one server-side operation (transactional when supported)
// Body: { issuedId }  OR { studentId } (will pick first active issued record)
app.post('/api/library/return-with-educoin', async (req, res) => {
  try {
    const { issuedId, studentId } = req.body || {};

    // locate the issued record
    let issued = null;
    if (issuedId) {
      issued = await IssuedBook.findOne({ _id: issuedId, returned: false }).lean();
      if (!issued) return res.status(404).json({ success: false, message: 'Issued record not found or already returned' });
    } else if (studentId) {
      // find first active issued record for the student
      issued = await IssuedBook.findOne({ studentId: String(studentId), returned: false }).lean();
      if (!issued) return res.status(404).json({ success: false, message: 'No active issued record found for student' });
    } else {
      return res.status(400).json({ success: false, message: 'Missing issuedId or studentId' });
    }

    const dueDate = issued.returnDate ? new Date(issued.returnDate) : null; // treat returnDate as due date
    const actualReturnDate = new Date();
    const startOfDay = (d) => { const dt = new Date(d); dt.setHours(0, 0, 0, 0); return dt; };
    const dueStart = dueDate ? startOfDay(dueDate) : null;
    const returnStart = startOfDay(actualReturnDate);
    const msPerDay = 1000 * 60 * 60 * 24;

    // derive penalty: calculate elapsed overdue days and only charge the remaining fine that has not already been deducted
    const alreadyDeducted = Number(issued.edcoins || 0) || 0;
    const daysLate = dueStart ? Math.max(0, Math.floor((returnStart - dueStart) / msPerDay)) : 0;
    const penaltyAmount = Math.max(0, daysLate - alreadyDeducted);
    const isActuallyLate = dueStart ? returnStart > dueStart : false;

    console.log('📚 Book return calculation:', {
      daysLate,
      alreadyDeducted,
      penaltyAmount,
      isActuallyLate,
      dueDate: dueDate?.toISOString(),
      actualReturnDate: actualReturnDate.toISOString()
    });

    // if book is not late or there is no remaining fine to collect, mark returned and exit
    if (!isActuallyLate || penaltyAmount <= 0) {
      const updatedIssued = await IssuedBook.findOneAndUpdate(
        { _id: issued._id },
        { $set: { returned: true, edcoins: Math.max(alreadyDeducted, daysLate), actualReturnDate } },
        { new: true }
      );
      try {
        const bookFilter = (mongoose.Types.ObjectId.isValid(issued.bookId)) ? { _id: issued.bookId } : { $or: [{ id: issued.bookId }, { id: { $regex: `^${issued.bookId}$`, $options: 'i' } }] };
        await Book.findOneAndUpdate(bookFilter, { $inc: { count: 1 } });
      } catch (e) { console.warn('Failed to increment book count (on-time return)', e); }
      return res.json({ success: true, issued: updatedIssued, message: 'Returned on time — no penalty applied' });
    }

    // determine student filter (accept ObjectId or roll)
    const orConditions = [];
    const sid = String(issued.studentId || issued.studentRoll || issued.roll || studentId || '');
    if (mongoose.Types.ObjectId.isValid(sid)) orConditions.push({ _id: sid });
    orConditions.push({ roll: sid });
    orConditions.push({ roll: { $regex: `^${sid}$`, $options: 'i' } });

    const txId = randomBytes(8).toString('hex').toUpperCase();
    const metaBase = {
      actionType: 'late-return-penalty',
      bookId: issued.bookId,
      bookName: issued.bookTitle || issued.bookId || 'Book',
      dueDate: dueDate || null,
      returnDate: actualReturnDate,
      penaltyAmount,
      fineReason: 'Overdue Return',
      paymentStatus: 'Success',
      isLate: true,
      direction: 'student->library'
    };

    // Helper to write ledger blocks (return + student penalty debit + library penalty credit)
    const writeLibraryLedgerEntries = async ({ studentIdValue, studentRollValue, txIdValue, penaltyAmountValue }) => {
      const roll = String(studentRollValue || studentIdValue || '').trim();
      const entries = {};

      // Return record (with penalty context)
      try {
        entries.returnBlock = await blockchain.addBlock({
          studentId: roll,
          type: 'library-return',
          amount: 0,
          payload: {
            action: 'book-return',
            bookId: issued.bookId,
            bookName: metaBase.bookName,
            dueDate,
            returnDate: actualReturnDate,
            penaltyAmount: penaltyAmountValue,
            studentRoll: roll,
            txID: txIdValue,
            isLate: true,
            category: 'library'
          }
        });
      } catch (e) {
        console.warn('Blockchain addBlock failed (library return-with-penalty return record):', e && e.message ? e.message : e);
      }

      // Student-side penalty debit
      try {
        entries.studentPenaltyBlock = await blockchain.addBlock({
          studentId: roll,
          type: 'library-penalty-student',
          amount: penaltyAmountValue,
          payload: {
            ...metaBase,
            penaltyAmount: penaltyAmountValue,
            studentRoll: roll,
            txID: txIdValue,
            ledgerSide: 'student',
            category: 'library'
          }
        });
        console.log('✅ Created library-penalty-student block:', { roll, amount: penaltyAmountValue, txId: entries.studentPenaltyBlock?.transactionId });
      } catch (e) {
        console.warn('Blockchain addBlock failed (library penalty student):', e && e.message ? e.message : e);
      }

      // Library-side penalty credit
      try {
        entries.libraryPenaltyBlock = await blockchain.addBlock({
          studentId: roll,
          type: 'library-penalty-library',
          amount: penaltyAmountValue,
          payload: {
            ...metaBase,
            penaltyAmount: penaltyAmountValue,
            studentRoll: roll,
            txID: txIdValue,
            ledgerSide: 'library',
            category: 'library'
          }
        });
        console.log('✅ Created library-penalty-library block:', { roll, amount: penaltyAmountValue, txId: entries.libraryPenaltyBlock?.transactionId });
      } catch (e) {
        console.warn('Blockchain addBlock failed (library penalty library credit):', e && e.message ? e.message : e);
      }

      return entries;
    };

    // Attempt transaction
    try {
      const session = await mongoose.startSession();
      let txResult = null;
      try {
        await session.withTransaction(async () => {
          // 1) Deduct student's total wallet balance atomically (coins + wallet_balance)
          const studentDoc = await Student.findOne({ $or: orConditions }).session(session);
          if (!studentDoc) {
            const err = new Error('Student not found'); err.statusCode = 404; throw err;
          }

          const coins = typeof studentDoc.coins === 'number' ? studentDoc.coins : Number(studentDoc.coins || 0);
          const walletBalance = typeof studentDoc.wallet_balance === 'number' ? studentDoc.wallet_balance : Number(studentDoc.wallet_balance || 0);
          const availableBalance = coins + walletBalance;

          if (availableBalance < penaltyAmount) {
            const err = new Error('Insufficient EduCoins'); err.statusCode = 400; throw err;
          }

          const inc = {};
          if (coins >= penaltyAmount) {
            inc.coins = -penaltyAmount;
          } else {
            inc.coins = -coins;
            inc.wallet_balance = -(penaltyAmount - coins);
          }

          const updatedStudent = await Student.findOneAndUpdate({ _id: studentDoc._id }, { $inc: inc }, { new: true, session });
          if (!updatedStudent) {
            const err = new Error('Failed to update student wallet'); err.statusCode = 500; throw err;
          }

          // 2) Credit library amount_credited (upsert)
          const coll = mongoose.connection.collection('library');
          await coll.updateOne(
            { $or: [{ id: 'library' }, { id: { $regex: `^library$`, $options: 'i' } }] },
            { $inc: { amount_credited: penaltyAmount }, $setOnInsert: { id: 'library', name: 'Library' } },
            { upsert: true, session }
          );

          // 3) Mark issued record returned and ensure edcoins + actual return are set
          const updatedIssued = await IssuedBook.findOneAndUpdate(
            { _id: issued._id },
            { $set: { returned: true, edcoins: penaltyAmount, actualReturnDate } },
            { new: true, session }
          );
          if (!updatedIssued) {
            const err = new Error('Failed to update issued record'); err.statusCode = 500; throw err;
          }

          // 4) Increment book count
          try {
            const bookFilter = (mongoose.Types.ObjectId.isValid(issued.bookId)) ? { _id: issued.bookId } : { $or: [{ id: issued.bookId }, { id: { $regex: `^${issued.bookId}$`, $options: 'i' } }] };
            await Book.findOneAndUpdate(bookFilter, { $inc: { count: 1 } }, { session });
          } catch (e) { console.warn('Failed to increment book count (tx)', e); }

          // 5) Record transaction (penalty debit from student, credit to library)
          const transactionBalanceAfter = (typeof updatedStudent.coins === 'number' ? updatedStudent.coins : Number(updatedStudent.coins || 0)) +
            (typeof updatedStudent.wallet_balance === 'number' ? updatedStudent.wallet_balance : Number(updatedStudent.wallet_balance || 0));
          const txDocs = await Transaction.create([
            {
              txID: txId,
              studentId: updatedStudent._id,
              studentRoll: updatedStudent.roll,
              items: [{ itemName: metaBase.bookName, quantity: 1, price: penaltyAmount }],
              amount: penaltyAmount,
              debitAmount: penaltyAmount,
              creditAmount: penaltyAmount,
              studentBalanceAfter: transactionBalanceAfter,
              description: `Late return penalty — ${metaBase.bookName}`,
              timestamp: actualReturnDate,
              status: 'completed',
              createdBy: 'library',
              meta: {
                ...metaBase,
                studentName: updatedStudent.name || updatedStudent.studentName || '',
                previousBalance: transactionBalanceAfter + penaltyAmount,
                remainingBalance: transactionBalanceAfter,
                libraryWalletCredit: penaltyAmount,
                paymentStatus: 'Success',
                fineReason: 'Overdue Return'
              }
            }
          ], { session });
          const transaction = Array.isArray(txDocs) ? txDocs[0] : txDocs;

          // emit coin update
          try { coinEmitter.emit('coinUpdate', { roll: updatedStudent.roll, coins: updatedStudent.coins }); } catch (e) {}

          txResult = { success: true, student: updatedStudent, issued: updatedIssued, transaction };
        }, { readPreference: 'primary' });
      } finally { session.endSession(); }

      if (!txResult) return res.status(500).json({ success: false, message: 'Transaction failed' });

      // Write blockchain ledger entries (return + debit + credit) after DB commit
      const ledgerBlocks = await writeLibraryLedgerEntries({
        studentIdValue: txResult.student?._id || issued.studentId,
        studentRollValue: txResult.student?.roll || issued.studentRoll || issued.studentId,
        txIdValue: txId,
        penaltyAmountValue: penaltyAmount
      });

      const studentCoins = typeof txResult.student?.coins === 'number' ? txResult.student.coins : Number(txResult.student?.coins || 0);
      const studentWallet = typeof txResult.student?.wallet_balance === 'number' ? txResult.student.wallet_balance : Number(txResult.student?.wallet_balance || 0);
      txResult.previousBalance = studentCoins + studentWallet + penaltyAmount;
      txResult.newBalance = studentCoins + studentWallet;
      console.log('📖 Ledger blocks written:', { 
        returnBlockId: ledgerBlocks.returnBlock?.transactionId,
        studentPenaltyBlockId: ledgerBlocks.studentPenaltyBlock?.transactionId,
        libraryPenaltyBlockId: ledgerBlocks.libraryPenaltyBlock?.transactionId,
        penaltyAmount
      });
      if (ledgerBlocks.studentPenaltyBlock && txResult.transaction) {
        try {
          await Transaction.updateOne({ txID: txId }, { $set: { 'meta.verificationHash': ledgerBlocks.studentPenaltyBlock.currentHash } });
          txResult.transaction.meta = { ...(txResult.transaction.meta || {}), verificationHash: ledgerBlocks.studentPenaltyBlock.currentHash };
        } catch (e) {
          console.warn('Failed to attach verification hash to transaction (tx path):', e && e.message ? e.message : e);
        }
      }

      return res.json(txResult);
    } catch (txErr) {
      // fall back to non-transactional flow if transactions unsupported
      console.warn('Transaction failed or not supported, falling back to best-effort flow:', txErr && txErr.message ? txErr.message : txErr);
      // Non-transactional fallback: deduct student, credit library, mark returned, increment book count (best-effort)

      // 1) Deduct student atomically from total wallet balance (coins + wallet_balance)
      const studentDoc = await Student.findOne({ $or: orConditions });
      if (!studentDoc) {
        return res.status(404).json({ success: false, message: 'Student not found' });
      }

      const coins = typeof studentDoc.coins === 'number' ? studentDoc.coins : Number(studentDoc.coins || 0);
      const walletBalance = typeof studentDoc.wallet_balance === 'number' ? studentDoc.wallet_balance : Number(studentDoc.wallet_balance || 0);
      const availableBalance = coins + walletBalance;
      if (availableBalance < penaltyAmount) {
        return res.status(400).json({ success: false, message: 'Insufficient EduCoins' });
      }

      const inc = {};
      if (coins >= penaltyAmount) {
        inc.coins = -penaltyAmount;
      } else {
        inc.coins = -coins;
        inc.wallet_balance = -(penaltyAmount - coins);
      }

      const updatedStudent = await Student.findOneAndUpdate({ _id: studentDoc._id }, { $inc: inc }, { new: true });
      if (!updatedStudent) {
        return res.status(500).json({ success: false, message: 'Failed to update student wallet' });
      }

      // 2) Credit library (best-effort)
      try {
        const coll = mongoose.connection.collection('library');
        await coll.updateOne(
          { $or: [{ id: 'library' }, { id: { $regex: `^library$`, $options: 'i' } }] },
          { $inc: { amount_credited: penaltyAmount }, $setOnInsert: { id: 'library', name: 'Library' } },
          { upsert: true }
        );
      } catch (e) { console.warn('Library credit failed (fallback):', e); }

      // 3) Mark issued returned
      const updatedIssued = await IssuedBook.findOneAndUpdate(
        { _id: issued._id },
        { $set: { returned: true, edcoins: penaltyAmount, actualReturnDate } },
        { new: true }
      );

      // 4) Increment book count (best-effort)
      try {
        const bookFilter = (mongoose.Types.ObjectId.isValid(issued.bookId)) ? { _id: issued.bookId } : { $or: [{ id: issued.bookId }, { id: { $regex: `^${issued.bookId}$`, $options: 'i' } }] };
        await Book.findOneAndUpdate(bookFilter, { $inc: { count: 1 } });
      } catch (e) { console.warn('Failed to increment book count (fallback)', e); }

      // 5) Record transaction
      const combinedBalanceAfter = (typeof updatedStudent.coins === 'number' ? updatedStudent.coins : Number(updatedStudent.coins || 0)) +
        (typeof updatedStudent.wallet_balance === 'number' ? updatedStudent.wallet_balance : Number(updatedStudent.wallet_balance || 0));
      const transaction = await Transaction.create({
        txID: txId,
        studentId: updatedStudent._id,
        studentRoll: updatedStudent.roll,
        items: [{ itemName: metaBase.bookName, quantity: 1, price: penaltyAmount }],
        amount: penaltyAmount,
        debitAmount: penaltyAmount,
        creditAmount: penaltyAmount,
        studentBalanceAfter: combinedBalanceAfter,
        description: `Late return penalty — ${metaBase.bookName}`,
        timestamp: actualReturnDate,
        status: 'completed',
        createdBy: 'library',
        meta: {
          ...metaBase,
          studentName: updatedStudent.name || updatedStudent.studentName || '',
          previousBalance: combinedBalanceAfter + penaltyAmount,
          remainingBalance: combinedBalanceAfter,
          libraryWalletCredit: penaltyAmount,
          paymentStatus: 'Success'
        }
      });

      // Blockchain (best-effort)
      const ledgerBlocks = await writeLibraryLedgerEntries({
        studentIdValue: updatedStudent._id,
        studentRollValue: updatedStudent.roll || issued.studentRoll || issued.studentId,
        txIdValue: txId,
        penaltyAmountValue: penaltyAmount
      });
      if (ledgerBlocks.studentPenaltyBlock) {
        try {
          await Transaction.updateOne({ txID: txId }, { $set: { 'meta.verificationHash': ledgerBlocks.studentPenaltyBlock.currentHash } });
          transaction.meta = { ...(transaction.meta || {}), verificationHash: ledgerBlocks.studentPenaltyBlock.currentHash };
        } catch (e) { console.warn('Failed to attach verification hash to transaction (fallback path):', e && e.message ? e.message : e); }
      }

      try { coinEmitter.emit('coinUpdate', { roll: updatedStudent.roll, coins: updatedStudent.coins }); } catch (e) {}
      const updatedCombinedBalance = (typeof updatedStudent.coins === 'number' ? updatedStudent.coins : Number(updatedStudent.coins || 0)) +
        (typeof updatedStudent.wallet_balance === 'number' ? updatedStudent.wallet_balance : Number(updatedStudent.wallet_balance || 0));
      return res.json({
        success: true,
        student: updatedStudent,
        issued: updatedIssued,
        transaction,
        fallback: true,
        previousBalance: updatedCombinedBalance + penaltyAmount,
        newBalance: updatedCombinedBalance
      });
    }
  } catch (err) {
    console.error('Return-with-educoin error:', err && err.stack ? err.stack : err);
    const status = err?.statusCode || 500;
    return res.status(status).json({ success: false, message: err?.message || 'Server error' });
  }
});

// Create a book
app.post('/api/library/books', async (req, res) => {
  try {
    const { title, author, category, id, count } = req.body || {};
    if (!title || !author) return res.status(400).json({ success: false, message: 'Missing title or author' });

    const doc = {
      title: String(title).trim(),
      author: String(author).trim(),
      category: String(category || 'General').trim(),
      id: id ? String(id).trim() : undefined,
      count: Number(count || 0),
      addedAt: new Date()
    };

    // If caller provided an `id`/ISBN, prefer upsert by that id to avoid duplicates.
    if (doc.id) {
      const filter = { $or: [{ id: doc.id }, { id: { $regex: `^${doc.id}$`, $options: 'i' } }] };
      const updated = await Book.findOneAndUpdate(filter, { $set: doc }, { upsert: true, new: true }).lean();
      return res.status(200).json({ success: true, book: updated });
    }

    const created = await Book.create(doc);
    return res.status(201).json({ success: true, book: created });
  } catch (err) {
    console.error('Error creating book:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Update a book by _id or id
app.put('/api/library/books/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const body = req.body || {};
    const filter = (mongoose.Types.ObjectId.isValid(id)) ? { _id: id } : { $or: [{ id }, { id: { $regex: `^${id}$`, $options: 'i' } }] };
    const update = {
      ...(body.title ? { title: String(body.title).trim() } : {}),
      ...(body.author ? { author: String(body.author).trim() } : {}),
      ...(body.category ? { category: String(body.category).trim() } : {}),
      ...(body.id ? { id: String(body.id).trim() } : {}),
      ...(typeof body.count !== 'undefined' ? { count: Number(body.count) } : {})
    };

    const updated = await Book.findOneAndUpdate(filter, { $set: update }, { new: true }).lean();
    if (!updated) return res.status(404).json({ success: false, message: 'Book not found' });
    return res.json({ success: true, book: updated });
  } catch (err) {
    console.error('Error updating book:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Delete a book by _id or id
app.delete('/api/library/books/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const filter = (mongoose.Types.ObjectId.isValid(id)) ? { _id: id } : { $or: [{ id }, { id: { $regex: `^${id}$`, $options: 'i' } }] };
    const deleted = await Book.findOneAndDelete(filter).lean();
    if (!deleted) return res.status(404).json({ success: false, message: 'Book not found' });
    return res.json({ success: true });
  } catch (err) {
    console.error('Error deleting book:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Simple student details endpoint used by the canteen scanner frontend.
// Returns name and department for a scanned student id (roll or _id).
app.get('/api/studentdetails/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const orConditions = [];
    if (mongoose.Types.ObjectId.isValid(id)) orConditions.push({ _id: id });
    // match roll case-insensitively to be more forgiving of barcode casing
    orConditions.push({ roll: id });
    orConditions.push({ roll: { $regex: `^${id}$`, $options: 'i' } });

    const student = await Student.findOne({ $or: orConditions }).lean();
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });

    // Map fields to the simple shape the frontend expects (include coins, wallet balance, and imageUrl)
    const coins = typeof student.coins === 'number' ? student.coins : Number(student.coins || 0);
    const walletBalance = typeof student.wallet_balance === 'number' ? student.wallet_balance : Number(student.wallet_balance || 0);
    return res.json({
      success: true,
      name: student.name || '',
      department: student.dept || '',
      coins,
      wallet_balance: walletBalance,
      totalCoins: coins + walletBalance,
      imageUrl: student.imageUrl || ''
    });
  } catch (err) {
    console.error('Error in /api/studentdetails/:id', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Stationary student details: lookup in the 'stationary' collection (staff/student records for stationary purchases)
app.get('/api/stationary/studentdetails/:id', async (req, res) => {
  try {
    console.log('[stationary.studentdetails] params=', req.params);
    const { id } = req.params;
    const coll = mongoose.connection.collection('stationary');
    // try matching common fields: id, adminId, roll
    const orConditions = [ { id }, { id: { $regex: `^${id}$`, $options: 'i' } }, { adminId: id }, { adminId: { $regex: `^${id}$`, $options: 'i' } }, { roll: id }, { roll: { $regex: `^${id}$`, $options: 'i' } } ];
    const doc = await coll.findOne({ $or: orConditions });
    if (!doc) return res.status(404).json({ success: false, message: 'Student not found' });

    const name = doc.name || doc.studentName || doc.staffName || '';
    // support several balance field names
    const balance = typeof doc.amount_credited === 'number' ? doc.amount_credited : (typeof doc.credits === 'number' ? doc.credits : (typeof doc.coins === 'number' ? doc.coins : Number(doc.amount || 0)));
    return res.json({ success: true, name, balance });
  } catch (err) {
    console.error('Error in /api/stationary/studentdetails/:id', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Deduct educoins from a stationary student's credited amount. Body: { amount: number }
app.post('/api/stationary/studentdetails/:id/deduct', async (req, res) => {
  try {
    const { id } = req.params;
    const amount = Number(req.body.amount || 0);
    if (!amount || amount <= 0) return res.status(400).json({ success: false, message: 'Invalid amount' });

    const coll = mongoose.connection.collection('stationary');
    // Attempt an atomic decrement on a numeric balance field 'amount_credited' (preferred), fallback to 'credits' or 'coins'
    // We'll try multiple field names by attempting findOneAndUpdate with a filter expecting sufficient balance for each possible field.

    const fieldCandidates = ['amount_credited', 'credits', 'coins', 'amount'];
    let updated = null;
    for (const field of fieldCandidates) {
      try {
        const filter = { $or: [ { id }, { id: { $regex: `^${id}$`, $options: 'i' } }, { adminId: id }, { adminId: { $regex: `^${id}$`, $options: 'i' } }, { roll: id }, { roll: { $regex: `^${id}$`, $options: 'i' } } ] };
        filter[field] = { $gte: amount };
        const update = { $inc: { [field]: -amount } };
        const opts = { returnDocument: 'after' };
        const resu = await coll.findOneAndUpdate(filter, update, opts);
        if (resu && resu.value) { updated = { doc: resu.value, field }; break; }
      } catch (e) {
        console.warn('Stationary deduct attempt failed for field', field, e && e.message ? e.message : e);
      }
    }

    if (!updated) {
      // Determine if user exists but has insufficient funds
      const exists = await coll.findOne({ $or: [ { id }, { id: { $regex: `^${id}$`, $options: 'i' } }, { adminId: id }, { adminId: { $regex: `^${id}$`, $options: 'i' } }, { roll: id }, { roll: { $regex: `^${id}$`, $options: 'i' } } ] });
      if (!exists) return res.status(404).json({ success: false, message: 'Student not found' });
      return res.status(400).json({ success: false, message: 'Insufficient balance' });
    }

    const newBalance = typeof updated.doc.amount_credited === 'number' ? updated.doc.amount_credited : (typeof updated.doc.credits === 'number' ? updated.doc.credits : (typeof updated.doc.coins === 'number' ? updated.doc.coins : Number(updated.doc.amount || 0)));
    return res.json({ success: true, balance: newBalance });
  } catch (err) {
    console.error('Stationary deduct error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Checkout: deduct from student's coins and credit stationary's amount_credited
// Body: { studentId, amount }
app.post('/api/stationary/checkout', async (req, res) => {
  try {
    const { studentId, amount, items } = req.body || {};
    const amt = Number(amount || 0);
    if (!studentId || !amt || amt <= 0) return res.status(400).json({ success: false, message: 'Invalid studentId or amount' });

    // match student by _id or roll
    const orConditions = [];
    if (mongoose.Types.ObjectId.isValid(studentId)) orConditions.push({ _id: studentId });
    orConditions.push({ roll: studentId });
    orConditions.push({ roll: { $regex: `^${studentId}$`, $options: 'i' } });

    // Atomically decrement student's coins if sufficient
    const updatedStudent = await Student.findOneAndUpdate({ $or: orConditions, coins: { $gte: amt } }, { $inc: { coins: -amt } }, { new: true }).lean();
    if (!updatedStudent) {
      // check existence
      const exists = await Student.findOne({ $or: orConditions }).lean();
      if (!exists) return res.status(404).json({ success: false, message: 'Student not found' });
      return res.status(400).json({ success: false, message: 'Insufficient educoins' });
    }

    // Note: No longer updating stale stationary collection field
    // Summary endpoint now calculates from actual transactions

    const newStationary = null;

    // Record stationary transaction and blockchain block
    try {
      const txId = randomBytes(8).toString('hex').toUpperCase();
      const txItems = Array.isArray(items) ? items.map(function(it){
        return { itemName: (it.name || it.itemName), quantity: (it.quantity || it.qty || 1), price: (it.price || 0) };
      }) : [];
      const timestamp = new Date();

      await Transaction.create({
        txID: txId,
        studentId: updatedStudent._id,
        studentRoll: updatedStudent.roll,
        items: txItems,
        amount: amt,
        debitAmount: amt,
        creditAmount: amt,
        studentBalanceAfter: updatedStudent.coins,
        description: 'Stationary purchase',
        timestamp: timestamp,
        status: 'completed',
        createdBy: 'stationary',
        meta: { stationaryId: 'stationary' }
      });

      try {
        await blockchain.addBlock({
          txID: txId,
          studentId: updatedStudent._id,
          studentRoll: updatedStudent.roll,
          items: txItems,
          amount: amt,
          debitAmount: amt,
          creditAmount: amt,
          timestamp: timestamp,
          status: '✔ Verified',
          type: 'stationary-purchase'
        });
      } catch (e) {
        console.warn('Blockchain addBlock failed (stationary checkout):', e && e.message);
      }
      try { coinEmitter.emit('coinUpdate', { roll: updatedStudent.roll, coins: updatedStudent.coins }); } catch (e) { }
    } catch (e) {
      console.warn('Stationary transaction recording failed:', e && e.message);
    }

    return res.json({ success: true, student: updatedStudent });
  } catch (err) {
    console.error('Error in /api/stationary/checkout', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// POST /confirmPayment
// Body: { studentId, totalAmount, items }
// ENFORCES STRICT WEEKLY TRANSACTION LIMIT: Maximum 2 transactions per week
app.post('/confirmPayment', async (req, res) => {
  try {
    console.log('[confirmPayment] Incoming request body=', req.body);
    const { studentId, totalAmount } = req.body || {};
    const amt = Number(totalAmount || 0);
    
    if (!studentId || !amt || amt <= 0) {
      console.log('[confirmPayment] Validation failed: invalid studentId or totalAmount');
      return res.status(400).json({ 
        success: false, 
        message: 'Invalid studentId or totalAmount' 
      });
    }

    const stationaryGuard = await checkParentSpendingLimit({
      studentId,
      studentRoll: studentId,
      category: 'stationary',
      amount: amt
    });

    if (!stationaryGuard.allowed) {
      return res.status(403).json({ success: false, blocked: true, code: stationaryGuard.code, message: stationaryGuard.message });
    }

    console.log(`\n[confirmPayment] ========== START PAYMENT ==========`);
    console.log(`[confirmPayment] StudentId: ${studentId}`);
    console.log(`[confirmPayment] Amount: ${amt}`);

    // ===== CRITICAL ENFORCEMENT: Check weekly limit BEFORE processing payment =====
    // This is a final safeguard to prevent payment if somehow limit was exceeded
    // Calculate week range (Monday-Saturday)
    const today = new Date();
    const day = today.getDay();
    const daysToMonday = day === 0 ? -6 : (day === 1 ? 0 : 1 - day);
    const weekStart = new Date(today);
    weekStart.setDate(weekStart.getDate() + daysToMonday);
    weekStart.setHours(0, 0, 0, 0);
    
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 5);
    weekEnd.setHours(23, 59, 59, 999);
    
    const weekTransactionCount = await Transaction.countDocuments({
      studentRoll: studentId,
      createdBy: 'stationary',
      timestamp: { $gte: weekStart, $lte: weekEnd },
      status: 'completed'
    });

    console.log(`[confirmPayment] Weekly transaction count verification: ${weekTransactionCount}/2`);

    // HARD BLOCK: Do NOT process payment if limit exceeded
    if (weekTransactionCount >= 2) {
      console.log(`[confirmPayment] ❌ HARD BLOCK ENFORCED - Weekly limit exceeded (${weekTransactionCount}/2)`);
      console.log(`[confirmPayment] Rejecting payment for studentId: ${studentId}`);
      console.log(`[confirmPayment] ========== END PAYMENT (BLOCKED) ==========\n`);
      
      return res.status(403).json({ 
        success: false, 
        allowed: false,
        message: 'Weekly transaction limit exceeded. No payment will be processed. Maximum 2 transactions per week allowed.'
      });
    }

    // ===== End critical enforcement =====

    // Build flexible match: _id or roll (case-insensitive)
    const orConditions = [];
    if (mongoose.Types.ObjectId.isValid(studentId)) orConditions.push({ _id: studentId });
    orConditions.push({ roll: studentId });
    orConditions.push({ roll: { $regex: `^${studentId}$`, $options: 'i' } });

    // Decrement student's coins only if they have enough
    const updatedStudent = await Student.findOneAndUpdate(
      { $or: orConditions, coins: { $gte: amt } }, 
      { $inc: { coins: -amt } }, 
      { new: true }
    ).lean();
    
    if (!updatedStudent) {
      // Determine reason
      const exists = await Student.findOne({ $or: orConditions }).lean();
      if (!exists) {
        console.log(`[confirmPayment] Student not found: ${studentId}`);
        return res.status(404).json({ success: false, message: 'Student not found' });
      }
      console.log(`[confirmPayment] Insufficient coins for student: ${studentId}`);
      return res.status(400).json({ success: false, message: 'Insufficient educoins' });
    }

    console.log(`[confirmPayment] ✅ Student coins deducted - New balance: ${updatedStudent.coins}`);

    // Note: No longer updating stale stationary collection field
    // Summary endpoint now calculates from actual transactions
    console.log(`[confirmPayment] ✅ Transaction will be recorded and calculated in summary`);

    // Record stationary transaction and blockchain block
    try {
      const txId = randomBytes(8).toString('hex').toUpperCase();
      const txItems = Array.isArray(req.body && req.body.items) ? req.body.items.map(function(it){
        return { itemName: (it.name || it.itemName), quantity: (it.quantity || it.qty || 1), price: (it.price || 0) };
      }) : [];
      const timestamp = new Date();

      await Transaction.create({
        txID: txId,
        studentId: updatedStudent._id,
        studentRoll: updatedStudent.roll,
        items: txItems,
        amount: amt,
        debitAmount: amt,
        creditAmount: amt,
        studentBalanceAfter: updatedStudent.coins,
        description: 'Stationary purchase',
        timestamp: timestamp,
        status: 'completed',
        createdBy: 'stationary',
        meta: { stationaryId: 'stationary' }
      });

      console.log(`[confirmPayment] ✅ Transaction record created`);

      try {
        await blockchain.addBlock({
          txID: txId,
          studentId: updatedStudent._id,
          studentRoll: updatedStudent.roll,
          items: txItems,
          amount: amt,
          debitAmount: amt,
          creditAmount: amt,
          timestamp: timestamp,
          status: '✔ Verified',
          type: 'stationary-purchase'
        });
        console.log(`[confirmPayment] ✅ Blockchain block added`);
      } catch (e) {
        console.warn('Blockchain addBlock failed (confirmPayment):', e && e.message);
      }
      try { coinEmitter.emit('coinUpdate', { roll: updatedStudent.roll, coins: updatedStudent.coins }); } catch (e) { }
    } catch (e) {
      console.warn('Stationary transaction recording failed (confirmPayment):', e && e.message);
    }

    console.log(`[confirmPayment] ========== END PAYMENT (SUCCESS) ==========\n`);
    return res.json({ success: true, message: 'Payment Successful! EduCoins deducted from student and credited to stationary.', student: updatedStudent });
  } catch (err) {
    console.error('[confirmPayment] ERROR:', err);
    console.error('[confirmPayment] Stack:', err.stack);
    return res.status(500).json({ success: false, message: 'Server error: ' + (err.message || 'Unknown error') });
  }
});

// Return stationary summary (amount_credited) - calculated from actual transactions
app.get('/api/stationary/summary', async (req, res) => {
  try {
    // Calculate from actual transactions (like admin does)
    const stationaryTransactions = await Transaction.find({ 
      createdBy: { $in: ["stationary", "stationery"] } 
    }).lean();
    
    console.log('[Stationary Summary] Found transactions:', stationaryTransactions.length);
    
    const transactionTotal = stationaryTransactions.reduce((sum, tx) => {
      const amount = Number(tx.creditAmount || tx.amount || 0);
      return sum + amount;
    }, 0);

    console.log('[Stationary Summary] Total:', transactionTotal, 'from', stationaryTransactions.length, 'transactions');

    return res.json({ 
      success: true, 
      amount_credited: transactionTotal,
      debug: {
        transactionCount: stationaryTransactions.length,
        total: transactionTotal
      }
    });
  } catch (err) {
    console.error('Error in /api/stationary/summary', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Credit coins to a student's account. Body: { amount: number }
app.post('/api/studentdetails/:id/credit', async (req, res) => {
  try {
    const { id } = req.params;
    const amount = Number(req.body.amount || 0);
    if (!amount || amount <= 0) return res.status(400).json({ success: false, message: 'Invalid amount' });

    const canteenGuard = await checkParentSpendingLimit({
      studentId: id,
      studentRoll: id,
      category: 'canteen',
      amount
    });

    if (!canteenGuard.allowed) {
      return res.status(403).json({ success: false, blocked: true, code: canteenGuard.code, message: canteenGuard.message });
    }

    const orConditions = [];
    if (mongoose.Types.ObjectId.isValid(id)) orConditions.push({ _id: id });
    orConditions.push({ roll: id });
    orConditions.push({ roll: { $regex: `^${id}$`, $options: 'i' } });

    const updated = await Student.findOneAndUpdate({ $or: orConditions }, { $inc: { coins: amount } }, { new: true }).lean();
    if (!updated) return res.status(404).json({ success: false, message: 'Student not found' });

    try { coinEmitter.emit('coinUpdate', { roll: updated.roll, coins: updated.coins }); } catch (e) { /* ignore */ }
    return res.json({ success: true, coins: updated.coins });
  } catch (err) {
    console.error('Credit error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});
// Get students by department, semester and optional section
app.get('/api/students', async (req, res) => {
  try {
    const { department, semester, section } = req.query || {};
    if (!department || !semester) return res.status(400).json({ success: false, message: 'department and semester required' });
    const filter = { dept: department, sem: semester };
    if (section) filter.section = section;
    const students = await Student.find(filter).lean();
    return res.json({ success: true, students });
  } catch (err) {
    console.error('Error in GET /api/students', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Bulk save internal marks
// Body: { marks: [ { studentId, subject, marks: { first, second, third, total } } ] }
app.post('/api/students/internal-marks', async (req, res) => {
  try {
    const { marks } = req.body || {};
    if (!Array.isArray(marks) || marks.length === 0) return res.status(400).json({ success: false, message: 'marks array required' });

    const results = [];
    for (const entry of marks) {
      const { studentId, subject, marks: obj } = entry || {};
      if (!studentId || !subject || !obj) continue;
      // Normalize subject key
      const sanitized = String(subject).replace(/\./g, '_');
      const key = `internalMarks.${sanitized}`;
      const orConditions = [];
      if (mongoose.Types.ObjectId.isValid(studentId)) orConditions.push({ _id: studentId });
      orConditions.push({ roll: studentId });
      orConditions.push({ roll: { $regex: `^${studentId}$`, $options: 'i' } });

      // Validate values (ensure numbers and <= 50). Total will be stored as provided by client.
      const first = Number(obj.first);
      const second = Number(obj.second);
      const third = Number(obj.third);
      // sanitize NaN to null
      const sanitizedMarks = {
        first: Number.isFinite(first) ? first : null,
        second: Number.isFinite(second) ? second : null,
        third: Number.isFinite(third) ? third : null,
        total: Number.isFinite(Number(obj.total)) ? Number(obj.total) : null
      };

      // clamp values to 0..50 server-side as a safety net
      ['first', 'second', 'third'].forEach(k => {
        if (sanitizedMarks[k] !== null) {
          if (sanitizedMarks[k] < 0) sanitizedMarks[k] = 0;
          if (sanitizedMarks[k] > 50) sanitizedMarks[k] = 50;
        }
      });

      const update = { $set: { [key]: sanitizedMarks } };
      const updated = await Student.findOneAndUpdate({ $or: orConditions }, update, { new: true }).lean();
      if (updated) results.push({ studentId: updated._id, roll: updated.roll, name: updated.name });
    }

    return res.json({ success: true, updated: results });
  } catch (err) {
    console.error('Error in POST /api/students/internal-marks', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Credit EduCoins for a student's internal marks for a specific subject and mark that coins were added
// Body: { studentId, subject, amount }
app.post('/api/students/credit-internal-coins', async (req, res) => {
  try {
    const { studentId, subject, amount } = req.body || {};
    if (!studentId || !subject || typeof amount === 'undefined') return res.status(400).json({ success: false, message: 'studentId, subject and amount required' });

    const sanitized = String(subject).replace(/\./g, '_');
    const key = `internalMarks.${sanitized}.eduCoinCredited`;
    const timeKey = `internalMarks.${sanitized}.eduCoinCreditedAt`;

    const orConditions = [];
    if (mongoose.Types.ObjectId.isValid(studentId)) orConditions.push({ _id: studentId });
    orConditions.push({ roll: studentId });
    orConditions.push({ roll: { $regex: `^${studentId}$`, $options: 'i' } });

    // Atomically increment coins and set a flag under internalMarks.<subject>
    const update = { $inc: { coins: Number(amount) || 0 }, $set: { [key]: Number(amount) || 0, [timeKey]: new Date() } };

    const updated = await Student.findOneAndUpdate({ $or: orConditions }, update, { new: true }).lean();
    if (!updated) return res.status(404).json({ success: false, message: 'Student not found' });

    // Emit coin update for SSE
    try { coinEmitter.emit('coinUpdate', { roll: updated.roll, coins: updated.coins }); } catch (e) { /* ignore */ }

    return res.json({ success: true, student: updated });
  } catch (err) {
    console.error('Error in POST /api/students/credit-internal-coins', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});
// ============================================================================
// CANTEEN TRANSACTION SYSTEM - MULTI-STUDENT SUPPORT
// ============================================================================
// This endpoint handles canteen purchases for ANY student (MCA101, MBA101, etc.)
// 
// TRANSACTION FLOW FOR EACH PURCHASE:
// 1. STUDENT WALLET (Individual) - Debit specific student's wallet
//    - Creates Transaction: type='debit', studentId=<student>, amount=<total>
//    - Only that student sees this in their personal history
//
// 2. CANTEEN WALLET (Global) - Credit canteen wallet
//    - Creates Transaction: type='credit', createdBy='canteen', amount=<total>
//    - ALL credits from ALL students appear in canteen wallet
//
// 3. BLOCKCHAIN LEDGER (Global) - Verified record
//    - Creates blockchain block with txId, items, student info
//    - ALL transactions from ALL students appear here
//
// KEY RULES:
// - Same txId links all 3 records (student debit, canteen credit, blockchain)
// - Student transaction history filtered by studentId (individual)
// - Canteen wallet shows ALL credits (no student filter)
// - Blockchain ledger shows ALL verified transactions (global)
// ============================================================================

// Deduct educoins from a student atomically. Body: { amount: number, totalAmount: number, discountAmount: number, items: [...] }
app.post('/api/studentdetails/:id/deduct', async (req, res) => {
  try {
    const { id } = req.params;
    const amount = Number(req.body.amount ?? req.body.discountAmount ?? req.body.totalAmount ?? 0);
    if (!amount || amount <= 0) return res.status(400).json({ success: false, message: 'Invalid amount' });

    const totalAmount = Number(req.body.totalAmount ?? amount);
    const discountAmount = Number(req.body.discountAmount ?? amount);

    const orConditions = [];
    if (mongoose.Types.ObjectId.isValid(id)) orConditions.push({ _id: id });
    orConditions.push({ roll: id });
    orConditions.push({ roll: { $regex: `^${id}$`, $options: 'i' } });

    console.log('[deduct] id=', id, 'amount=', amount, 'body=', req.body);

    const items = req.body?.items || [];
    const canteenId = req.body?.canteenId || 'can001';
    const buildTransactionPayload = (studentDoc, txId, timestamp) => ({
      txID: txId,
      studentId: studentDoc._id,
      studentRoll: studentDoc.roll,
      studentName: studentDoc.name || studentDoc.studentName || '',
      items: items.map(it => ({
        itemName: it.name || it.itemName,
        quantity: it.quantity || it.qty || 1,
        price: it.price || 0
      })),
      amount,
      debitAmount: amount,
      creditAmount: amount,
      studentBalanceAfter: studentDoc.coins,
      canteenBalanceAfter: 0,
      description: `Canteen purchase - ${items.map(it => `${it.quantity}x ${it.name || it.itemName}`).join(', ')}`,
      timestamp,
      status: 'completed',
      createdBy: 'canteen',
      meta: { canteenId, totalAmount, discountAmount }
    });

    const runBestEffortFlow = async () => {
      // Load student doc and attempt to deduct from wallet_balance first, then coins.
      const studentDoc = await Student.findOne({ $or: orConditions });
      if (!studentDoc) {
        const err = new Error('Student not found');
        err.statusCode = 404;
        throw err;
      }

      let updated = null;
      const walletBal = Number(studentDoc.wallet_balance || 0);
      const coinsBal = Number(studentDoc.coins || 0);

      if (walletBal >= amount) {
        // Deduct entirely from wallet_balance
        updated = await Student.findOneAndUpdate({ _id: studentDoc._id, wallet_balance: { $gte: amount } }, { $inc: { wallet_balance: -amount } }, { new: true });
      } else if (coinsBal >= amount) {
        // Deduct entirely from coins
        updated = await Student.findOneAndUpdate({ _id: studentDoc._id, coins: { $gte: amount } }, { $inc: { coins: -amount } }, { new: true });
      } else if (walletBal + coinsBal >= amount) {
        // Consume wallet first, then coins for the remaining amount
        const walletDeduct = walletBal;
        const coinsDeduct = Math.max(0, amount - walletBal);
        updated = await Student.findOneAndUpdate({ _id: studentDoc._id, coins: { $gte: coinsDeduct } }, { $inc: { wallet_balance: -walletDeduct, coins: -coinsDeduct } }, { new: true });
      }

      if (!updated) {
        // Student exists but insufficient funds
        const err = new Error('Insufficient EduCoins');
        err.statusCode = 400;
        throw err;
      }

      try {
        const coll = mongoose.connection.collection('canteen');
        await coll.updateOne(
          { $or: [{ id: canteenId }, { id: { $regex: `^${canteenId}$`, $options: 'i' } }] },
          { $inc: { amount_credited: amount }, $setOnInsert: { id: canteenId, name: 'Canteen' } },
          { upsert: true }
        );
      } catch (e) {
        console.error('[deduct-fallback] canteen credit failed (best-effort):', e);
      }

      const txId = randomBytes(8).toString('hex').toUpperCase();
      const timestamp = new Date();
      const canteenDoc = await mongoose.connection.collection('canteen').findOne({
        $or: [{ id: canteenId }, { id: { $regex: `^${canteenId}$`, $options: 'i' } }]
      });

      let transaction = null;
      try {
        transaction = await Transaction.create({
          ...buildTransactionPayload(updated, txId, timestamp),
          canteenBalanceAfter: canteenDoc?.amount_credited || 0
        });

        await blockchain.addBlock({
          txID: txId,
          studentId: updated._id,
          studentRoll: updated.roll,
          items,
          amount,
          debitAmount: amount,
          creditAmount: amount,
          timestamp,
          status: '✔ Verified',
          type: 'canteen-purchase'
        });
      } catch (e) {
        console.warn('Transaction or blockchain recording failed (fallback):', e && e.message);
      }

      try { coinEmitter.emit('coinUpdate', { roll: updated.roll, coins: updated.coins }); } catch (e) { /* ignore */ }
      return { success: true, coins: updated.coins, wallet_balance: updated.wallet_balance || 0, totalCoins: (Number(updated.coins || 0) + Number(updated.wallet_balance || 0)), name: updated.name, department: updated.dept, txId, transaction };
    };

    let transactionResult = null;

    if (await supportsTransactions()) {
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          // Load student within transaction and deduct from wallet_balance first, then coins
          const studentDoc = await Student.findOne({ $or: orConditions }).session(session);
          if (!studentDoc) {
            const err = new Error('Student not found');
            err.statusCode = 404;
            throw err;
          }

          let updated = null;
          const walletBal = Number(studentDoc.wallet_balance || 0);
          const coinsBal = Number(studentDoc.coins || 0);

          if (walletBal >= amount) {
            updated = await Student.findOneAndUpdate({ _id: studentDoc._id, wallet_balance: { $gte: amount } }, { $inc: { wallet_balance: -amount } }, { new: true, session });
          } else if (coinsBal >= amount) {
            updated = await Student.findOneAndUpdate({ _id: studentDoc._id, coins: { $gte: amount } }, { $inc: { coins: -amount } }, { new: true, session });
          } else if (walletBal + coinsBal >= amount) {
            const walletDeduct = walletBal;
            const coinsDeduct = Math.max(0, amount - walletBal);
            updated = await Student.findOneAndUpdate({ _id: studentDoc._id, coins: { $gte: coinsDeduct } }, { $inc: { wallet_balance: -walletDeduct, coins: -coinsDeduct } }, { new: true, session });
          }

          if (!updated) {
            const exists = await Student.findOne({ $or: orConditions }).session(session);
            console.log('[deduct] exists=', !!exists);
            if (!exists) {
              const err = new Error('Student not found');
              err.statusCode = 404;
              throw err;
            }
            const err = new Error('Insufficient EduCoins');
            err.statusCode = 400;
            throw err;
          }

          const coll = mongoose.connection.collection('canteen');
          await coll.updateOne(
            { $or: [{ id: canteenId }, { id: { $regex: `^${canteenId}$`, $options: 'i' } }] },
            { $inc: { amount_credited: amount }, $setOnInsert: { id: canteenId, name: 'Canteen' } },
            { session, upsert: true }
          );

          const txId = randomBytes(8).toString('hex').toUpperCase();
          const timestamp = new Date();
          const canteenDoc = await coll.findOne({
            $or: [{ id: canteenId }, { id: { $regex: `^${canteenId}$`, $options: 'i' } }]
          }, { session });

          const [createdTransaction] = await Transaction.create([{ ...buildTransactionPayload(updated, txId, timestamp), canteenBalanceAfter: canteenDoc?.amount_credited || 0 }], { session });

          try {
            await blockchain.addBlock({
              txID: txId,
              studentId: updated._id,
              studentRoll: updated.roll,
              items,
              amount,
              debitAmount: amount,
              creditAmount: amount,
              timestamp,
              status: '✔ Verified',
              type: 'canteen-purchase'
            });
          } catch (e) {
            console.warn('Blockchain addBlock failed (tx):', e && e.message);
          }

          try { coinEmitter.emit('coinUpdate', { roll: updated.roll, coins: updated.coins }); } catch (e) { /* ignore */ }
          transactionResult = { success: true, coins: updated.coins, wallet_balance: updated.wallet_balance || 0, totalCoins: (Number(updated.coins || 0) + Number(updated.wallet_balance || 0)), name: updated.name, department: updated.dept, txId, transaction: createdTransaction };
        }, { readPreference: 'primary' });
      } finally {
        session.endSession();
      }
    }

    if (!transactionResult) {
      transactionResult = await runBestEffortFlow();
    }

    if (!transactionResult) {
      return res.status(500).json({ success: false, message: 'Transaction failed' });
    }

    // Temporary debug log: show deduct result for client-side confirmation troubleshooting
    try {
      console.log('DEDUCT_RESULT', { id: id, txId: transactionResult?.txId, success: Boolean(transactionResult?.success), coins: transactionResult?.coins });
    } catch (e) { /* ignore logging errors */ }

    return res.json(transactionResult);
  } catch (err) {
    console.error('Deduct error:', err && err.stack ? err.stack : err);
    const status = err?.statusCode || 500;
    const msg = (process.env.NODE_ENV === 'production') ? (err?.message || 'Server error') : (err?.message || String(err));
    return res.status(status).json({ success: false, message: msg });
  }
});

// SSE endpoint for coin updates (centralized so route is always available)
app.get('/api/admin/coins/subscribe', async (req, res) => {
  try {
    const { roll } = req.query;
    if (!roll) return res.status(400).json({ success: false, message: 'Missing roll query param' });

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders && res.flushHeaders();

    // initial ping
    res.write(`: connected\n\n`);

    // send initial balance
    try {
      const s = await Student.findOne({ roll }).lean();
      if (s) res.write(`data: ${JSON.stringify({ roll: s.roll, coins: s.coins || 0 })}\n\n`);
    } catch (e) { /* ignore */ }

    const onUpdate = (data) => {
      if (!data || String(data.roll) !== String(roll)) return;
      try { res.write(`data: ${JSON.stringify(data)}\n\n`); } catch (err) { /* ignore */ }
    };

    coinEmitter.on('coinUpdate', onUpdate);
    console.log('SSE coins subscription opened for roll=', roll, 'from', req.ip);

    req.on('close', () => {
      coinEmitter.removeListener('coinUpdate', onUpdate);
      console.log('SSE coins subscription closed for roll=', roll);
    });
  } catch (err) {
    console.error('SSE coins subscribe error (app):', err);
    res.status(500).end();
  }
});

// Health endpoint: returns basic server + DB connection status
app.get('/api/health', (req, res) => {
  try {
    const state = mongoose.connection && typeof mongoose.connection.readyState !== 'undefined' ? mongoose.connection.readyState : null;
    // readyState: 0 = disconnected, 1 = connected, 2 = connecting, 3 = disconnecting
    const dbConnected = (state === 1);
    return res.json({ success: true, server: 'ok', db: { connected: dbConnected, state } });
  } catch (err) {
    console.error('Health check error:', err);
    return res.status(500).json({ success: false, error: String(err) });
  }
});

// Connect DB and schedule daily overdue penalty processing
connectDB().then(() => {
  const runSweep = async () => {
    try {
      const result = await processOverdueLibraryPenalties();
      console.log('📚 Library overdue penalty sweep finished:', result);
    } catch (err) {
      console.error('📚 Library overdue penalty sweep failed:', err);
    }
  };

  setTimeout(runSweep, 5000);
  setInterval(runSweep, 24 * 60 * 60 * 1000);
});

// Diagnostic: list registered routes (dev only)
app.get('/__routes', (req, res) => {
  try {
    const routes = [];
    app._router.stack.forEach(m => {
      if (m.route && m.route.path) {
        const methods = Object.keys(m.route.methods).join(',').toUpperCase();
        routes.push(`${methods} ${m.route.path}`);
      } else if (m.name === 'router' && m.handle && m.handle.stack) {
        m.handle.stack.forEach(r => { if (r.route && r.route.path) routes.push(`${Object.keys(r.route.methods).join(',').toUpperCase()} ${r.route.path}`); });
      }
    });
    res.json({ success: true, routes });
  } catch (err) { res.status(500).json({ success: false, error: String(err) }); }
});

app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
});
