import express from 'express';
import EducoinRequest from '../models/EducoinRequest.js';
import Student from '../models/Student.js';
import Event from '../models/Event.js';
import coinEmitter from '../lib/coinEmitter.js';
import blockchain from '../lib/blockchain.js';
import Transaction from '../models/Transaction.js';

const router = express.Router();

// Create a request (students may create this after an event has ended)
router.post('/', async (req, res) => {
  try {
    const body = req.body || {};
    // require an authenticated student identifier in header
    const actorStudent = String(req.headers['x-student-id'] || req.headers['x-student-roll'] || '').trim();
    if (!actorStudent) return res.status(403).json({ success: false, error: 'Missing x-student-id header (student authentication required)' });

    const studentId = actorStudent; // trust header (must match participant)
    const eventId = String(body.eventId || '');

    console.log('educoinRequests POST called by student:', actorStudent, 'for event:', eventId);

    // fetch event to validate participant membership and checked-out statenpmjdl
    const ev = await Event.findById(eventId);
    if (!ev) return res.status(404).json({ success: false, error: 'Event not found' });
    console.log('Event participants (for debugging):', (ev.participants || []).map(pp => ({ studentId: pp.studentId, roll: pp.roll })));

    // verify participant exists and has checked out
    const participant = (ev.participants || []).find(pp => {
      try {
        if (pp.studentId && String(pp.studentId) === String(studentId)) return true;
        if (pp.roll && String(pp.roll).trim() === String(studentId).trim()) return true;
      } catch (e) { }
      return false;
    });
    if (!participant) return res.status(403).json({ success: false, error: 'You are not a participant for this event' });
    if (!participant.checkedOutAt) return res.status(400).json({ success: false, error: 'Participant must check out before sending a request' });

    // dedupe: prevent more than one request per student per event (any status)
    const exists = await EducoinRequest.findOne({ studentId, eventId });
    if (exists) return res.status(400).json({ success: false, error: 'A request for this event already exists' });

    // support both `coins` and `educoinAmount` from client payload
    const coinsValue = (typeof body.coins !== 'undefined') ? Number(body.coins) : (typeof body.educoinAmount !== 'undefined' ? Number(body.educoinAmount) : Number(ev.rewardCoins || 0));
    const doc = await EducoinRequest.create({
      studentId: studentId,
      studentName: String(body.studentName || participant.name || ''),
      teacherId: String(body.teacherId || ev.createdBy || ''),
      eventId: eventId,
      eventName: String(body.eventName || ev.title || ''),
      educoinAmount: coinsValue,
      requestTime: body.requestTime ? new Date(body.requestTime) : new Date(),
      status: 'Pending'
    });

    // Update corresponding Event participant (if present) to mark coinsPending / pending status
    try {
      const ev = await Event.findById(eventId);
      if (ev) {
        const p = ev.participants.find(pp => String(pp.studentId) === String(studentId) || pp.studentId === studentId);
        if (p) {
          p.coinsPending = Number(body.educoinAmount || ev.rewardCoins || p.coinsPending || 0);
          p.eduCoinStatus = 'pending';
          await ev.save();
        }
      }
    } catch (e) {
      console.warn('Failed to update event participant on educoin request:', e && e.message);
    }

    // emit for SSE subscribers
    try { coinEmitter.emit('educoinRequest', { request: doc, teacherId: doc.teacherId }); } catch (e) {}

    return res.json({ success: true, request: doc });
  } catch (err) {
    console.error('Error creating educoin request', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Get requests (optionally filter by teacherId and status)
router.get('/', async (req, res) => {
  try {
    const q = {};
    if (req.query.studentId) q.studentId = String(req.query.studentId);
    if (req.query.teacherId) q.teacherId = String(req.query.teacherId);
    if (req.query.status) q.status = String(req.query.status);
    else q.status = 'Pending';
    const list = await EducoinRequest.find(q).sort({ createdAt: -1 }).lean();
    return res.json({ success: true, requests: list });
  } catch (err) {
    console.error('Error fetching educoin requests', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// SSE subscription for teacher notifications about new requests
// GET /api/educoinRequests/subscribe?teacherId=...
router.get('/subscribe', async (req, res) => {
  try {
    const teacherId = String(req.query.teacherId || '');
    if (!teacherId) return res.status(400).send('Missing teacherId');

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders && res.flushHeaders();

    const send = (data) => {
      try { res.write(`data: ${JSON.stringify(data)}\n\n`); } catch (e) { /* ignore */ }
    };

    // send a ping comment to keep connection alive
    res.write(': connected\n\n');

    const handler = (payload) => {
      try {
        if (payload && String(payload.teacherId) === teacherId) {
          send({ type: 'educoinRequest', request: payload.request });
        }
      } catch (e) { /* ignore */ }
    };

    coinEmitter.on('educoinRequest', handler);

    req.on('close', () => {
      try { coinEmitter.removeListener('educoinRequest', handler); } catch (e) {}
    });
  } catch (err) {
    console.error('SSE subscribe error', err);
    try { res.end(); } catch (e) {}
  }
});

// Confirm a request
router.put('/:id/confirm', async (req, res) => {
  try {
    console.log('\n🔥 ===== CONFIRM EDUCOIN REQUEST ===== 🔥');
    console.log('Request ID:', req.params.id);
    console.log('Request body:', JSON.stringify(req.body, null, 2));
    
    // authorization: only the teacher for this request or an admin may confirm
    const actorId = req.headers['x-teacher-id'] || req.body.teacherId || '';
    const isAdmin = req.headers['x-admin'] === '1' || req.query.admin === '1';
    const { id } = req.params;
    
    const reqDoc = await EducoinRequest.findById(id);
    if (!reqDoc) {
      console.log('❌ Request not found');
      return res.status(404).json({ success: false, message: 'Request not found' });
    }
    if (reqDoc.status === 'Confirmed') {
      console.log('❌ Already confirmed');
      return res.status(400).json({ success: false, message: 'Already confirmed' });
    }
    if (!isAdmin && String(actorId) !== String(reqDoc.teacherId)) {
      console.log('❌ Forbidden');
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }

    console.log('✅ Processing confirmation...');

    // award coins to student
    let studentDoc = null;
    try {
      if (reqDoc.studentId) studentDoc = await Student.findById(reqDoc.studentId);
      if (!studentDoc && reqDoc.studentId) studentDoc = await Student.findOne({ roll: String(reqDoc.studentId) });
    } catch (e) { 
      console.error('❌ Student lookup error:', e.message);
      studentDoc = null; 
    }

    if (studentDoc) {
      studentDoc.coins = (Number(studentDoc.coins) || 0) + Number(reqDoc.educoinAmount || 0);
      await studentDoc.save();
      console.log(`✅ Student coins updated to ${studentDoc.coins}`);
      
      try {
        await Transaction.create({
          studentId: studentDoc._id,
          roll: studentDoc.roll,
          amount: Number(reqDoc.educoinAmount || 0),
          type: 'credit',
          description: `EduCoin request confirmed for event ${String(reqDoc.eventName || '')}`,
          date: new Date(),
          balanceAfter: studentDoc.coins,
          createdBy: String(actorId || reqDoc.teacherId || 'teacher')
        });
        console.log('✅ Transaction created');
      } catch (e) { 
        console.warn('⚠️ Transaction creation failed:', e.message); 
      }
    }

    reqDoc.status = 'Confirmed';
    reqDoc.confirmedAt = new Date();
    await reqDoc.save();
    console.log('✅ Request confirmed');

    // Also update the event participant record if possible
    try {
      if (reqDoc.eventId) {
        const ev = await Event.findById(reqDoc.eventId);
        if (ev) {
          const p = ev.participants.find(p => (p.studentId && String(p.studentId) === String(reqDoc.studentId)) || (p.roll && String(p.roll) === String(reqDoc.studentId)));
          if (p) {
            p.coinsAwarded = Number(reqDoc.educoinAmount || 0);
            p.coinsPending = 0;
            p.eduCoinStatus = 'confirmed';
            p.eduCoinConfirmedAt = new Date();
            p.eduCoinConfirmedBy = String(actorId || reqDoc.teacherId || '');
            p.teacherApproval = true;
          }
          await ev.save();
        }
      }
    } catch (e) { 
      console.warn('⚠️ Event update failed:', e.message);
    }

    // Determine if this is a library penalty (check for library-related keywords)
    const eventNameLower = String(reqDoc.eventName || '').toLowerCase();
    const isLibraryPenalty = eventNameLower.includes('library') || 
                             eventNameLower.includes('late') ||
                             eventNameLower.includes('penalty') ||
                             eventNameLower.includes('book');

    // Record blockchain transaction
    try {
      const studentRoll = studentDoc?.roll || String(reqDoc.studentId || '');
      const penaltyAmount = Number(reqDoc.educoinAmount || 0);

      if (isLibraryPenalty && penaltyAmount > 0 && studentDoc) {
        // Library penalty: create both student debit and library credit blocks
        const bookName = String(req.body.bookName || reqDoc.eventName || 'Book');
        console.log(`📚 Creating library penalty blocks: ${penaltyAmount} ED from ${studentRoll} for ${bookName}`);
        
        // Student-side penalty block (debit)
        await blockchain.addBlock({ 
          studentId: studentRoll,
          type: 'library-penalty-student', 
          amount: penaltyAmount, 
          payload: { 
            requestId: String(reqDoc._id),
            studentRoll: studentRoll,
            bookName: bookName,
            reason: 'Late return penalty',
            transactionType: 'libraryPenalty',
            confirmedBy: String(actorId || reqDoc.teacherId || ''),
            confirmedAt: new Date()
          } 
        });
        console.log(`✅ Created library-penalty-student block`);
        
        // Library-side penalty block (credit)
        await blockchain.addBlock({ 
          studentId: studentRoll,
          type: 'library-penalty-library', 
          amount: penaltyAmount, 
          payload: { 
            requestId: String(reqDoc._id),
            studentRoll: studentRoll,
            bookName: bookName,
            reason: 'Late return penalty received',
            transactionType: 'libraryPenalty',
            confirmedBy: String(actorId || reqDoc.teacherId || ''),
            confirmedAt: new Date()
          } 
        });
        console.log(`✅ Created library-penalty-library block`);
      } else {
        // Regular event educoin: create generic credit block
        await blockchain.addBlock({ 
          studentId: String(reqDoc.studentId || ''), 
          teacherId: String(actorId || reqDoc.teacherId || ''), 
          type: 'credit', 
          amount: penaltyAmount, 
          payload: { 
            requestId: reqDoc._id, 
            note: 'EduCoin confirmed by teacher',
            eventName: reqDoc.eventName
          } 
        });
        console.log('✅ Credit block created');
      }
    } catch (e) { 
      console.error('❌ Blockchain error:', e.message);
    }

    // Emit coin update so students subscribed via SSE see immediate changes
    try {
      if (studentDoc) {
        coinEmitter.emit('coinUpdate', { roll: studentDoc.roll, coins: studentDoc.coins, eventId: reqDoc.eventId, studentId: reqDoc.studentId, requestId: reqDoc._id, requestStatus: 'confirmed', educoinAmount: reqDoc.educoinAmount });
      } else {
        // still emit event-level confirmation notification even if studentDoc not found locally
        coinEmitter.emit('coinUpdate', { eventId: reqDoc.eventId, studentId: reqDoc.studentId, requestId: reqDoc._id, requestStatus: 'confirmed', educoinAmount: reqDoc.educoinAmount });
      }
    } catch (e) { 
      console.warn('⚠️ SSE emit error:', e.message);
    }

    console.log('✅✅✅ CONFIRMATION COMPLETE ✅✅✅\n');
    return res.json({ success: true, message: 'EduCoin confirmed and added to student wallet', request: reqDoc, student: studentDoc ? { _id: studentDoc._id, coins: studentDoc.coins } : null });
  } catch (err) {
    console.error('❌❌❌ ERROR confirming educoin request:', err.message);
    console.error('Stack:', err.stack);
    return res.status(500).json({ success: false, message: 'Server error: ' + (err.message || 'Unknown error') });
  }
});

// Reject a request
router.put('/:id/reject', async (req, res) => {
  try {
    // authorization: only the teacher for this request or an admin may reject
    const actorId = req.headers['x-teacher-id'] || req.body.teacherId || '';
    const isAdmin = req.headers['x-admin'] === '1' || req.query.admin === '1';
    const { id } = req.params;
    const reqDoc = await EducoinRequest.findById(id);
    if (!reqDoc) return res.status(404).json({ success: false, message: 'Request not found' });
    if (reqDoc.status === 'Rejected') return res.status(400).json({ success: false, message: 'Already rejected' });
    if (!isAdmin && String(actorId) !== String(reqDoc.teacherId)) return res.status(403).json({ success: false, message: 'Forbidden' });

    reqDoc.status = 'Rejected';
    reqDoc.rejectedAt = new Date();
    await reqDoc.save();

    // update event participant eduCoinStatus if possible
    try {
      if (reqDoc.eventId) {
        const ev = await Event.findById(reqDoc.eventId);
        if (ev) {
          const p = ev.participants.find(p => (p.studentId && String(p.studentId) === String(reqDoc.studentId)) || (p.roll && String(p.roll) === String(reqDoc.studentId)));
          if (p) {
            p.coinsPending = 0;
            p.coinsAwarded = 0;
            p.eduCoinStatus = 'rejected';
            p.eduCoinRejectedAt = new Date();
            p.eduCoinRejectedBy = String(actorId || reqDoc.teacherId || '');
          }
          await ev.save();
        }
      }
    } catch (e) { /* ignore */ }

    // Emit notification so student UI can update immediately via SSE
    try {
      // attempt to resolve student roll/coins if possible
      let studentRoll = null;
      let studentCoins = null;
      try {
        const s = await Student.findById(reqDoc.studentId);
        if (s) { studentRoll = s.roll; studentCoins = s.coins; }
        else {
          const s2 = await Student.findOne({ roll: String(reqDoc.studentId) }).lean();
          if (s2) { studentRoll = s2.roll; studentCoins = s2.coins; }
        }
      } catch (e) { /* ignore resolution errors */ }
      const payload = { eventId: reqDoc.eventId, studentId: reqDoc.studentId, requestId: reqDoc._id, requestStatus: 'rejected' };
      if (studentRoll) payload.roll = studentRoll;
      if (typeof studentCoins !== 'undefined') payload.coins = studentCoins;
      coinEmitter.emit('coinUpdate', payload);
    } catch (e) { /* ignore */ }

    // record rejection on chain (amount 0) for audit trail
    try {
      await blockchain.addBlock({ studentId: String(reqDoc.studentId || ''), teacherId: String(actorId || reqDoc.teacherId || ''), type: 'rejected', amount: 0, payload: { requestId: reqDoc._id, note: 'EduCoin request rejected' } });
    } catch (e) { console.warn('Blockchain: failed to add block for reject', e && e.message); }

    return res.json({ success: true, message: 'Request rejected', request: reqDoc });
  } catch (err) {
    console.error('Error rejecting educoin request', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Dev-only: list recent educoin requests for debugging
// GET /api/educoinRequests/debug/recent?limit=50 (requires x-admin=1 header or non-production env)
router.get('/debug/recent', async (req, res) => {
  try {
    const isAdminHeader = String(req.headers['x-admin'] || '') === '1';
    if (process.env.NODE_ENV === 'production' && !isAdminHeader) return res.status(403).json({ success: false, message: 'Forbidden' });
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit || '50')));
    const list = await EducoinRequest.find({}).sort({ createdAt: -1 }).limit(limit).lean();
    return res.json({ success: true, count: list.length, requests: list });
  } catch (err) {
    console.error('Error in debug recent educoin requests', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

export default router;
