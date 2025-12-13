import express from "express";
import mongoose from 'mongoose';
import coinEmitter from '../lib/coinEmitter.js';
import Student from "../models/Student.js";
import Admin from "../models/Admin.js";
import TeacherDetail from "../models/TeacherDetail.js";
import Attendance from "../models/Attendance.js";
import Transaction from "../models/Transaction.js";
// Library and canteen-related models removed (endpoints were removed later in the file)
import multer from 'multer';
import path from 'path';
import fs from 'fs';

const router = express.Router();

// coinEmitter is imported from server/lib/coinEmitter.js

// configure multer for uploads to server/uploads
const uploadsDir = path.join(process.cwd(), 'server', 'uploads');
try{ fs.mkdirSync(uploadsDir, { recursive: true }); }catch(e){ /* ignore */ }
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadsDir);
  },
  filename: function (req, file, cb) {
    const safe = file.originalname.replace(/[^a-z0-9.\-\_]/gi, '_');
    cb(null, Date.now() + '-' + safe);
  }
});

// validate images and limit size to 2MB
const IMAGE_MAX_BYTES = 2 * 1024 * 1024; // 2 MB
const allowedMime = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp']);

const upload = multer({
  storage,
  limits: { fileSize: IMAGE_MAX_BYTES },
  fileFilter: function (req, file, cb) {
    if (!allowedMime.has(file.mimetype)) {
      // reject with a generic Error; we'll map it in the handler
      return cb(new Error('Invalid file type'));
    }
    cb(null, true);
  }
});

// POST /api/admin/teacher/upload
router.post('/teacher/upload', (req, res) => {
  // call multer middleware manually so we can handle Multer errors cleanly
  upload.single('image')(req, res, function (err) {
    if (err) {
      console.error('Upload middleware error:', err);
      // Multer errors
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ success: false, message: `File too large. Max ${IMAGE_MAX_BYTES / 1024 / 1024} MB.` });
      }
      // our fileFilter invalid type returns a plain Error
      if (err.message === 'Invalid file type') {
        return res.status(400).json({ success: false, message: 'Invalid file type. Only images are allowed (jpg, png, gif, webp).' });
      }
      return res.status(500).json({ success: false, message: 'Upload failed', details: err.message });
    }

    if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded' });
    const url = `/uploads/${req.file.filename}`;
    console.log('Student upload saved:', req.file.filename, url);
    res.json({ success: true, url });
  });
});

// POST /api/admin/student/upload
router.post('/student/upload', (req, res) => {
  upload.single('image')(req, res, function (err) {
    if (err) {
      console.error('Student upload middleware error:', err);
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ success: false, message: `File too large. Max ${IMAGE_MAX_BYTES / 1024 / 1024} MB.` });
      }
      if (err.message === 'Invalid file type') {
        return res.status(400).json({ success: false, message: 'Invalid file type. Only images are allowed (jpg, png, gif, webp).' });
      }
      return res.status(500).json({ success: false, message: 'Upload failed', details: err.message });
    }

    if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded' });
    const url = `/uploads/${req.file.filename}`;
    res.json({ success: true, url });
  });
});

// Add new student
router.post("/student", async (req, res) => {
  try {
    const newStudent = new Student(req.body);
    await newStudent.save();
    // return the saved student so frontend can update optimistically if desired
    res.json({ success: true, message: "Student added successfully!", student: newStudent });
  } catch (error) {
    console.error("Error adding student:", error);
    // Provide validation feedback when possible
    if (error.name === 'ValidationError') {
      const details = {};
      for (const key in error.errors) {
        details[key] = error.errors[key].message;
      }
      return res.status(400).json({ success: false, message: 'Validation failed', details });
    }
    res.status(500).json({ success: false, message: error.message || 'Server error' });
  }
});

