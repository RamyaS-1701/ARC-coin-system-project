import express from "express";
import cors from "cors";
import bodyParser from "body-parser";
import connectDB from "./config/db.js";
import mongoose from 'mongoose';
import adminRoutes from "./routes/admin.js";
import eventsRouter from './routes/events.js';
import educoinRouter from './routes/educoinRequests.js';
import blockchainRouter from './routes/blockchain.js';
import redeemEducoinRouter from './routes/redeemEducoin.js';
import canteenTransactionsRouter from './routes/canteenTransactions.js';
import path from 'path';
import fs from 'fs';
import { randomBytes } from 'crypto';
import coinEmitter from './lib/coinEmitter.js';
import Student from './models/Student.js';
import Book from './models/Book.js';
import IssuedBook from './models/IssuedBook.js';
import Transaction from './models/Transaction.js';
import Block from './models/Block.js';
import blockchain from './lib/blockchain.js';

const app = express();
const PORT = 5000;

app.use(cors());
app.use(bodyParser.json());

// ensure uploads directory exists and serve it as static
const uploadsDir = path.join(process.cwd(), 'server', 'uploads');
try{ fs.mkdirSync(uploadsDir, { recursive: true }); }catch(e){ /* ignore */ }
app.use('/uploads', express.static(uploadsDir));

// Proxy endpoint to fetch html5-qrcode from the CDN server-side and serve it locally.
// This helps bypass browser tracking-prevention blocks which can prevent direct CDN loads.
app.get('/proxy/html5-qrcode', async (req, res) => {
  try {
    // Prefer local copies for reliability/offline dev. Check several common locations.
    const candidates = [
      path.join(process.cwd(), 'public', 'library', 'libs', 'html5-qrcode.min.js'),
      path.join(process.cwd(), 'public', 'libs', 'html5-qrcode.min.js'),
      path.join(process.cwd(), 'node_modules', 'html5-qrcode', 'html5-qrcode.min.js'),
      path.join(process.cwd(), 'node_modules', 'html5-qrcode', 'minified', 'html5-qrcode.min.js')
    ];
    for (const p of candidates) {
      try { if (fs.existsSync(p)) { return res.sendFile(p); } } catch (_) { /* ignore */ }
    }

    // Otherwise stream from CDN as a final fallback.
    const https = await import('https');
    const url = 'https://unpkg.com/html5-qrcode@2.3.7/minified/html5-qrcode.min.js';
    https.get(url, (cdnRes) => {
      if (cdnRes.statusCode !== 200) {
        res.status(502).send('Failed to fetch remote library');
        return;
      }
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      cdnRes.pipe(res);
    }).on('error', (err) => {
      console.error('Error proxying html5-qrcode:', err);
      res.status(500).send('Proxy error');
    });
  } catch (err) {
    console.error('Proxy setup error for html5-qrcode', err);
    res.status(500).send('Server error');
  }
});

app.use("/api/admin", adminRoutes);
app.use('/api/events', eventsRouter);

// Log ALL educoinRequests calls
app.use('/api/educoinRequests', (req, res, next) => {
  console.log(`\n🎯 EDUCOIN REQUEST: ${req.method} ${req.url}`);
  console.log('  Body:', JSON.stringify(req.body));
  console.log('  Headers:', { teacherId: req.headers['x-teacher-id'], admin: req.headers['x-admin'] });
  next();
});

app.use('/api/educoinRequests', educoinRouter);
app.use('/api/blockchain', blockchainRouter);
app.use('/api/redeem-educoin', redeemEducoinRouter);
app.use('/api/canteen-transactions', canteenTransactionsRouter);

