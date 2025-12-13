import express from "express";
import cors from "cors";
import bodyParser from "body-parser";
import connectDB from "./config/db.js";
import mongoose from 'mongoose';
import adminRoutes from "./routes/admin.js";
import eventsRouter from './routes/events.js';
import educoinRouter from './routes/educoinRequests.js';
import blockchainRouter from './routes/blockchain.js';
import path from 'path';
import fs from 'fs';
import coinEmitter from './lib/coinEmitter.js';
import Student from './models/Student.js';
import Book from './models/Book.js';
import IssuedBook from './models/IssuedBook.js';
import Transaction from './models/Transaction.js';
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
app.use('/api/educoinRequests', educoinRouter);
app.use('/api/blockchain', blockchainRouter);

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

    // mark returned
    const updatedIssued = await IssuedBook.findOneAndUpdate({ _id: id }, { $set: { returned: true } }, { new: true }).lean();

    // increment book count
    try{
      const bookFilter = (mongoose.Types.ObjectId.isValid(issued.bookId)) ? { _id: issued.bookId } : { $or: [{ id: issued.bookId }, { id: { $regex: `^${issued.bookId}$`, $options: 'i' } }] };
      await Book.findOneAndUpdate(bookFilter, { $inc: { count: 1 } });
    }catch(e){ console.warn('Failed to increment book count', e); }

    return res.json({ success: true, issued: updatedIssued });
  } catch (err) {
    console.error('Return error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Credit amount_credited to the library collection (used when students pay educoins to library)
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

    // determine amount to transfer (edcoins). Prefer explicit issued.edcoins, else compute days overdue
    let amount = Number(issued.edcoins || 0);
    if (!amount) {
      const todayStart = new Date(); todayStart.setHours(0,0,0,0);
      if (issued.returnDate) {
        const rd = new Date(issued.returnDate);
        const rdStart = new Date(rd.getFullYear(), rd.getMonth(), rd.getDate());
        const msPerDay = 1000*60*60*24;
        const days = Math.floor((todayStart - rdStart) / msPerDay);
        amount = days > 0 ? days : 0;
      }
    }

    // determine student filter (accept ObjectId or roll)
    const orConditions = [];
    const sid = String(issued.studentId || issued.studentRoll || issued.roll || studentId || '');
    if (mongoose.Types.ObjectId.isValid(sid)) orConditions.push({ _id: sid });
    orConditions.push({ roll: sid });
    orConditions.push({ roll: { $regex: `^${sid}$`, $options: 'i' } });

    // Attempt transaction
    try {
      const session = await mongoose.startSession();
      let txResult = null;
      try {
        await session.withTransaction(async () => {
          // 1) Deduct student's coins atomically (require sufficient balance)
          const studentFilter = { $or: orConditions, coins: { $gte: amount } };
          const updatedStudent = await Student.findOneAndUpdate(studentFilter, { $inc: { coins: -amount } }, { new: true, session });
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
            { $inc: { amount_credited: amount }, $setOnInsert: { id: 'library', name: 'Library' } },
            { upsert: true, session }
          );

          // 3) Mark issued record returned and ensure edcoins is set
          const updatedIssued = await IssuedBook.findOneAndUpdate({ _id: issued._id }, { $set: { returned: true, edcoins: amount } }, { new: true, session });
          if (!updatedIssued) {
            const err = new Error('Failed to update issued record'); err.statusCode = 500; throw err;
          }

          // 4) Increment book count
          try{
            const bookFilter = (mongoose.Types.ObjectId.isValid(issued.bookId)) ? { _id: issued.bookId } : { $or: [{ id: issued.bookId }, { id: { $regex: `^${issued.bookId}$`, $options: 'i' } }] };
            await Book.findOneAndUpdate(bookFilter, { $inc: { count: 1 } }, { session });
          }catch(e){ console.warn('Failed to increment book count (tx)', e); }

          // emit coin update
          try{ coinEmitter.emit('coinUpdate', { roll: updatedStudent.roll, coins: updatedStudent.coins }); }catch(e){}

          txResult = { success: true, student: updatedStudent, issued: updatedIssued };
        }, { readPreference: 'primary' });
      } finally { session.endSession(); }

      if (!txResult) return res.status(500).json({ success: false, message: 'Transaction failed' });
      return res.json(txResult);
    } catch (txErr) {
      // fall back to non-transactional flow if transactions unsupported
      console.warn('Transaction failed or not supported, falling back to best-effort flow:', txErr && txErr.message ? txErr.message : txErr);
      // Non-transactional fallback: deduct student, credit library, mark returned, increment book count (best-effort)

      // 1) Deduct student atomically
      const studentFilter = { $or: orConditions, coins: { $gte: amount } };
      const updatedStudent = await Student.findOneAndUpdate(studentFilter, { $inc: { coins: -amount } }, { new: true });
      if (!updatedStudent) {
        const exists = await Student.findOne({ $or: orConditions });
        if (!exists) return res.status(404).json({ success: false, message: 'Student not found' });
        return res.status(400).json({ success: false, message: 'Insufficient EduCoins' });
      }

      // 2) Credit library (best-effort)
      try{
        const coll = mongoose.connection.collection('library');
        await coll.updateOne(
          { $or: [{ id: 'library' }, { id: { $regex: `^library$`, $options: 'i' } }] },
          { $inc: { amount_credited: amount }, $setOnInsert: { id: 'library', name: 'Library' } },
          { upsert: true }
        );
      }catch(e){ console.warn('Library credit failed (fallback):', e); }

      // 3) Mark issued returned
      const updatedIssued = await IssuedBook.findOneAndUpdate({ _id: issued._id }, { $set: { returned: true, edcoins: amount } }, { new: true });

      // 4) Increment book count (best-effort)
      try{
        const bookFilter = (mongoose.Types.ObjectId.isValid(issued.bookId)) ? { _id: issued.bookId } : { $or: [{ id: issued.bookId }, { id: { $regex: `^${issued.bookId}$`, $options: 'i' } }] };
        await Book.findOneAndUpdate(bookFilter, { $inc: { count: 1 } });
      }catch(e){ console.warn('Failed to increment book count (fallback)', e); }

      try{ coinEmitter.emit('coinUpdate', { roll: updatedStudent.roll, coins: updatedStudent.coins }); }catch(e){}
      return res.json({ success: true, student: updatedStudent, issued: updatedIssued, fallback: true });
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

    // Map fields to the simple shape the frontend expects (include coins)
    return res.json({ success: true, name: student.name || '', department: student.dept || '', coins: student.coins || 0 });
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
    const { studentId, amount } = req.body || {};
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

    return res.json({ success: true, student: updatedStudent, stationary: newStationary });
  } catch (err) {
    console.error('Error in /api/stationary/checkout', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// POST /confirmPayment
// Body: { studentId, totalAmount }
app.post('/confirmPayment', async (req, res) => {
  try {
    console.log('[confirmPayment] body=', req.body);
    const { studentId, totalAmount } = req.body || {};
    const amt = Number(totalAmount || 0);
    if (!studentId || !amt || amt <= 0) return res.status(400).json({ success: false, message: 'Invalid studentId or totalAmount' });

    // Build flexible match: _id or roll (case-insensitive)
    const orConditions = [];
    if (mongoose.Types.ObjectId.isValid(studentId)) orConditions.push({ _id: studentId });
    orConditions.push({ roll: studentId });
    orConditions.push({ roll: { $regex: `^${studentId}$`, $options: 'i' } });

    // Decrement student's coins only if they have enough
    const updatedStudent = await Student.findOneAndUpdate({ $or: orConditions, coins: { $gte: amt } }, { $inc: { coins: -amt } }, { new: true }).lean();
    if (!updatedStudent) {
      // Determine reason
      const exists = await Student.findOne({ $or: orConditions }).lean();
      if (!exists) return res.status(404).json({ success: false, message: 'Student not found' });
      return res.status(400).json({ success: false, message: 'Insufficient educoins' });
    }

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

    return res.json({ success: true, message: 'Payment processed', student: updatedStudent, stationary: stationaryResult });
  } catch (err) {
    console.error('Error in /confirmPayment', err);
    return res.status(500).json({ success: false, message: 'Server error' });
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
          const txId = require('crypto').randomBytes(8).toString('hex').toUpperCase();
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
      const txId = require('crypto').randomBytes(8).toString('hex').toUpperCase();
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