// Get all students (for frontend compatibility) - ensure `roll` is present on each returned object
router.get("/student", async (req, res) => {
  try {
    // use lean() so we can safely normalize fields without Mongoose overhead
    const students = await Student.find().lean();
    const normalized = (students || []).map(s => ({
      // preserve all original fields but ensure 'roll' exists from common aliases
      ...s,
      roll: s.roll || s.rollNo || s.roll_no || s.registerNumber || s.reg_no || s.studentId || String(s._id)
    }));
    res.json(normalized);
  } catch (error) {
    console.error('Error fetching students (normalized):', error);
    res.status(500).json({ message: "Error fetching students" });
  }
});

// Get single student by MongoDB _id or by roll
router.get('/student/:id', async (req, res) => {
  try {
    const id = req.params.id;
    const orConditions = [];
    if (mongoose.Types.ObjectId.isValid(id)) orConditions.push({ _id: id });
    orConditions.push({ roll: id });
    const student = await Student.findOne({ $or: orConditions }).lean();
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    // don't expose password
    delete student.password;
    res.json({ success: true, student });
  } catch (err) {
    console.error('Error fetching single student:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Delete a student by MongoDB _id
router.delete('/student/:id', async (req, res) => {
  try {
    const id = req.params.id;
    // use deleteOne to remove the document
    await Student.deleteOne({ _id: id });
    res.json({ success: true });
  } catch (err) {
    console.error('Error deleting student:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Update a student by MongoDB _id (partial update)
router.put('/student/:id', async (req, res) => {
  try {
    const id = req.params.id;
    const update = req.body || {};
    const student = await Student.findByIdAndUpdate(id, update, { new: true });
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    res.json({ success: true, student });
  } catch (err) {
    console.error('Error updating student:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

router.post('/login', async (req, res) => {
  const { adminId, password } = req.body;
  try {
    console.log('Login attempt:', { adminId, password });
    // First try the Admin collection (site-wide admins)
    const admin = await Admin.findOne({ adminId, password });
    console.log('Admin found:', !!admin);
    if (admin) {
      return res.json({ success: true, role: 'admin', admin: { adminId: admin.adminId, name: admin.name || '' } });
    }

    // Fallback: check the `stationary` collection for a matching adminId/password
    // The project does not have a Mongoose model for stationary staff, so query the raw collection.
    try {
      const coll = mongoose.connection.collection('stationary');
      const stationaryUser = await coll.findOne({ $or: [{ adminId }, { adminId: { $regex: `^${adminId}$`, $options: 'i' } }] });
      if (stationaryUser) {
        // Plaintext password comparison (replace with bcrypt.compare if passwords are hashed)
        if (String(stationaryUser.password) === String(password)) {
          return res.json({ success: true, role: 'stationary', admin: { adminId: stationaryUser.adminId || stationaryUser.id || stationaryUser._id, name: stationaryUser.name || stationaryUser.staffName || '' } });
        }
      }
    } catch (collErr) {
      console.warn('Error checking stationary collection during admin login:', collErr && collErr.message ? collErr.message : collErr);
    }

    // No matching admin found
    return res.json({ success: false });
  } catch (err) {
    console.error('Admin login error:', err);
    res.status(500).json({ success: false, error: 'Database error', details: err.message });
  }
});

// Student login: POST /api/admin/student/login
router.post('/student/login', async (req, res) => {
  try {
    const { studentId, password } = req.body;
    console.log('Student login attempt body:', req.body);
    if (!studentId || !password) return res.status(400).json({ success: false, message: 'Missing credentials' });
    // Build safe query: match by roll, and include _id only if studentId is a valid ObjectId
    const orConditions = [{ roll: studentId }];
    if (mongoose.Types.ObjectId.isValid(studentId)) {
      orConditions.push({ _id: studentId });
    }
  console.log('Student login query conditions:', JSON.stringify(orConditions));
  // Find student by id/roll first, then validate password against stored password OR student name
  const student = await Student.findOne({ $or: orConditions }).lean();
  console.log('Student login DB result:', !!student);
  if (!student) return res.json({ success: false, message: 'Invalid credentials' });

  const supplied = String(password || '').trim();
  // Accept login when either: stored password matches OR supplied password equals student's name
  // Compare names case-insensitively and trim whitespace to be more forgiving for users.
  const storedPassword = String(student.password || '').trim();
  const nameMatch = String(student.name || '').trim().toLowerCase() === supplied.toLowerCase();
  const passMatch = storedPassword && storedPassword === supplied;
  if (!passMatch && !nameMatch) return res.json({ success: false, message: 'Invalid credentials' });

  // return student details (omit password)
  const s = { ...student };
  delete s.password;
  res.json({ success: true, student: s });
  } catch (err) {
    console.error('Student login error:', err);
    res.status(500).json({ success: false, message: 'Server error', details: err.message });
  }
});

// Upsert (create or update) a teacher by id (id provided in body)
router.post('/teacher', async (req, res) => {
  try {
    const payload = req.body;
    console.log('POST /api/admin/teacher payload:', JSON.stringify(payload));
    if (!payload || !payload.id) return res.status(400).json({ success: false, message: 'Missing teacher id' });
    const filter = { id: payload.id };
    // sanitize timetable entries to only allowed fields so extra properties don't prevent saving
    const timetable = Array.isArray(payload.timetable)
      ? payload.timetable.map(slot => ({
        day: slot.day || '',
        start: slot.start || '',
        end: slot.end || '',
        subject: slot.subject || '',
        department: slot.department || slot.className || '',
        semester: slot.semester || slot.sem || '',
        section: slot.section || ''
      }))
      : [];
    const sanitized = { ...payload, timetable };

    // More robust save: find the document, assign sanitized fields, and call save()
    // This avoids potential issues with findOneAndUpdate not running some Mongoose middleware
    let doc = await TeacherDetail.findOne(filter);
    if (!doc) {
      // create new
      doc = new TeacherDetail(sanitized);
      await doc.save();
    } else {
      // assign only allowed fields
      doc.name = sanitized.name || doc.name;
      doc.email = sanitized.email || doc.email;
      doc.phone = sanitized.phone || doc.phone;
      doc.imageUrl = sanitized.imageUrl || doc.imageUrl;
      doc.subject = sanitized.subject || doc.subject;
      doc.designation = sanitized.designation || doc.designation;
      doc.department = sanitized.department || doc.department;
      doc.timetable = sanitized.timetable || doc.timetable;
      await doc.save();
    }
    console.log('Saved teacher doc id=', doc.id, 'timetable length=', Array.isArray(doc.timetable) ? doc.timetable.length : 0);
    res.json({ success: true, teacher: doc });
  } catch (err) {
    console.error('Error saving teacher:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Get all teachers
router.get('/teacher', async (req, res) => {
  try {
    const list = await TeacherDetail.find().sort({ createdAt: -1 });
    // return a consistent shape
    return res.json({ success: true, teachers: list });
  } catch (err) {
    console.error('Error fetching teachers:', err && err.stack ? err.stack : err);
    // In development return the error details to help debugging in the browser.
    if (process.env.NODE_ENV !== 'production') {
      return res.status(500).json({ success: false, message: 'Server error', error: String(err && err.message ? err.message : err), stack: err && err.stack ? err.stack : null });
    }
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Get single teacher by teacher id
router.get('/teacher/:id', async (req, res) => {
  try {
    const id = req.params.id;
    const teacher = await TeacherDetail.findOne({ id }).lean();
    if (!teacher) return res.status(404).json({ success: false, message: 'Teacher not found' });
    res.json({ success: true, teacher });
  } catch (err) {
    console.error('Error fetching teacher by id:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Search students by dept/section/sem (returns matching student documents)
router.get('/students/search', async (req, res) => {
  try {
    const { dept, section, sem } = req.query;
    const q = {};
    if (dept) q.dept = dept;
    if (typeof section !== 'undefined' && section !== '') q.section = section;
    if (sem) q.sem = sem;
    const students = await Student.find(q).lean();
    res.json({ success: true, students });
  } catch (err) {
    console.error('Error searching students:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Get transactions (admin) - optional filters: studentId, roll, type (debit|credit)
router.get('/transactions', async (req, res) => {
  try {
    const q = {};
    if (req.query.studentId) q.studentId = String(req.query.studentId);
    if (req.query.studentRoll) q.studentRoll = String(req.query.studentRoll);
    if (req.query.createdBy) q.createdBy = String(req.query.createdBy);
    // limit and sort to prevent huge responses
    const limit = Math.min(1000, Math.max(1, parseInt(req.query.limit || '200')));
    const list = await Transaction.find(q).sort({ timestamp: -1 }).limit(limit).lean();
    res.json({ success: true, count: list.length, transactions: list });
  } catch (err) {
    console.error('Error fetching transactions:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// --- Canteen tamper check and resync ---
// Check canteen amount against blockchain-derived total (sum of creditAmount in transactions created by 'canteen')
router.get('/canteen/:id/check-tamper', async (req, res) => {
  try {
    const { id } = req.params;
    const coll = mongoose.connection.collection('canteen');
    const doc = await coll.findOne({ $or: [{ id }, { id: { $regex: `^${id}$`, $options: 'i' } }] });
    const dbAmount = Number(doc?.amount_credited || 0);

    const txs = await Transaction.find({ createdBy: 'canteen' }).select({ creditAmount: 1 }).lean();
    const chainAmount = (txs || []).reduce((sum, t) => sum + Number(t.creditAmount || 0), 0);

    const tampered = Number(dbAmount) !== Number(chainAmount);
    return res.json({ success: true, tampered, dbAmount, chainAmount });
  } catch (err) {
    console.error('check-tamper error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Resync canteen DB amount_credited to the authoritative blockchain-derived value
router.post('/canteen/:id/resync', async (req, res) => {
  try {
    const { id } = req.params;
    const coll = mongoose.connection.collection('canteen');
    const txs = await Transaction.find({ createdBy: 'canteen' }).select({ creditAmount: 1 }).lean();
    const chainAmount = (txs || []).reduce((sum, t) => sum + Number(t.creditAmount || 0), 0);

    const result = await coll.updateOne(
      { $or: [{ id }, { id: { $regex: `^${id}$`, $options: 'i' } }] },
      { $set: { id, amount_credited: chainAmount } },
      { upsert: true }
    );

    return res.json({ success: true, chainAmount, result });
  } catch (err) {
    console.error('resync canteen error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Attendance summary for a student by roll: returns per-subject present/total/percentage
router.get('/attendance/summary', async (req, res) => {
  try {
    const { roll } = req.query;
    if (!roll) return res.status(400).json({ success: false, message: 'Missing roll query param' });

    const pipeline = [
      { $unwind: '$attendanceList' },
      { $match: { 'attendanceList.roll': roll } },
      { $group: {
        _id: '$subject',
        total: { $sum: 1 },
        present: { $sum: { $cond: [ { $eq: [ '$attendanceList.status', 'Present' ] }, 1, 0 ] } }
      } },
      { $project: {
        subject: '$_id',
        total: 1,
        present: 1,
        percentage: { $cond: [ { $gt: [ '$total', 0 ] }, { $multiply: [ { $divide: [ '$present', '$total' ] }, 100 ] }, 0 ] }
      } },
      { $sort: { subject: 1 } }
    ];

    const results = await Attendance.aggregate(pipeline);
    res.json({ success: true, summary: results });
  } catch (err) {
    console.error('Error computing attendance summary:', err);
    res.status(500).json({ success: false, message: 'Server error', details: err.message });
  }
});

// Return attendance session details for a student and optional subject
router.get('/attendance/sessions', async (req, res) => {
  try {
    const { roll, subject } = req.query;
    if (!roll) return res.status(400).json({ success: false, message: 'Missing roll query param' });

    const matchStage = { 'attendanceList.roll': roll };
    if (subject) matchStage.subject = subject;

    const pipeline = [
      { $match: matchStage },
      { $project: { date: 1, subject: 1, startTime: 1, endTime: 1, attendanceList: 1 } },
      { $unwind: '$attendanceList' },
      { $match: { 'attendanceList.roll': roll } },
      { $project: { date: 1, subject: 1, startTime: 1, endTime: 1, status: '$attendanceList.status', roll: '$attendanceList.roll', name: '$attendanceList.name', email: '$attendanceList.email' } },
      { $sort: { date: -1 } }
    ];

    const sessions = await Attendance.aggregate(pipeline);
    // normalize date to YYYY-MM-DD for frontend convenience
    const normalized = sessions.map(s => ({
      date: s.date ? new Date(s.date).toISOString().split('T')[0] : null,
      subject: s.subject || '',
      startTime: s.startTime || '',
      endTime: s.endTime || '',
      status: s.status || '',
      roll: s.roll || '',
      name: s.name || '',
      email: s.email || ''
    }));

    res.json({ success: true, sessions: normalized });
  } catch (err) {
    console.error('Error fetching attendance sessions:', err);
    res.status(500).json({ success: false, message: 'Server error', details: err.message });
  }
});

// SSE subscription moved to server/app.js to ensure route is always mounted

// Record attendance for a slot — persist a single document per class session
router.post('/attendance', async (req, res) => {
  try {
    const payload = req.body || {};
    // Expected payload shape from client:
    // { date, department, semester, section, subject, startTime, endTime, markedBy, attendanceList }
    const { date, department, semester, section, subject, startTime, endTime, markedBy, attendanceList } = payload;

    if (!markedBy) return res.status(400).json({ success: false, message: 'Missing markedBy (teacher id or name)' });
    if (!Array.isArray(attendanceList)) return res.status(400).json({ success: false, message: 'attendanceList must be an array' });

    const doc = new Attendance({
      date: date ? new Date(date) : new Date(),
      department: department || '',
      semester: semester || '',
      section: section || '',
      subject: subject || '',
      startTime: startTime || '',
      endTime: endTime || '',
      markedBy: String(markedBy),
      attendanceList: attendanceList.map(a => ({
        roll: a.roll || '',
        name: a.name || '',
        email: a.email || '',
        status: (String(a.status || '').toLowerCase() === 'present') ? 'Present' : 'Absent'
      }))
    });

    await doc.save();
    console.log('Saved attendance id=', doc._id, 'for', doc.department, doc.subject, doc.date.toISOString());

    // Reward EduCoin: increment coins by 1 for every student marked Present
    const presentRolls = Array.from(new Set((attendanceList || [])
      .filter(a => String(a.status || '').toLowerCase() === 'present')
      .map(a => String(a.roll || '').trim()).filter(Boolean)));

    let updatedBalances = [];
    if (presentRolls.length > 0) {
      // increment coins for all present rolls
      await Student.updateMany({ roll: { $in: presentRolls } }, { $inc: { coins: 1 } });
      // fetch updated balances to return to caller
      updatedBalances = await Student.find({ roll: { $in: presentRolls } }, { roll: 1, coins: 1 }).lean();
      try {
        // create Transaction records for each rewarded student
        const txs = (updatedBalances || []).map(b => ({
          studentId: b._id,
          roll: b.roll,
          amount: 1,
          type: 'credit',
          description: 'Attendance reward',
          date: new Date(),
          balanceAfter: b.coins,
          createdBy: String(markedBy || 'system')
        }));
        if (txs.length) await Transaction.insertMany(txs);
      } catch (e) { console.warn('Failed to record attendance transactions', e && e.message ? e.message : e); }
      // emit coin update events for SSE subscribers
      updatedBalances.forEach(b => {
        try { coinEmitter.emit('coinUpdate', { roll: b.roll, coins: b.coins }); } catch (e) { /* ignore emitter errors */ }
      });
    }

    res.json({ success: true, attendanceId: doc._id, attendance: doc, updatedBalances });
  } catch (err) {
    console.error('Error recording attendance:', err);
    res.status(500).json({ success: false, message: 'Server error', details: err.message });
  }
});

// Delete teacher
router.delete('/teacher/:id', async (req, res) => {
  try {
    const id = req.params.id;
    await TeacherDetail.deleteOne({ id });
    res.json({ success: true });
  } catch (err) {
    console.error('Error deleting teacher:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

export default router;