// DEBUG: Check weekly scan limit for a student
app.get('/api/debug/scans/:studentId/:service', async (req, res) => {
  try {
    const { studentId, service } = req.params;
    
    // Calculate current week (Monday-Saturday)
    const now = new Date();
    const day = now.getDay();
    let daysToMonday;
    if (day === 0) daysToMonday = -6;
    else if (day === 1) daysToMonday = 0;
    else daysToMonday = 1 - day;
    
    const startOfWeek = new Date(now);
    startOfWeek.setHours(0, 0, 0, 0);
    startOfWeek.setDate(now.getDate() + daysToMonday);
    
    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(startOfWeek.getDate() + 5);
    endOfWeek.setHours(23, 59, 59, 999);
    
    // Get all scans for this student in this week
    const EducoinRedemption = (await import('./models/EducoinRedemption.js')).default;
    const scans = await EducoinRedemption.find({
      studentId,
      service,
      redeemedAt: { $gte: startOfWeek, $lte: endOfWeek }
    }).sort({ redeemedAt: -1 }).lean();
    
    return res.json({
      success: true,
      studentId,
      service,
      week: {
        start: startOfWeek.toISOString(),
        end: endOfWeek.toISOString()
      },
      scanCount: scans.length,
      scans: scans.map(s => ({ id: s._id, service: s.service, redeemedAt: s.redeemedAt })),
      message: `${scans.length}/2 scans this week`
    });
  } catch (err) {
    console.error('[debug/scans] Error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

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
    const { id } = req.params;
    const coll = mongoose.connection.collection('canteen');
    const canteen = await coll.findOne({ $or: [{ id }, { id: { $regex: `^${id}$`, $options: 'i' } }] });
    
    const balance = canteen?.amount_credited || 0;
    
    // Fetch all canteen transactions (each represents a student purchase = canteen credit)
    const transactions = await Transaction.find({ 
      createdBy: 'canteen'
    }).sort({ timestamp: -1 }).limit(200).lean();
    
    // Format as credit view (what canteen received). Drop any rows without a student roll
    const creditView = transactions
      .filter(tx => tx && tx.studentRoll)
      .map(tx => ({
        txID: tx.txID,
        studentRoll: tx.studentRoll,
        items: tx.items,
        creditAmount: tx.creditAmount,  // What canteen received
        timestamp: tx.timestamp,
        status: tx.status,
        type: 'credit',
        role: 'canteen',
        description: `Received ${tx.creditAmount} ED from ${tx.studentRoll}`
      }));
    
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
    const limit = Math.min(500, Math.max(1, parseInt(req.query.limit || '100')));
    
    // Fetch ALL unified transaction records (each contains both debit and credit info)
    const transactions = await Transaction.find({ 
      createdBy: 'canteen'
    }).sort({ timestamp: -1 }).limit(limit).lean();
    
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
    const { studentId, studentName, department, semester, section, bookId, issueDate, returnDate, issuedBy } = req.body || {};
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
      bookTitle: String(updatedBook.title || ''),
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

// Batch-update edcoins for overdue issued records: set edcoins = daysOverdue (today - returnDate) for returnDate < today
app.post('/api/library/update-edcoins', async (req, res) => {
  try {
    const todayStart = new Date();
    todayStart.setHours(0,0,0,0);

    // find issued records that are not returned and whose returnDate is before today
    const docs = await IssuedBook.find({ returned: false, returnDate: { $lt: todayStart } }).lean();
    if(!docs || docs.length === 0) return res.json({ success: true, updated: 0, message: 'No overdue records' });

    const bulkOps = docs.map(d => {
      const rd = new Date(d.returnDate);
      const days = Math.floor((todayStart - new Date(rd.getFullYear(), rd.getMonth(), rd.getDate())) / (1000*60*60*24));
      return {
        updateOne: {
          filter: { _id: d._id },
          update: { $set: { edcoins: days } }
        }
      };
    });

    const result = await IssuedBook.bulkWrite(bulkOps);
    // result may contain modifiedCount depending on driver
    const modified = result.modifiedCount || result.nModified || 0;
    return res.json({ success: true, updated: modified, matched: result.matchedCount || result.nMatched || docs.length });
  } catch (err) {
    console.error('Error updating edcoins in bulk:', err);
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

    // Query library penalty blocks (library-side credit records)
    const blocks = await Block.find({ type: 'library-penalty-library' })
      .sort({ timestamp: -1, createdAt: -1 })
      .limit(limit)
      .lean();

    const entries = (blocks || []).map((b) => {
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

    return res.json({ success: true, entries, count: entries.length });
  } catch (err) {
    console.error('Error fetching library history:', err);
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

    // Log the filter being used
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
      
      return {
        txId: b.transactionId,
        hash: b.currentHash,
        action: 'Penalty',
        bookName: payload.bookName || 'Book',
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

    // derive penalty: prefer explicit edcoins; else days late; only if actually late
    const basePenalty = Number(issued.edcoins || 0) || 0;
    const daysLate = dueStart ? Math.max(0, Math.floor((returnStart - dueStart) / msPerDay)) : 0;
    let penaltyAmount = basePenalty || (daysLate > 0 ? daysLate : 0);
    const isLate = ((dueStart && returnStart > dueStart) || penaltyAmount > 0);
    
    console.log('📚 Book return calculation:', { 
      daysLate, 
      basePenalty, 
      penaltyAmount, 
      isLate,
      dueDate: dueDate?.toISOString(),
      actualReturnDate: actualReturnDate.toISOString()
    });

    // if not late or no penalty, just mark returned and exit (no wallet move, no ledger)
    if (!isLate || penaltyAmount <= 0) {
      const updatedIssued = await IssuedBook.findOneAndUpdate(
        { _id: issued._id },
        { $set: { returned: true, edcoins: 0, actualReturnDate } },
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
          // 1) Deduct student's coins atomically (require sufficient balance)
          const studentFilter = { $or: orConditions, coins: { $gte: penaltyAmount } };
          const updatedStudent = await Student.findOneAndUpdate(studentFilter, { $inc: { coins: -penaltyAmount } }, { new: true, session });
          if (!updatedStudent) {
            const exists = await Student.findOne({ $or: orConditions }).session(session);
            if (!exists) {
              const err = new Error('Student not found'); err.statusCode = 404; throw err;
            }
            const err = new Error('Insufficient EduCoins'); err.statusCode = 400; throw err;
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
          const txDocs = await Transaction.create([
            {
              txID: txId,
              studentId: updatedStudent._id,
              studentRoll: updatedStudent.roll,
              items: [{ itemName: metaBase.bookName, quantity: 1, price: penaltyAmount }],
              amount: penaltyAmount,
              debitAmount: penaltyAmount,
              creditAmount: penaltyAmount,
              studentBalanceAfter: updatedStudent.coins,
              description: `Late return penalty — ${metaBase.bookName}`,
              timestamp: actualReturnDate,
              status: 'completed',
              createdBy: 'library',
              meta: metaBase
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

      // 1) Deduct student atomically
      const studentFilter = { $or: orConditions, coins: { $gte: penaltyAmount } };
      const updatedStudent = await Student.findOneAndUpdate(studentFilter, { $inc: { coins: -penaltyAmount } }, { new: true });
      if (!updatedStudent) {
        const exists = await Student.findOne({ $or: orConditions });
        if (!exists) return res.status(404).json({ success: false, message: 'Student not found' });
        return res.status(400).json({ success: false, message: 'Insufficient EduCoins' });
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
      const transaction = await Transaction.create({
        txID: txId,
        studentId: updatedStudent._id,
        studentRoll: updatedStudent.roll,
        items: [{ itemName: metaBase.bookName, quantity: 1, price: penaltyAmount }],
        amount: penaltyAmount,
        debitAmount: penaltyAmount,
        creditAmount: penaltyAmount,
        studentBalanceAfter: updatedStudent.coins,
        description: `Late return penalty — ${metaBase.bookName}`,
        timestamp: actualReturnDate,
        status: 'completed',
        createdBy: 'library',
        meta: metaBase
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
      return res.json({ success: true, student: updatedStudent, issued: updatedIssued, transaction, fallback: true });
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

    // Map fields to the simple shape the frontend expects (include coins and imageUrl)
    return res.json({
      success: true,
      name: student.name || '',
      department: student.dept || '',
      coins: student.coins || 0,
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

    // Credit stationary collection: increment amount_credited on a central stationary doc
    const coll = mongoose.connection.collection('stationary');
    const stationaryId = 'stationary';
    const opts = { returnDocument: 'after', upsert: true };
    const statRes = await coll.findOneAndUpdate({ id: stationaryId }, { $inc: { amount_credited: amt } }, opts);

    const newStationary = statRes && statRes.value ? statRes.value : null;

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

    return res.json({ success: true, student: updatedStudent, stationary: newStationary });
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

    // Credit stationary collection: find an existing stationary document (if any)
    const coll = mongoose.connection.collection('stationary');
    // Try to find any existing stationary document
    let stationDoc = await coll.findOne({});
    let stationaryResult = null;
    if (stationDoc) {
      // If the existing document uses amount_created (typo) prefer that, otherwise amount_credited
      const fieldName = Object.prototype.hasOwnProperty.call(stationDoc, 'amount_created') ? 'amount_created' : 'amount_credited';
      // increment chosen field
      await coll.updateOne({ _id: stationDoc._id }, { $inc: { [fieldName]: amt } });
      stationaryResult = await coll.findOne({ _id: stationDoc._id });
    } else {
      // create a new central stationary doc with amount_credited by default
      const insertRes = await coll.insertOne({ id: 'stationary', amount_credited: amt });
      stationaryResult = await coll.findOne({ _id: insertRes.insertedId });
    }
    
    console.log(`[confirmPayment] ✅ Stationary collection credited`);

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
    return res.json({ success: true, message: 'Payment Successful! EduCoins deducted from student and credited to stationary.', student: updatedStudent, stationary: stationaryResult });
  } catch (err) {
    console.error('[confirmPayment] ERROR:', err);
    console.error('[confirmPayment] Stack:', err.stack);
    return res.status(500).json({ success: false, message: 'Server error: ' + (err.message || 'Unknown error') });
  }
});

// Return stationary summary (amount_credited)
app.get('/api/stationary/summary', async (req, res) => {
  try {
    const coll = mongoose.connection.collection('stationary');
    const doc = await coll.findOne({});
    if (!doc) return res.json({ success: true, amount_credited: 0 });
    // support both possible field names
    const amount = Number(doc.amount_credited || doc.amount_created || doc.amount || 0);
    return res.json({ success: true, amount_credited: amount, raw: doc });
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

// Deduct educoins from a student atomically. Body: { amount: number, items: [...] }
app.post('/api/studentdetails/:id/deduct', async (req, res) => {
  try {
    const { id } = req.params;
    const amount = Number(req.body.amount || 0);
    if (!amount || amount <= 0) return res.status(400).json({ success: false, message: 'Invalid amount' });

    const orConditions = [];
    if (mongoose.Types.ObjectId.isValid(id)) orConditions.push({ _id: id });
    orConditions.push({ roll: id });
    orConditions.push({ roll: { $regex: `^${id}$`, $options: 'i' } });

  // debug log
  console.log('[deduct] id=', id, 'amount=', amount, 'body=', req.body);

    // We'll try to use a transaction. If transactions are not supported (standalone mongod),
    // fall back to a safe non-transactional flow: deduct student atomically, then best-effort $inc to canteen.
    let transactionResult = null;

    try {
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          // Attempt to atomically decrement coins only when there are enough coins
          const filter = { $or: orConditions, coins: { $gte: amount } };
          const update = { $inc: { coins: -amount } };
          const opts = { new: true, session };

          const updated = await Student.findOneAndUpdate(filter, update, opts);
          if (!updated) {
            // Could be not found or insufficient funds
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

          // If the frontend provided a canteenId, credit the canteen's amount_credited field (upsert)
          const canteenId = req.body?.canteenId;
          if (canteenId) {
            const coll = mongoose.connection.collection('canteen');
            const upd = await coll.updateOne(
              { $or: [{ id: canteenId }, { id: { $regex: `^${canteenId}$`, $options: 'i' } }] },
              { $inc: { amount_credited: amount }, $setOnInsert: { id: canteenId, name: 'Canteen' } },
              { session, upsert: true }
            );
            console.log('[deduct] canteen update result (tx):', { matchedCount: upd.matchedCount, modifiedCount: upd.modifiedCount, upsertedId: upd.upsertedId });
          }

          // Create SINGLE unified transaction record (not debit + credit separately)
          const txId = randomBytes(8).toString('hex').toUpperCase();
          const items = req.body?.items || [];
          const timestamp = new Date();
          
          // Single transaction with both debit and credit info
          await Transaction.create({
            txID: txId,
            studentId: updated._id,
            studentRoll: updated.roll,
            items: items.map(it => ({
              itemName: it.name || it.itemName,
              quantity: it.quantity || it.qty || 1,
              price: it.price || 0
            })),
            amount: amount,
            debitAmount: amount,                // Student paid this much
            creditAmount: amount,               // Canteen received this much
            studentBalanceAfter: updated.coins,
            canteenBalanceAfter: (await mongoose.connection.collection('canteen').findOne({ id: req.body?.canteenId || 'can001' }))?.amount_credited || 0,
            description: `Canteen purchase - ${items.map(it => `${it.quantity}x ${it.name}`).join(', ')}`,
            timestamp: timestamp,
            status: 'completed',
            createdBy: 'canteen',
            meta: { canteenId: req.body?.canteenId || 'can001' }
          }, { session });

          // Blockchain block
          try {
            await blockchain.addBlock({
              txID: txId,
              studentId: updated._id,
              studentRoll: updated.roll,
              items,
              amount: amount,
              debitAmount: amount,
              creditAmount: amount,
              timestamp,
              status: '✔ Verified',
              type: 'canteen-purchase'
            });
          } catch (e) {
            console.warn('Blockchain addBlock failed (tx):', e && e.message);
          }
          // Emit coin update for SSE if needed
          try { coinEmitter.emit('coinUpdate', { roll: updated.roll, coins: updated.coins }); } catch (e) { /* ignore */ }

          transactionResult = { success: true, coins: updated.coins, name: updated.name, department: updated.dept, txId };
        }, { readPreference: 'primary' });
      } finally {
        session.endSession();
      }
    } catch (txErr) {
      // If the error indicates transactions are not supported, fall back to non-transactional path.
      console.warn('[deduct] transaction failed, attempting fallback:', txErr && txErr.message);
      const txNotSupported = String(txErr?.message || '').toLowerCase().includes('transaction') || String(txErr?.message || '').toLowerCase().includes('replica set');
      if (!txNotSupported) {
        // Non-recoverable transaction error; rethrow to outer catch
        throw txErr;
      }

      // Fallback: decrement student (atomic) then best-effort credit canteen.
      const filter = { $or: orConditions, coins: { $gte: amount } };
      const update = { $inc: { coins: -amount } };
      const opts = { new: true };

      const updated = await Student.findOneAndUpdate(filter, update, opts);
      if (!updated) {
        const exists = await Student.findOne({ $or: orConditions });
        console.log('[deduct-fallback] exists=', !!exists);
        if (!exists) {
          const err = new Error('Student not found');
          err.statusCode = 404;
          throw err;
        }
        const err = new Error('Insufficient EduCoins');
        err.statusCode = 400;
        throw err;
      }

      // Best-effort canteen credit (no transaction)
      try {
        const canteenId = req.body?.canteenId;
        if (canteenId) {
          const coll = mongoose.connection.collection('canteen');
          const upd = await coll.updateOne(
            { $or: [{ id: canteenId }, { id: { $regex: `^${canteenId}$`, $options: 'i' } }] },
            { $inc: { amount_credited: amount }, $setOnInsert: { id: canteenId, name: 'Canteen' } },
            { upsert: true }
          );
          console.log('[deduct-fallback] canteen update result:', { matchedCount: upd.matchedCount, modifiedCount: upd.modifiedCount, upsertedId: upd.upsertedId });
        }
      } catch (e) {
        console.error('[deduct-fallback] canteen credit failed (best-effort):', e);
        // do not revert student deduction in fallback
      }

      // Create unified Transaction record and blockchain block (fallback path)
      const txId = randomBytes(8).toString('hex').toUpperCase();
      const items = req.body?.items || [];
      const timestamp = new Date();
      
      try {
        // Single unified transaction
        await Transaction.create({
          txID: txId,
          studentId: updated._id,
          studentRoll: updated.roll,
          items: items.map(it => ({
            itemName: it.name || it.itemName,
            quantity: it.quantity || it.qty || 1,
            price: it.price || 0
          })),
          amount: amount,
          debitAmount: amount,
          creditAmount: amount,
          studentBalanceAfter: updated.coins,
          description: `Canteen purchase - ${items.map(it => `${it.quantity}x ${it.name}`).join(', ')}`,
          timestamp: timestamp,
          status: 'completed',
          createdBy: 'canteen',
          meta: { canteenId: req.body?.canteenId || 'can001' }
        });

        // Blockchain block
        await blockchain.addBlock({
          txID: txId,
          studentId: updated._id,
          studentRoll: updated.roll,
          items,
          amount: amount,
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
      transactionResult = { success: true, coins: updated.coins, name: updated.name, department: updated.dept, txId };
    }

    if (!transactionResult) {
      return res.status(500).json({ success: false, message: 'Transaction failed' });
    }

    return res.json(transactionResult);
    } catch (err) {
    // Log full stack for debugging (dev only)
    console.error('Deduct error:', err && err.stack ? err.stack : err);
    const status = err?.statusCode || 500;
    // Return detailed error message in dev for easier debugging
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

// Connect DB
connectDB();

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
