import express from 'express';
import Event from '../models/Event.js';
import Student from '../models/Student.js';
import EducoinRequest from '../models/EducoinRequest.js';
import Transaction from '../models/Transaction.js';

const router = express.Router();

// helper to match participant by ObjectId or roll
function matchesParticipant(p, studentIdentifier) {
  try {
    if (!p) return false;
    const sid = String(studentIdentifier || '').trim();
    if (!sid) return false;
    if (p.studentId) {
      // handle mongoose ObjectId equality
      if (typeof p.studentId.equals === 'function') {
        try { if (p.studentId.equals(sid)) return true; } catch (e) { /* fallthrough */ }
      }
      if (String(p.studentId) === sid) return true;
    }
    if (p.roll && String(p.roll).trim() && String(p.roll).trim() === sid) return true;
    return false;
  } catch (e) { return false; }
}

// Create event (teacher submits)
// POST /api/events
router.post('/', async (req, res) => {
  try {
    const body = req.body || {};
    const title = String(body.title || '').trim();
    if (!title) return res.status(400).json({ success: false, message: 'Title is required' });

    const ev = new Event({
      title,
      description: String(body.description || '').trim(),
      type: String(body.type || body.category || '').trim(),
      department: String(body.department || '').trim(),
      createdBy: String(body.createdBy || '').trim(),
      status: 'pending',
      eventDate: body.eventDate ? new Date(body.eventDate) : (body.timing ? new Date(body.timing) : null),
      durationMinutes: Number(body.durationMinutes || 0),
      minAttendanceMinutes: Number(body.minAttendanceMinutes || 0),
      rewardCoins: Number(body.rewardCoins || body.rewardCoins === 0 ? body.rewardCoins : body.eduCoins || 0),
      venue: String(body.venue || body.venueLocation || ''),
    });

    await ev.save();
    return res.status(201).json({ success: true, event: ev });
  } catch (err) {
    console.error('Error creating event:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// (Optional) Get events list (public) with optional status filter
router.get('/', async (req, res) => {
  try {
    const q = {};
    if (req.query.status) q.status = req.query.status;
    if (req.query.department) q.department = req.query.department;
    if (req.query.createdBy) q.createdBy = req.query.createdBy;
    const list = await Event.find(q).sort({ createdAt: -1 }).lean();
    return res.json({ success: true, events: list });
  } catch (err) {
    console.error('Error listing events:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Admin: approve an event request
// PUT /api/events/:id/approve
router.put('/:id/approve', async (req, res) => {
  try {
    const { id } = req.params;
    const body = req.body || {};
    const update = {
      status: 'approved',
      approvedBy: String(body.approvedBy || ''),
      approvedAt: new Date(),
    };
    if (body.eventDate) update.eventDate = new Date(body.eventDate);
    if (typeof body.rewardCoins !== 'undefined') update.rewardCoins = Number(body.rewardCoins) || 0;
    if (typeof body.minAttendanceMinutes !== 'undefined') update.minAttendanceMinutes = Number(body.minAttendanceMinutes) || 0;
    if (typeof body.durationMinutes !== 'undefined') update.durationMinutes = Number(body.durationMinutes) || 0;

    const ev = await Event.findByIdAndUpdate(id, update, { new: true }).lean();
    if (!ev) return res.status(404).json({ success: false, message: 'Event not found' });

    return res.json({ success: true, event: ev });
  } catch (err) {
    console.error('Error approving event:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Admin: reject an event request
// PUT /api/events/:id/reject
router.put('/:id/reject', async (req, res) => {
  try {
    const { id } = req.params;
    const reason = String(req.body.reason || '');
    const ev = await Event.findByIdAndUpdate(id, { status: 'rejected', rejectedAt: new Date(), rejectReason: reason }, { new: true }).lean();
    if (!ev) return res.status(404).json({ success: false, message: 'Event not found' });
    return res.json({ success: true, event: ev });
  } catch (err) {
    console.error('Error rejecting event:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Add participants to an approved event
// POST /api/events/:id/participants
router.post('/:id/participants', async (req, res) => {
  try {
    const { id } = req.params;
    const { studentIds } = req.body || {};
    if (!Array.isArray(studentIds) || studentIds.length === 0) return res.status(400).json({ success: false, message: 'studentIds array required' });

    const ev = await Event.findById(id);
    if (!ev) return res.status(404).json({ success: false, message: 'Event not found' });
    if (ev.status !== 'approved') return res.status(400).json({ success: false, message: 'Event must be approved before adding participants' });

    // Prevent adding participants to past events
    if (ev.eventDate) {
      const now = new Date();
      const start = new Date(ev.eventDate);
      // Prevent adding participants at or after the start time
      if (now >= start) return res.status(400).json({ success: false, message: 'Participant registration closed: event has started or passed' });
    }

    // Respect participant limit fields if present on the event document
    const capacity = (typeof ev.participantLimit === 'number' && ev.participantLimit > 0) ? ev.participantLimit
      : (typeof ev.maxParticipants === 'number' && ev.maxParticipants > 0) ? ev.maxParticipants
      : (typeof ev.capacity === 'number' && ev.capacity > 0) ? ev.capacity
      : null;
    if (capacity !== null && (ev.participants || []).length >= capacity) {
      return res.status(400).json({ success: false, message: 'Cannot add participants: participant limit reached' });
    }

    // Normalize ids
    const uniq = [...new Set(studentIds.map(s => String(s)))] ;

    // Fetch Student docs for provided ids (by _id)
    const mongoose = await import('mongoose');
    const Student = (await import('../models/Student.js')).default;
    const students = await Student.find({ _id: { $in: uniq } }).lean();

    const added = [];
    for (const s of students) {
      // avoid duplicates
      const exists = ev.participants.some(p => String(p.studentId) === String(s._id) || (p.roll && p.roll === s.roll));
      if (exists) continue;
      // Optionally ensure same department (ev.department)
      const studentDept = (s.dept || s.department || '').toLowerCase();
      if (ev.department && studentDept && ev.department.toLowerCase() !== studentDept) continue;
      ev.participants.push({ studentId: s._id, roll: s.roll || '', name: s.name || '' });
      added.push({ id: s._id, roll: s.roll, name: s.name });
    }

    await ev.save();
    return res.json({ success: true, added, participantsCount: ev.participants.length });
  } catch (err) {
    console.error('Error adding participants:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Participant check-in
// PUT /api/events/:id/participants/:student/checkin
router.put('/:id/participants/:student/checkin', async (req, res) => {
  try {
    const { id, student } = req.params;
    console.log('Check-in request params:', { id, student });
    const now = new Date();
    const ev = await Event.findById(id);
    if (ev) console.log('Event participants for check-in:', (ev.participants || []).map(p => ({ studentId: p.studentId, roll: p.roll })));
    if (!ev) return res.status(404).json({ success: false, message: 'Event not found' });

    // find by studentId or roll
    const p = ev.participants.find(p => matchesParticipant(p, student));
    if (!p) {
      console.warn('Check-in failed: participant not found. Params:', { id, student }, 'Participants:', (ev.participants || []).map(pp => ({ studentId: pp.studentId, roll: pp.roll })));
      return res.status(404).json({ success: false, message: 'Participant not found for this event' });
    }

    console.log('Found participant for check-in:', { studentId: p.studentId, roll: p.roll, checkedInAt: p.checkedInAt });
    if (p.checkedInAt) {
      console.warn('Attempted duplicate check-in for participant', { studentId: p.studentId, checkedInAt: p.checkedInAt });
      return res.status(400).json({ success: false, message: `Already checked in at ${p.checkedInAt}` });
    }

    p.checkedInAt = now;
    // ensure attended default false until checkout
    p.attended = false;

    await ev.save();
    return res.json({ success: true, participant: p });
  } catch (err) {
    console.error('Error during participant check-in:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Participant check-out
// PUT /api/events/:id/participants/:student/checkout
router.put('/:id/participants/:student/checkout', async (req, res) => {
  try {
    const { id, student } = req.params;
    console.log('Check-out request params:', { id, student });
    const now = new Date();
    const ev = await Event.findById(id);
    if (ev) console.log('Event participants for check-out:', (ev.participants || []).map(p => ({ studentId: p.studentId, roll: p.roll, checkedInAt: p.checkedInAt, checkedOutAt: p.checkedOutAt })));
    if (!ev) return res.status(404).json({ success: false, message: 'Event not found' });

    const p = ev.participants.find(pp => matchesParticipant(pp, student));
    if (!p) return res.status(404).json({ success: false, message: 'Participant not found for this event' });

    if (!p.checkedInAt) return res.status(400).json({ success: false, message: 'Participant has not checked in' });
    if (p.checkedOutAt) return res.status(400).json({ success: false, message: 'Already checked out' });

    p.checkedOutAt = now;
    // compute duration in minutes between checkin and checkout
    try {
      const durMs = new Date(p.checkedOutAt).getTime() - new Date(p.checkedInAt).getTime();
      p.durationMinutes = Math.max(0, Math.round(durMs / 60000));
    } catch (e) { p.durationMinutes = 0; }

    // mark attended if duration meets minimum
    if (typeof ev.minAttendanceMinutes === 'number' && ev.minAttendanceMinutes > 0) {
      p.attended = (p.durationMinutes >= ev.minAttendanceMinutes);
    } else {
      // if no min specified, consider attended true when checked out
      p.attended = true;
    }

    // mark coin request as pending when participant has checked out and event offers rewardCoins
    // (teacher will confirm/deny) — create request even if `attended` calculation is false
    if (p.checkedOutAt && typeof ev.rewardCoins === 'number' && ev.rewardCoins > 0) {
      p.coinsPending = ev.rewardCoins;
      p.eduCoinStatus = 'pending'; // pending teacher confirmation
      // create a separate educoin request record for teacher confirmation
      try {
        // avoid duplicate requests for same student+event (any status)
        const existing = await EducoinRequest.findOne({ eventId: String(ev._id || ''), studentId: String(p.studentId || p.roll || '') }).lean();
        if (!existing) {
          const reqDoc = await EducoinRequest.create({
            studentId: String(p.studentId || p.roll || ''),
            studentName: String(p.name || ''),
            teacherId: String(ev.createdBy || ''),
            eventId: String(ev._id || ''),
            eventName: String(ev.title || ''),
            educoinAmount: Number(ev.rewardCoins || 0),
            status: 'Pending'
          });
          // emit an event for SSE subscribers
          try {
            const coinEmitter = (await import('../lib/coinEmitter.js')).default;
            coinEmitter.emit('educoinRequest', { teacherId: String(ev.createdBy || ''), request: reqDoc });
          } catch (ee) { /* ignore emitter issues */ }
        }
      } catch (e) {
        console.warn('Failed to create educoin request', e && e.message ? e.message : e);
      }
    } else {
      p.coinsPending = 0;
      p.eduCoinStatus = 'not_applicable';
    }

    await ev.save();
    return res.json({ success: true, participant: p });
  } catch (err) {
    console.error('Error during participant check-out:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Teacher confirms or rejects EduCoin for a participant after checkout
// PUT /api/events/:id/participants/:student/confirm  body: { approve: true|false }
router.put('/:id/participants/:student/confirm', async (req, res) => {
  try {
    const { id, student } = req.params;
    const { approve } = req.body || {};
    const ev = await Event.findById(id);
    if (!ev) return res.status(404).json({ success: false, message: 'Event not found' });

    const p = ev.participants.find(pp => matchesParticipant(pp, student));
    if (!p) return res.status(404).json({ success: false, message: 'Participant not found for this event' });

    if (!p.checkedOutAt) return res.status(400).json({ success: false, message: 'Participant has not checked out' });

    // if already decided
    if (p.eduCoinStatus === 'confirmed') return res.status(400).json({ success: false, message: 'EduCoin already confirmed' });
    if (p.eduCoinStatus === 'rejected') return res.status(400).json({ success: false, message: 'EduCoin already rejected' });

    if (approve) {
      // award coins to student
      const coins = Number(ev.rewardCoins || 0);
      p.coinsAwarded = coins;
      p.coinsPending = 0;
      p.eduCoinStatus = 'confirmed';
      p.eduCoinConfirmedAt = new Date();
      p.teacherApproval = true;

      // update Student wallet
      let studentDoc = null;
      try {
        if (p.studentId) studentDoc = await Student.findById(p.studentId);
        else if (p.roll) studentDoc = await Student.findOne({ roll: String(p.roll) });
      } catch (e) { studentDoc = null; }

      if (studentDoc) {
        studentDoc.coins = (Number(studentDoc.coins) || 0) + coins;
        await studentDoc.save();
        try {
          await Transaction.create({
            studentId: studentDoc._id,
            roll: studentDoc.roll,
            amount: coins,
            type: 'credit',
            description: `Event reward: ${String(ev.title || '')}`,
            date: new Date(),
            balanceAfter: studentDoc.coins,
            createdBy: String(ev.createdBy || 'teacher')
          });
        } catch (e) { console.warn('Failed to record event transaction', e && e.message ? e.message : e); }

        // Create blockchain transaction for attendance reward
        try {
          const { default: blockchain } = await import('../lib/blockchain.js');
          const studentRoll = studentDoc.roll || String(studentDoc._id);
          
          await blockchain.addBlock({
            studentId: studentRoll,
            type: 'attendance-reward',
            amount: coins,
            payload: {
              eventId: String(ev._id),
              eventName: String(ev.title || ''),
              studentRoll: studentRoll,
              durationMinutes: p.durationMinutes || 0,
              reason: `Attendance reward for ${String(ev.title || '')}`,
              confirmedBy: String(ev.createdBy || 'teacher'),
              confirmedAt: new Date()
            }
          });
          console.log(`✅ Created attendance-reward blockchain for ${studentRoll}: +${coins} ED`);
        } catch (e) {
          console.warn('Failed to create attendance-reward blockchain:', e && e.message ? e.message : e);
        }
      }

      await ev.save();
      return res.json({ success: true, message: 'EduCoin confirmed', participant: p, student: studentDoc ? { _id: studentDoc._id, coins: studentDoc.coins } : null });
    } else {
      // reject
      p.coinsPending = 0;
      p.coinsAwarded = 0;
      p.eduCoinStatus = 'rejected';
      p.eduCoinRejectedAt = new Date();
      await ev.save();
      return res.json({ success: true, message: 'EduCoin rejected', participant: p });
    }
  } catch (err) {
    console.error('Error confirming/rejecting EduCoin:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Get event by ID with teacher profile
// GET /api/events/:id
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const event = await Event.findById(id).lean();
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    // Lookup teacher profile from teacherdetails collection
    let teacherProfile = null;
    if (event.createdBy) {
      const TeacherDetail = (await import('../models/TeacherDetail.js')).default;
      teacherProfile = await TeacherDetail.findOne({ id: event.createdBy }).lean();
    }

    // Attach teacher info to event response
    event.organizerName = teacherProfile?.name || event.createdBy || 'Unknown Teacher';
    event.organizerProfileUrl = teacherProfile?.imageUrl || '';
    event.organizerEmail = teacherProfile?.email || '';
    event.organizerRole = teacherProfile?.designation || 'Faculty/Staff';

    return res.json({ success: true, event });
  } catch (err) {
    console.error('Error fetching event by id:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

export default router;

