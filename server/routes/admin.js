
import express from "express";
import mongoose from 'mongoose';
import coinEmitter from '../lib/coinEmitter.js';
import blockchain from '../lib/blockchain.js';
import Student from "../models/Student.js";
import Parent from "../models/Parent.js";
import Admin from "../models/Admin.js";
import TeacherDetail from "../models/TeacherDetail.js";
import Attendance from "../models/Attendance.js";
import Transaction from "../models/Transaction.js";
import ParentDeposit from "../models/ParentDeposit.js";
import AttendanceReward from "../models/AttendanceReward.js";
import EducoinRequest from "../models/EducoinRequest.js";
import Canteen from "../models/Canteen.js";
import { cleanupOrphanServiceTransactions, filterTransactionsForExistingStudents } from '../lib/transactionCleanup.js';
// Library and canteen-related models removed (endpoints were removed later in the file)
import multer from 'multer';
import path from 'path';
import fs from 'fs';

const router = express.Router();

// Configuration for EduCoin wallet
const EDUCOINS_CONFIG = {
  CONVERSION_RATE: 1, // 1 INR = 1 EduCoin (configurable)
  MIN_DEPOSIT: 0,     // Minimum deposit amount in INR
  MAX_DEPOSIT: 100000 // Maximum deposit amount in INR (optional safety limit)
};

// GET /api/admin/revenue-summary - Aggregate revenue from all sources
router.get('/revenue-summary', async (req, res) => {
  try {
    // Optional filters: date range, month, year
    const { startDate, endDate, month, year } = req.query;
    const match = {};
    if (startDate || endDate) {
      match.timestamp = {};
      if (startDate) match.timestamp.$gte = new Date(startDate);
      if (endDate) match.timestamp.$lte = new Date(endDate);
    } else if (month && year) {
      // Filter by month/year
      const from = new Date(Number(year), Number(month) - 1, 1);
      const to = new Date(Number(year), Number(month), 1);
      match.timestamp = { $gte: from, $lt: to };
    } else if (year) {
      const from = new Date(Number(year), 0, 1);
      const to = new Date(Number(year) + 1, 0, 1);
      match.timestamp = { $gte: from, $lt: to };
    }

    // Stationery: try both 'stationary' and 'stationery' as createdBy
    const stationeryTotal = await Transaction.aggregate([
      { $match: { ...match, createdBy: { $in: ["stationary", "stationery"] } } },
      { $group: { _id: null, total: { $sum: "$creditAmount" } } }
    ]).then(r => (r[0]?.total || 0));

    // Canteen: sum walletBalance from all canteen documents
    let canteenTotal = 0;
    const canteenDocs = await Canteen.find({});
    if (canteenDocs && canteenDocs.length > 0) {
      canteenTotal = canteenDocs.reduce((sum, doc) => sum + (typeof doc.walletBalance === 'number' ? doc.walletBalance : 0), 0);
    }

    // Library: look for createdBy 'library' or description containing 'library'
    const libraryTotal = await Transaction.aggregate([
      { $match: { ...match, $or: [ { createdBy: "library" }, { description: /library/i } ] } },
      { $group: { _id: null, total: { $sum: "$creditAmount" } } }
    ]).then(r => (r[0]?.total || 0));

    const grandTotal = stationeryTotal + canteenTotal + libraryTotal;

    res.json({
      success: true,
      revenue: {
        stationery: stationeryTotal,
        canteen: canteenTotal,
        library: libraryTotal,
        grandTotal
      }
    });
  } catch (err) {
    console.error('Error aggregating revenue summary:', err);
    res.status(500).json({ success: false, message: 'Server error', details: err.message });
  }
});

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

// Add new student (with optional parent deposit for EduCoin wallet)
router.post("/student", async (req, res) => {
  try {
    // Extract special fields from request body
    const { parentDepositAmount, parentName, parentEmail, parentPhone, ...studentData } = req.body;
    
    console.log('[POST /student] Incoming data:', { studentData, parentName, parentEmail, parentPhone, parentDepositAmount });
    
    // Initialize wallet_balance to 0 or the deposit amount
    let walletBalance = 0;
    let depositTransaction = null;
    const initialCoins = 50; // Welcome bonus coins
    
    // Add parent details to student data
    if (parentName) studentData.parentName = parentName;
    if (parentEmail) studentData.parentEmail = parentEmail;
    if (parentPhone) studentData.parentPhone = parentPhone;
    
    // Validate and process parent deposit if provided
    if (parentDepositAmount !== undefined && parentDepositAmount !== null && parentDepositAmount !== '') {
      const depositAmount = parseFloat(parentDepositAmount);
      
      console.log('[POST /student] Processing deposit:', depositAmount);
      
      // Validate deposit amount
      if (isNaN(depositAmount)) {
        return res.status(400).json({ 
          success: false, 
          message: 'Invalid deposit amount', 
          details: { parentDepositAmount: 'Must be a valid number' }
        });
      }
      
      if (depositAmount < EDUCOINS_CONFIG.MIN_DEPOSIT) {
        return res.status(400).json({ 
          success: false, 
          message: 'Validation failed', 
          details: { parentDepositAmount: `Minimum deposit is ₹${EDUCOINS_CONFIG.MIN_DEPOSIT}` }
        });
      }
      
      if (depositAmount > EDUCOINS_CONFIG.MAX_DEPOSIT) {
        return res.status(400).json({ 
          success: false, 
          message: 'Validation failed', 
          details: { parentDepositAmount: `Maximum deposit is ₹${EDUCOINS_CONFIG.MAX_DEPOSIT}` }
        });
      }
      
      // Calculate EduCoins from parent deposit (stored in wallet_balance)
      walletBalance = Math.floor(depositAmount * EDUCOINS_CONFIG.CONVERSION_RATE);
    }
    
    // Set coins and wallet_balance on student data
    studentData.coins = initialCoins;
    studentData.wallet_balance = walletBalance;
    
    // Create and save student
    const newStudent = new Student(studentData);
    await newStudent.save();
    
    console.log('[POST /student] Student created:', newStudent._id);
    
    // Create parent record if parent details are provided
    let parentRecord = null;
    if (parentName || parentEmail || parentPhone) {
      try {
        const parentData = {
          studentId: newStudent._id,
          studentRoll: newStudent.roll,
          name: parentName || 'Parent of ' + newStudent.name,
          email: parentEmail || '',
          phone: parentPhone || '',
          relationship: 'Parent'
        };
        
        parentRecord = new Parent(parentData);
        await parentRecord.save();
        console.log('[POST /student] Parent record created:', parentRecord._id);
      } catch (parentErr) {
        console.warn('Warning: Failed to create Parent record:', parentErr.message);
        console.warn('Parent error details:', parentErr);
        // Don't fail the student creation if parent record fails
      }
    }
    
    // If deposit was provided, create transaction record
    if (parentDepositAmount !== undefined && parentDepositAmount !== null && parentDepositAmount !== '') {
      try {
        const depositAmount = parseFloat(parentDepositAmount);
        const eduCoinsFromDeposit = Math.floor(depositAmount * EDUCOINS_CONFIG.CONVERSION_RATE);
        const totalCoins = initialCoins + eduCoinsFromDeposit;
        
        depositTransaction = new ParentDeposit({
          studentId: newStudent._id,
          studentRoll: newStudent.roll,
          amount_in_inr: depositAmount,
          conversion_rate: EDUCOINS_CONFIG.CONVERSION_RATE,
          educoins_added: eduCoinsFromDeposit,
          wallet_balance_after: walletBalance,
          description: `Parent deposit: ₹${depositAmount} → ${eduCoinsFromDeposit} EduCoins (stored in wallet). Total coins: ${initialCoins} (initial) + ${eduCoinsFromDeposit} (deposit) = ${totalCoins}`,
          added_by: 'admin' // Required field: who created this deposit record
        });
        
        await depositTransaction.save();
        console.log('[POST /student] Deposit record created:', depositTransaction._id);
      } catch (depositErr) {
        console.warn('Warning: Failed to create ParentDeposit record:', depositErr.message);
        console.warn('Deposit error details:', depositErr);
        // Don't fail the student creation if deposit record fails
      }
    }
    
    console.log('[POST /student] Success - student created');
    
    const totalCoins = initialCoins + walletBalance;
    res.json({ 
      success: true, 
      message: `Student added successfully! Initial coins: ${initialCoins}, Wallet balance: ${walletBalance}, Total: ${totalCoins}`, 
      student: newStudent,
      deposit: depositTransaction ? { 
        transactionId: depositTransaction.transactionId,
        educoinsAdded: depositTransaction.educoins_added,
        walletBalance: depositTransaction.wallet_balance_after,
        totalCoins: totalCoins
      } : null
    });
  } catch (error) {
    console.error("[POST /student] Error adding student:", error);
    console.error("[POST /student] Error stack:", error.stack);
    
    // Provide validation feedback when possible
    if (error.name === 'ValidationError') {
      const details = {};
      for (const key in error.errors) {
        details[key] = error.errors[key].message;
      }
      return res.status(400).json({ success: false, message: 'Validation failed', details });
    }
    
    if (error.code === 11000) {
      // Duplicate key error
      const field = Object.keys(error.keyPattern)[0];
      return res.status(400).json({ 
        success: false, 
        message: `${field} already exists`,
        details: { [field]: `This ${field} is already in use` }
      });
    }
    
    res.status(500).json({ success: false, message: error.message || 'Server error' });
  }
});

// Get students with optional status filter (default: active)
router.get("/student", async (req, res) => {
  try {
    const requestedStatus = String(req.query.status || 'active').trim().toLowerCase();
    const q = {};
    if (requestedStatus === 'active' || requestedStatus === 'inactive') {
      q.status = requestedStatus;
    }

    // use lean() so we can safely normalize fields without Mongoose overhead
    const students = await Student.find(q).lean();
    const normalized = (students || []).map(s => ({
      // preserve all original fields but ensure 'roll' exists from common aliases
      ...s,
      roll: s.roll || s.rollNo || s.roll_no || s.registerNumber || s.reg_no || s.studentId || String(s._id),
      status: String(s.status || 'active').toLowerCase()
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

// Mark a student inactive (soft delete) by MongoDB _id or roll
router.delete('/student/:id', async (req, res) => {
  try {
    const id = req.params.id;
    const conditions = [];
    if (mongoose.Types.ObjectId.isValid(id)) conditions.push({ _id: id });
    conditions.push({ roll: id });

    const student = await Student.findOne(conditions.length > 1 ? { $or: conditions } : conditions[0]).lean();
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found' });
    }

    await Student.updateOne({ _id: student._id }, { $set: { status: 'inactive' } });

    return res.json({
      success: true,
      message: 'Student marked inactive. Records and transactions preserved.',
      studentId: String(student._id),
      studentRoll: student.roll || null,
      status: 'inactive'
    });
  } catch (err) {
    console.error('Error deleting student:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Explicit student status update endpoint (active/inactive)
router.patch('/student/:id/status', async (req, res) => {
  try {
    const id = req.params.id;
    const nextStatus = String(req.body?.status || '').trim().toLowerCase();
    if (!['active', 'inactive'].includes(nextStatus)) {
      return res.status(400).json({ success: false, message: 'Invalid status. Use active or inactive.' });
    }

    const conditions = [];
    if (mongoose.Types.ObjectId.isValid(id)) conditions.push({ _id: id });
    conditions.push({ roll: id });

    const updated = await Student.findOneAndUpdate(
      conditions.length > 1 ? { $or: conditions } : conditions[0],
      { $set: { status: nextStatus } },
      { new: true }
    ).lean();

    if (!updated) return res.status(404).json({ success: false, message: 'Student not found' });

    return res.json({
      success: true,
      message: `Student status updated to ${nextStatus}`,
      student: {
        _id: updated._id,
        roll: updated.roll,
        name: updated.name,
        status: updated.status
      }
    });
  } catch (err) {
    console.error('Error updating student status:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Update a student by MongoDB _id (partial update)
router.put('/student/:id', async (req, res) => {
  try {
    const id = req.params.id;
    const { parentDepositAmount, parentName, parentEmail, parentPhone, ...updateData } = req.body || {};

    // Add parent details to update data
    if (parentName) updateData.parentName = parentName;
    if (parentEmail) updateData.parentEmail = parentEmail;
    if (parentPhone) updateData.parentPhone = parentPhone;

    // Handle parent deposit if provided
    if (parentDepositAmount !== undefined && parentDepositAmount !== null && parentDepositAmount !== '') {
      const depositAmount = parseFloat(parentDepositAmount);
      
      // Validate deposit amount
      if (!isNaN(depositAmount) && depositAmount > 0) {
        if (depositAmount < EDUCOINS_CONFIG.MIN_DEPOSIT) {
          return res.status(400).json({ 
            success: false, 
            message: 'Validation failed', 
            details: { parentDepositAmount: `Minimum deposit is ₹${EDUCOINS_CONFIG.MIN_DEPOSIT}` }
          });
        }
        
        if (depositAmount > EDUCOINS_CONFIG.MAX_DEPOSIT) {
          return res.status(400).json({ 
            success: false, 
            message: 'Validation failed', 
            details: { parentDepositAmount: `Maximum deposit is ₹${EDUCOINS_CONFIG.MAX_DEPOSIT}` }
          });
        }
        
        // Calculate wallet balance from deposit
        updateData.wallet_balance = Math.floor(depositAmount * EDUCOINS_CONFIG.CONVERSION_RATE);
      }
    }

    const student = await Student.findByIdAndUpdate(id, updateData, { new: true });
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    
    // Update or create parent record
    if (parentName || parentEmail || parentPhone) {
      try {
        const existingParent = await Parent.findOne({ studentId: student._id });
        
        if (existingParent) {
          // Update existing parent record
          if (parentName) existingParent.name = parentName;
          if (parentEmail) existingParent.email = parentEmail;
          if (parentPhone) existingParent.phone = parentPhone;
          existingParent.updatedAt = new Date();
          await existingParent.save();
          console.log('[PUT /student] Parent record updated:', existingParent._id);
        } else {
          // Create new parent record
          const newParent = new Parent({
            studentId: student._id,
            studentRoll: student.roll,
            name: parentName || 'Parent of ' + student.name,
            email: parentEmail || '',
            phone: parentPhone || '',
            relationship: 'Parent'
          });
          await newParent.save();
          console.log('[PUT /student] Parent record created:', newParent._id);
        }
      } catch (parentErr) {
        console.warn('Warning: Failed to update Parent record:', parentErr.message);
        // Don't fail the student update if parent update fails
      }
    }
    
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
    const cleanup = await cleanupOrphanServiceTransactions();

    const q = {};
    if (req.query.studentId) q.studentId = String(req.query.studentId);
    if (req.query.studentRoll) q.studentRoll = String(req.query.studentRoll);
    if (req.query.createdBy) q.createdBy = String(req.query.createdBy);
    // limit and sort to prevent huge responses
    const limit = Math.min(1000, Math.max(1, parseInt(req.query.limit || '200')));
    const list = await Transaction.find(q).sort({ timestamp: -1 }).limit(limit).lean();
    const filtered = await filterTransactionsForExistingStudents(list);
    const studentDocs = await Student.find({}, { _id: 1, roll: 1, name: 1, dept: 1 }).lean();
    const studentLookup = new Map();
    (studentDocs || []).forEach((student) => {
      const idKey = String(student._id || '');
      const rollKey = String(student.roll || '').trim().toLowerCase();
      if (idKey) studentLookup.set(idKey, student);
      if (rollKey) studentLookup.set(rollKey, student);
    });

    const enriched = filtered.map((transaction) => {
      const studentById = transaction.studentId ? studentLookup.get(String(transaction.studentId)) : null;
      const studentByRoll = transaction.studentRoll ? studentLookup.get(String(transaction.studentRoll).trim().toLowerCase()) : null;
      const student = studentById || studentByRoll || null;

      return {
        ...transaction,
        studentName: student?.name || transaction.studentName || '',
        department: student?.dept || transaction.department || '',
      };
    });

    res.json({
      success: true,
      count: enriched.length,
      transactions: enriched,
      cleanup,
      filteredOut: Math.max(0, list.length - enriched.length)
    });
  } catch (err) {
    console.error('Error fetching transactions:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// GET /api/admin/analytics/dashboard - comprehensive dashboard analytics with filters
router.get('/analytics/dashboard', async (req, res) => {
  try {
    const now = new Date();
    const year = Number(req.query.year) || now.getFullYear();
    const month = req.query.month ? Number(req.query.month) : now.getMonth() + 1;
    const department = String(req.query.department || 'all').trim();
    const serviceType = String(req.query.serviceType || 'all').trim().toLowerCase();

    // Query month-specific data (for monthly breakdown)
    const monthStart = new Date(year, month - 1, 1);
    const monthEnd = new Date(year, month, 1);
    
    // Query year-to-date data (for summary cards if no monthly data)
    const yearStart = new Date(year, 0, 1);
    const yearEnd = new Date(year + 1, 0, 1);
    
    // Query last 12 months for charts
    const chartStart = new Date(year - 1, month - 1, 1);
    const chartEnd = new Date(year, month, 1);

    const chartMonths = [];
    for (let i = 11; i >= 0; i -= 1) {
      const d = new Date(year, month - 1 - i, 1);
      if (d >= chartStart) chartMonths.push(d);
    }

    const [students, transactionsRaw, attendanceRewards, parentDeposits, eventRewards, attendanceSessions, pendingRewardsCount] = await Promise.all([
      Student.find({}, { _id: 1, roll: 1, name: 1, dept: 1, status: 1, coins: 1, wallet_balance: 1 }).lean(),
      Transaction.find({ timestamp: { $gte: chartStart, $lt: chartEnd } }).sort({ timestamp: -1 }).lean(),
      AttendanceReward.find({ wasRewarded: true, attendanceDate: { $gte: chartStart, $lt: chartEnd } }).sort({ attendanceDate: -1 }).lean(),
      ParentDeposit.find({ status: { $ne: 'failed' }, timestamp: { $gte: chartStart, $lt: chartEnd } }).sort({ timestamp: -1 }).lean(),
      EducoinRequest.find({ status: 'Confirmed', createdAt: { $gte: chartStart, $lt: chartEnd } }).sort({ createdAt: -1 }).lean(),
      Attendance.find({ date: { $gte: chartStart, $lt: chartEnd } }).lean(),
      EducoinRequest.countDocuments({ status: 'Pending' })
    ]);

    const studentById = new Map();
    const studentByRoll = new Map();
    const departments = new Set();

    for (const s of students || []) {
      const id = String(s?._id || '');
      const roll = String(s?.roll || '').trim().toLowerCase();
      if (id) studentById.set(id, s);
      if (roll) studentByRoll.set(roll, s);
      if (s?.dept) departments.add(s.dept);
    }

    const resolveStudent = (row) => {
      const byId = row?.studentId ? studentById.get(String(row.studentId)) : null;
      const byRoll = row?.studentRoll ? studentByRoll.get(String(row.studentRoll).trim().toLowerCase()) : null;
      return byId || byRoll || null;
    };

    const getServiceFromTransaction = (tx) => {
      const by = String(tx?.createdBy || '').toLowerCase();
      const description = String(tx?.description || '').toLowerCase();
      if (by === 'canteen') return 'canteen';
      if (by === 'library' || description.includes('library')) return 'library';
      if (by === 'stationary' || by === 'stationery' || description.includes('stationery') || description.includes('stationary')) return 'stationery';
      return 'other';
    };

    const isCurrentMonth = (value, field) => {
      const d = new Date(value?.[field] || value?.timestamp || value?.createdAt || value?.date || value?.attendanceDate || 0);
      return d >= monthStart && d < monthEnd;
    };

    const isYearToDate = (value, field) => {
      const d = new Date(value?.[field] || value?.timestamp || value?.createdAt || value?.date || value?.attendanceDate || 0);
      return d >= yearStart && d < yearEnd;
    };

    const filteredTransactions = (transactionsRaw || []).filter((tx) => {
      const student = resolveStudent(tx);
      const txDepartment = student?.dept || tx?.department || '';
      const txService = getServiceFromTransaction(tx);
      const departmentOk = department === 'all' || txDepartment === department;
      const serviceOk = serviceType === 'all' || txService === serviceType;
      return departmentOk && serviceOk;
    });

    const monthlyTransactions = filteredTransactions.filter((tx) => isCurrentMonth(tx, 'timestamp'));
    const yearToDateTransactions = filteredTransactions.filter((tx) => isYearToDate(tx, 'timestamp'));

    const currentAttendanceRewards = (attendanceRewards || []).filter((row) => {
      const student = resolveStudent(row);
      const dep = student?.dept || row?.department || '';
      const departmentOk = department === 'all' || dep === department;
      const serviceOk = serviceType === 'all' || serviceType === 'attendance';
      return departmentOk && serviceOk && isYearToDate(row, 'attendanceDate');
    });

    const currentParentDeposits = (parentDeposits || []).filter((row) => {
      const student = resolveStudent(row);
      const dep = student?.dept || '';
      const departmentOk = department === 'all' || dep === department;
      const serviceOk = serviceType === 'all' || serviceType === 'parent-recharge';
      return departmentOk && serviceOk && isYearToDate(row, 'timestamp');
    });

    const currentEventRewards = (eventRewards || []).filter((row) => {
      const student = resolveStudent(row);
      const dep = student?.dept || '';
      const departmentOk = department === 'all' || dep === department;
      const serviceOk = serviceType === 'all' || serviceType === 'event-reward';
      return departmentOk && serviceOk && isYearToDate(row, 'createdAt');
    });

    const sumAmount = (rows, keyList) => rows.reduce((sum, row) => {
      for (const key of keyList) {
        if (row?.[key] !== undefined) return sum + Number(row[key] || 0);
      }
      return sum;
    }, 0);

    const serviceMetrics = (serviceName, rowsCurrent, rowsPrevious, amountKeys, activityMapper) => {
      const currentAmount = sumAmount(rowsCurrent, amountKeys);
      const previousAmount = sumAmount(rowsPrevious, amountKeys);
      const diff = currentAmount - previousAmount;
      const changePct = previousAmount === 0 ? (currentAmount > 0 ? 100 : 0) : Number(((diff / previousAmount) * 100).toFixed(1));
      return {
        service: serviceName,
        transactionCount: rowsCurrent.length,
        totalAmountSpent: currentAmount,
        monthlyComparison: {
          currentMonth: currentAmount,
          previousMonth: previousAmount,
          changePct
        },
        recentActivity: rowsCurrent.slice(0, 6).map(activityMapper)
      };
    };

    const currentCanteen = yearToDateTransactions.filter((tx) => getServiceFromTransaction(tx) === 'canteen');
    const currentLibrary = yearToDateTransactions.filter((tx) => getServiceFromTransaction(tx) === 'library');
    const currentStationery = yearToDateTransactions.filter((tx) => getServiceFromTransaction(tx) === 'stationery');

    const detailedSections = {
      canteenTransactions: serviceMetrics('Canteen Transactions', currentCanteen, [], ['debitAmount', 'amount'], (tx) => ({
        date: tx.timestamp,
        studentRoll: tx.studentRoll,
        amount: Number(tx.debitAmount || tx.amount || 0),
        detail: tx.description || 'Canteen purchase'
      })),
      libraryTransactions: serviceMetrics('Library Transactions', currentLibrary, [], ['debitAmount', 'amount'], (tx) => ({
        date: tx.timestamp,
        studentRoll: tx.studentRoll,
        amount: Number(tx.debitAmount || tx.amount || 0),
        detail: tx.description || 'Library payment'
      })),
      stationeryTransactions: serviceMetrics('Stationery Transactions', currentStationery, [], ['debitAmount', 'amount'], (tx) => ({
        date: tx.timestamp,
        studentRoll: tx.studentRoll,
        amount: Number(tx.debitAmount || tx.amount || 0),
        detail: tx.description || 'Stationery payment'
      })),
      eventRewards: serviceMetrics('Event Rewards', currentEventRewards, [], ['educoinAmount'], (row) => ({
        date: row.createdAt,
        studentRoll: row.studentId,
        amount: Number(row.educoinAmount || 0),
        detail: row.eventName || 'Event reward approved'
      })),
      parentRechargeHistory: serviceMetrics('Parent Recharge History', currentParentDeposits, [], ['educoins_added', 'amount_in_inr'], (row) => ({
        date: row.timestamp,
        studentRoll: row.studentRoll,
        amount: Number(row.educoins_added || 0),
        detail: row.description || 'Parent recharge'
      })),
      studentRewardReports: serviceMetrics(
        'Student Reward Reports',
        [...currentAttendanceRewards, ...currentEventRewards],
        [],
        ['rewardAmount', 'educoinAmount'],
        (row) => ({
          date: row.attendanceDate || row.createdAt,
          studentRoll: row.studentRoll || row.studentId,
          amount: Number(row.rewardAmount || row.educoinAmount || 0),
          detail: row.subject || row.eventName || 'Reward credited'
        })
      )
    };

    const totalEduCoinsIssued =
      sumAmount(currentParentDeposits, ['educoins_added']) +
      sumAmount(currentAttendanceRewards, ['rewardAmount']) +
      sumAmount(currentEventRewards, ['educoinAmount']);

    const totalEduCoinsSpent = sumAmount(yearToDateTransactions, ['debitAmount', 'amount']);

    const activeStudents = (students || []).filter((s) => {
      const departmentOk = department === 'all' || s?.dept === department;
      return departmentOk && String(s?.status || 'active').toLowerCase() === 'active';
    }).length;

    const monthTransactionCount = monthlyTransactions.length;
    const totalAttendanceRewardsGiven = sumAmount(currentAttendanceRewards, ['rewardAmount']);

    const monthlyTransactionBar = chartMonths.map((monthStart) => {
      const monthEnd = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 1);
      const txs = filteredTransactions.filter((tx) => {
        const t = new Date(tx.timestamp);
        return t >= monthStart && t < monthEnd;
      });
      const canteen = sumAmount(txs.filter((t) => getServiceFromTransaction(t) === 'canteen'), ['debitAmount', 'amount']);
      const library = sumAmount(txs.filter((t) => getServiceFromTransaction(t) === 'library'), ['debitAmount', 'amount']);
      const stationery = sumAmount(txs.filter((t) => getServiceFromTransaction(t) === 'stationery'), ['debitAmount', 'amount']);
      return {
        label: monthStart.toLocaleString('en-US', { month: 'short' }),
        canteen,
        library,
        stationery,
        total: canteen + library + stationery
      };
    });

    const eduCoinUsagePie = [
      { name: 'Canteen', value: sumAmount(currentCanteen, ['debitAmount', 'amount']) },
      { name: 'Library', value: sumAmount(currentLibrary, ['debitAmount', 'amount']) },
      { name: 'Stationery', value: sumAmount(currentStationery, ['debitAmount', 'amount']) },
      { name: 'Event Rewards', value: sumAmount(currentEventRewards, ['educoinAmount']) }
    ];

    const departmentUsageMap = new Map();
    yearToDateTransactions.forEach((tx) => {
      const student = resolveStudent(tx);
      const key = student?.dept || tx?.department || 'Unknown';
      const current = departmentUsageMap.get(key) || 0;
      departmentUsageMap.set(key, current + Number(tx.debitAmount || tx.amount || 0));
    });

    const departmentWiseUsage = Array.from(departmentUsageMap.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);

    const attendanceImprovementLine = chartMonths.map((monthStart) => {
      const monthEnd = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 1);
      const sessions = (attendanceSessions || []).filter((row) => {
        const d = new Date(row.date);
        return d >= monthStart && d < monthEnd;
      });
      let present = 0;
      let total = 0;
      sessions.forEach((session) => {
        const entries = Array.isArray(session.attendanceList) ? session.attendanceList : [];
        entries.forEach((entry) => {
          total += 1;
          if (String(entry.status || '').toLowerCase() === 'present') present += 1;
        });
      });
      const percent = total === 0 ? 0 : Number(((present / total) * 100).toFixed(1));
      return {
        label: monthStart.toLocaleString('en-US', { month: 'short' }),
        percent
      };
    });

    const studentRewardMap = new Map();
    currentTransactions.forEach((tx) => {
      const roll = String(tx.studentRoll || '').trim();
      if (!roll) return;
      const student = resolveStudent(tx);
      const key = roll;
      const existing = studentRewardMap.get(key) || {
        roll,
        name: student?.name || roll,
        department: student?.dept || 'Unknown',
        earned: 0,
        spent: 0,
        transactions: 0,
        score: 0
      };
      existing.spent += Number(tx.debitAmount || tx.amount || 0);
      existing.transactions += 1;
      studentRewardMap.set(key, existing);
    });

    [...currentAttendanceRewards, ...currentEventRewards].forEach((reward) => {
      const roll = String(reward.studentRoll || reward.studentId || '').trim();
      if (!roll) return;
      const student = resolveStudent(reward);
      const existing = studentRewardMap.get(roll) || {
        roll,
        name: student?.name || roll,
        department: student?.dept || 'Unknown',
        earned: 0,
        spent: 0,
        transactions: 0,
        score: 0
      };
      existing.earned += Number(reward.rewardAmount || reward.educoinAmount || 0);
      studentRewardMap.set(roll, existing);
    });

    const topStudentsLeaderboard = Array.from(studentRewardMap.values())
      .map((student) => ({
        ...student,
        score: Number((student.earned - student.spent * 0.2).toFixed(2))
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);

    const recentActivity = [
      ...currentTransactions.slice(0, 8).map((tx) => ({
        type: 'transaction',
        date: tx.timestamp,
        service: getServiceFromTransaction(tx),
        studentRoll: tx.studentRoll,
        amount: Number(tx.debitAmount || tx.amount || 0),
        message: tx.description || 'Service transaction'
      })),
      ...currentParentDeposits.slice(0, 5).map((row) => ({
        type: 'recharge',
        date: row.timestamp,
        service: 'parent-recharge',
        studentRoll: row.studentRoll,
        amount: Number(row.educoins_added || 0),
        message: row.description || 'Parent recharge'
      })),
      ...currentEventRewards.slice(0, 5).map((row) => ({
        type: 'event-reward',
        date: row.createdAt,
        service: 'event-reward',
        studentRoll: row.studentId,
        amount: Number(row.educoinAmount || 0),
        message: row.eventName || 'Event reward credited'
      }))
    ]
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .slice(0, 12);

    const monthOptions = [
      { value: 1, label: 'January' },
      { value: 2, label: 'February' },
      { value: 3, label: 'March' },
      { value: 4, label: 'April' },
      { value: 5, label: 'May' },
      { value: 6, label: 'June' },
      { value: 7, label: 'July' },
      { value: 8, label: 'August' },
      { value: 9, label: 'September' },
      { value: 10, label: 'October' },
      { value: 11, label: 'November' },
      { value: 12, label: 'December' }
    ];

    const yearOptions = Array.from({ length: 6 }).map((_, idx) => now.getFullYear() - idx);
    const departmentOptions = ['all', ...Array.from(departments).sort()];
    const serviceTypeOptions = ['all', 'canteen', 'library', 'stationery', 'event-reward', 'attendance', 'parent-recharge'];

    const response = {
      success: true,
      filters: {
        selected: { month, year, department, serviceType },
        options: {
          months: monthOptions,
          years: yearOptions,
          departments: departmentOptions,
          serviceTypes: serviceTypeOptions
        }
      },
      summaryCards: {
        totalEduCoinsIssued,
        totalEduCoinsSpent,
        totalActiveStudents: activeStudents,
        totalTransactionsThisMonth: monthTransactionCount,
        totalAttendanceRewardsGiven
      },
      detailedSections,
      charts: {
        monthlyTransactionBar,
        eduCoinUsagePie,
        departmentWiseUsage,
        attendanceImprovementLine,
        topStudentsLeaderboard
      },
      recentActivity,
      pendingRewardsCount
    };

    return res.json(response);
  } catch (err) {
    console.error('Error building analytics dashboard:', err);
    return res.status(500).json({ success: false, message: 'Failed to build analytics dashboard', details: err.message });
  }
});

// POST /api/admin/analytics/send-notification - lightweight notification trigger endpoint
router.post('/analytics/send-notification', async (req, res) => {
  try {
    const pending = await EducoinRequest.countDocuments({ status: 'Pending' });
    const recipients = await Student.countDocuments({ status: 'active' });
    return res.json({
      success: true,
      message: `Notification queued for ${recipients} active students`,
      meta: {
        pendingRewards: pending,
        recipients,
        sentAt: new Date().toISOString()
      }
    });
  } catch (err) {
    console.error('Error sending analytics notification:', err);
    return res.status(500).json({ success: false, message: 'Failed to send notification', details: err.message });
  }
});

// Force cleanup for orphan canteen/stationery/library transactions
router.post('/transactions/cleanup-orphans', async (req, res) => {
  try {
    const cleanup = await cleanupOrphanServiceTransactions({ force: true, minIntervalMs: 0 });
    return res.json({ success: true, cleanup });
  } catch (err) {
    console.error('Error cleaning orphan transactions:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// --- Canteen tamper check and resync ---
// Check canteen amount against blockchain-derived total (sum of creditAmount in transactions created by 'canteen')
router.get('/canteen/:id/check-tamper', async (req, res) => {
  try {
    const { id } = req.params;
    if (!id) return res.status(400).json({ success: false, message: 'Missing canteen ID' });
    
    console.log(`[check-tamper] Checking tamper for canteen: ${id}`);
    
    // Try to find the canteen document using the Canteen model
    let canteenDoc = await Canteen.findOne({ $or: [{ id }, { id: { $regex: `^${id}$`, $options: 'i' } }] }).lean();
    
    if (!canteenDoc) {
      console.log(`[check-tamper] No canteen document found for ${id}, trying raw collection`);
      const coll = mongoose.connection.collection('canteen');
      canteenDoc = await coll.findOne({ $or: [{ id }, { id: { $regex: `^${id}$`, $options: 'i' } }] });
    }
    
    const dbAmount = Number(canteenDoc?.amount_credited || 0);
    console.log(`[check-tamper] DB canteen document found, amount_credited: ${dbAmount}`);

    const txs = await Transaction.find({ createdBy: 'canteen' }).select({ creditAmount: 1 }).lean();
    const chainAmount = (txs || []).reduce((sum, t) => sum + Number(t.creditAmount || 0), 0);
    console.log(`[check-tamper] Found ${txs?.length || 0} transactions, chainAmount: ${chainAmount}`);

    const tampered = Number(dbAmount) !== Number(chainAmount);
    console.log(`[check-tamper] Tampered: ${tampered} (DB: ${dbAmount}, Chain: ${chainAmount})`);
    
    return res.json({ success: true, tampered, dbAmount, chainAmount });
  } catch (err) {
    console.error('check-tamper error:', err.message, err.stack);
    return res.status(500).json({ success: false, message: 'Server error', error: err.message });
  }
});

// Resync canteen DB amount_credited to the authoritative blockchain-derived value
router.post('/canteen/:id/resync', async (req, res) => {
  try {
    const { id } = req.params;
    if (!id) return res.status(400).json({ success: false, message: 'Missing canteen ID' });
    
    console.log(`[resync] Starting resync for canteen: ${id}`);
    
    console.log('[resync] Fetching transactions with createdBy=canteen');
    const txs = await Transaction.find({ createdBy: 'canteen' }).select({ creditAmount: 1 }).lean();
    console.log(`[resync] Found ${txs?.length || 0} transactions`);
    
    const chainAmount = (txs || []).reduce((sum, t) => sum + Number(t.creditAmount || 0), 0);
    console.log(`[resync] Calculated chainAmount: ${chainAmount}`);

    console.log(`[resync] Updating canteen document with id: ${id}`);
    
    // Try using Canteen model first
    let result = await Canteen.updateOne(
      { $or: [{ id }, { id: { $regex: `^${id}$`, $options: 'i' } }] },
      { $set: { id, amount_credited: chainAmount } },
      { upsert: true }
    );
    
    console.log(`[resync] Update result:`, result);
    return res.json({ success: true, chainAmount, result });
  } catch (err) {
    console.error('resync canteen error:', err.message, err.stack);
    return res.status(500).json({ success: false, message: 'Server error', error: err.message });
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
    let attendanceRewards = [];
    
    if (presentRolls.length > 0) {
      // increment coins for all present rolls
      await Student.updateMany({ roll: { $in: presentRolls } }, { $inc: { coins: 1 } });
      // fetch updated balances to return to caller
      updatedBalances = await Student.find({ roll: { $in: presentRolls } }, { _id: 1, roll: 1, name: 1, coins: 1 }).lean();
      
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
      
      // Create blockchain records for each attendance reward
      try {
        for (const balance of updatedBalances) {
          try {
            const blockPayload = {
              studentId: String(balance._id || ''),
              roll: String(balance.roll),
              name: String(balance.name || ''),
              type: 'attendance_reward',
              subject: String(subject || ''),
              attendanceStatus: 'Present',
              rewardAmount: 1
            };
            
            const blk = await blockchain.addBlock({
              studentId: String(balance._id || ''),
              type: 'credit',
              amount: 1,
              payload: blockPayload
            });
            
            // Create AttendanceReward record with blockchain reference
            const reward = new AttendanceReward({
              studentId: balance._id,
              studentRoll: balance.roll,
              studentName: balance.name || '',
              attendanceDate: doc.date,
              subject: subject || '',
              department: department || '',
              semester: semester || '',
              section: section || '',
              startTime: startTime || '',
              endTime: endTime || '',
              rewardAmount: 1,
              attendanceStatus: 'Present',
              wasRewarded: true,
              blockchainTransactionId: blk.transactionId,
              blockchainBlockIndex: blk.createdAt, // using createdAt as proxy for index
              blockchainHash: blk.currentHash,
              studentBalanceAfter: balance.coins,
              markedBy: String(markedBy || ''),
              source: 'attendance'
            });
            
            await reward.save();
            attendanceRewards.push(reward);
            console.log('Recorded attendance reward blockchain transaction for', balance.roll, 'txID=', blk.transactionId);
          } catch (blockchainErr) {
            console.warn('Failed to record blockchain transaction for', balance.roll, ':', blockchainErr && blockchainErr.message ? blockchainErr.message : blockchainErr);
          }
        }
      } catch (rewardErr) {
        console.warn('Failed to create attendance rewards', rewardErr && rewardErr.message ? rewardErr.message : rewardErr);
      }
      
      // emit coin update events for SSE subscribers
      updatedBalances.forEach(b => {
        try { coinEmitter.emit('coinUpdate', { roll: b.roll, coins: b.coins }); } catch (e) { /* ignore emitter errors */ }
      });
    }

    res.json({ success: true, attendanceId: doc._id, attendance: doc, updatedBalances, attendanceRewards });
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

// GET /api/admin/attendance/rewards - Get attendance reward history for a student
router.get('/attendance/rewards', async (req, res) => {
  try {
    const { roll, limit = 200 } = req.query;
    if (!roll) return res.status(400).json({ success: false, message: 'Missing roll query param' });
    
    const queryLimit = Math.min(1000, Math.max(1, parseInt(limit)));
    const rewards = await AttendanceReward.find(
      { studentRoll: String(roll), wasRewarded: true },
      { studentId: 0, meta: 0 } // exclude sensitive fields
    )
      .sort({ attendanceDate: -1 })
      .limit(queryLimit)
      .lean();
    
    // Calculate statistics
    const stats = {
      totalRewards: rewards.length,
      totalEduCoinsEarned: rewards.reduce((sum, r) => sum + (r.rewardAmount || 0), 0),
      rewardsBySubject: {},
      recentRewards: rewards.slice(0, 5)
    };
    
    // Group by subject
    rewards.forEach(r => {
      const subj = r.subject || 'Unknown';
      stats.rewardsBySubject[subj] = (stats.rewardsBySubject[subj] || 0) + 1;
    });
    
    res.json({ success: true, rewards, stats });
  } catch (err) {
    console.error('Error fetching attendance rewards:', err);
    res.status(500).json({ success: false, message: 'Server error', details: err.message });
  }
});

// GET /api/admin/attendance/rewards/blockchain/:txId - Verify a specific attendance reward on blockchain
router.get('/attendance/rewards/blockchain/:txId', async (req, res) => {
  try {
    const { txId } = req.params;
    
    // Find the reward record
    const reward = await AttendanceReward.findOne({ blockchainTransactionId: txId }).lean();
    if (!reward) return res.status(404).json({ success: false, message: 'Reward not found' });
    
    // Fetch blockchain to verify
    const chain = await blockchain.getChain();
    const block = chain.find(b => b.transactionId === txId);
    
    if (!block) {
      return res.json({
        success: true,
        verified: false,
        message: 'Transaction not found on blockchain',
        reward
      });
    }
    
    // Verify the block
    const validation = await blockchain.verifyChain();
    const isBlockValid = validation.status === 'valid';
    
    res.json({
      success: true,
      verified: isBlockValid,
      reward,
      blockchainRecord: {
        transactionId: block.transactionId,
        studentId: block.studentId,
        amount: block.amount,
        timestamp: block.timestamp,
        type: block.type,
        currentHash: block.currentHash,
        previousHash: block.previousHash,
        payload: block.payload
      },
      chainStatus: validation.status
    });
  } catch (err) {
    console.error('Error verifying blockchain transaction:', err);
    res.status(500).json({ success: false, message: 'Server error', details: err.message });
  }
});

// ============================================
// CANTEEN BLOCKCHAIN TRANSACTION SYSTEM
// ============================================

// POST /api/admin/canteen/purchase - Process canteen purchase with blockchain
router.post('/canteen/purchase', async (req, res) => {
  try {
    const { studentId, studentRoll, items, totalAmount, canteenId = 'canteen_main' } = req.body;
    
    if (!studentId || !studentRoll) {
      return res.status(400).json({ success: false, message: 'Missing student identification' });
    }
    
    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: 'Missing items in purchase' });
    }
    
    if (!totalAmount || totalAmount <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid total amount' });
    }
    
    // Find student
    const student = await Student.findOne({ 
      $or: [
        { _id: mongoose.Types.ObjectId.isValid(studentId) ? studentId : null },
        { roll: studentRoll }
      ]
    });
    
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found' });
    }
    
    // Check if student has sufficient balance
    if (student.coins < totalAmount) {
      return res.status(400).json({ 
        success: false, 
        message: 'Insufficient EduCoin balance',
        currentBalance: student.coins,
        required: totalAmount,
        shortfall: totalAmount - student.coins
      });
    }
    
    // Find or create canteen wallet
    let canteen = await Canteen.findOne({ id: canteenId });
    if (!canteen) {
      canteen = new Canteen({
        id: canteenId,
        name: 'College Canteen',
        walletBalance: 0,
        totalTransactions: 0,
        totalEduCoinsReceived: 0
      });
      await canteen.save();
    }
    
    // Generate unique transaction ID
    const txID = `canteen_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;
    
    // Calculate balances before transaction
    const studentBalanceBefore = student.coins;
    const canteenBalanceBefore = canteen.walletBalance;
    
    // Update student wallet (debit)
    student.coins -= totalAmount;
    const studentBalanceAfter = student.coins;
    
    // Update canteen wallet (credit)
    canteen.walletBalance += totalAmount;
    canteen.totalTransactions += 1;
    canteen.totalEduCoinsReceived += totalAmount;
    canteen.lastTransactionAt = new Date();
    const canteenBalanceAfter = canteen.walletBalance;
    
    // Save updated balances
    await student.save();
    await canteen.save();
    
    // Create blockchain transaction record
    const blockchainPayload = {
      txID,
      studentId: String(student._id),
      studentRoll: student.roll,
      studentName: student.name,
      canteenId: canteen.id,
      canteenName: canteen.name,
      items: items.map(item => ({
        itemName: item.itemName || item.name,
        quantity: item.quantity || 1,
        price: item.price || 0
      })),
      totalAmount,
      debitAmount: totalAmount,
      creditAmount: totalAmount,
      type: 'canteen_purchase',
      transactionType: 'debit_credit',
      studentBalanceBefore,
      studentBalanceAfter,
      canteenBalanceBefore,
      canteenBalanceAfter,
      status: 'completed',
      timestamp: new Date().toISOString()
    };
    
    // Add to blockchain
    let blockchainBlock = null;
    try {
      blockchainBlock = await blockchain.addBlock({
        studentId: String(student._id),
        type: 'debit',
        amount: totalAmount,
        payload: blockchainPayload
      });
      console.log('Canteen purchase recorded on blockchain:', blockchainBlock.transactionId);
    } catch (blockchainErr) {
      console.error('Failed to record on blockchain:', blockchainErr);
      // Continue even if blockchain fails - transaction is in database
    }
    
    // Create Transaction record in database
    const transaction = new Transaction({
      txID,
      studentId: student._id,
      studentRoll: student.roll,
      items: items.map(item => ({
        itemName: item.itemName || item.name,
        quantity: item.quantity || 1,
        price: item.price || 0
      })),
      amount: totalAmount,
      debitAmount: totalAmount,
      creditAmount: totalAmount,
      studentBalanceAfter,
      canteenBalanceAfter,
      description: `Canteen purchase: ${items.map(i => i.itemName || i.name).join(', ')}`,
      timestamp: new Date(),
      status: 'completed',
      createdBy: 'canteen',
      meta: {
        canteenId: canteen.id,
        canteenName: canteen.name,
        blockchainTransactionId: blockchainBlock ? blockchainBlock.transactionId : null,
        blockchainHash: blockchainBlock ? blockchainBlock.currentHash : null
      }
    });
    
    await transaction.save();
    
    // Emit SSE event for real-time coin update
    try {
      coinEmitter.emit('coinUpdate', { 
        roll: student.roll, 
        coins: student.coins,
        type: 'canteen_purchase',
        amount: -totalAmount
      });
    } catch (e) {
      console.warn('Failed to emit coin update event:', e);
    }
    
    res.json({
      success: true,
      message: 'Purchase completed successfully',
      transaction: {
        txID,
        items,
        totalAmount,
        studentBalanceBefore,
        studentBalanceAfter,
        canteenBalanceAfter,
        timestamp: transaction.timestamp,
        blockchainTransactionId: blockchainBlock ? blockchainBlock.transactionId : null,
        status: 'completed'
      },
      student: {
        id: student._id,
        roll: student.roll,
        name: student.name,
        coinsRemaining: student.coins
      },
      canteen: {
        id: canteen.id,
        name: canteen.name,
        walletBalance: canteen.walletBalance,
        totalTransactions: canteen.totalTransactions
      }
    });
    
  } catch (err) {
    console.error('Error processing canteen purchase:', err);
    res.status(500).json({ 
      success: false, 
      message: 'Server error processing purchase', 
      details: err.message 
    });
  }
});

// GET /api/admin/canteen/wallet/:id - Get canteen wallet details
router.get('/canteen/wallet/:id', async (req, res) => {
  try {
    await cleanupOrphanServiceTransactions();

    const { id } = req.params;
    
    let canteen = await Canteen.findOne({ id });
    if (!canteen) {
      // Create default canteen if not exists
      canteen = new Canteen({
        id,
        name: 'College Canteen',
        walletBalance: 0,
        totalTransactions: 0,
        totalEduCoinsReceived: 0
      });
      await canteen.save();
    }
    
    // Get recent transactions
    const recentTransactionsRaw = await Transaction.find({ 
      createdBy: 'canteen',
      'meta.canteenId': id
    })
      .sort({ timestamp: -1 })
      .limit(20)
      .lean();

    const recentTransactions = await filterTransactionsForExistingStudents(recentTransactionsRaw);
    
    res.json({
      success: true,
      canteen: {
        id: canteen.id,
        name: canteen.name,
        walletBalance: canteen.walletBalance,
        totalTransactions: canteen.totalTransactions,
        totalEduCoinsReceived: canteen.totalEduCoinsReceived,
        lastTransactionAt: canteen.lastTransactionAt,
        operatingStatus: canteen.operatingStatus
      },
      recentTransactions
    });
    
  } catch (err) {
    console.error('Error fetching canteen wallet:', err);
    res.status(500).json({ success: false, message: 'Server error', details: err.message });
  }
});

// GET /api/admin/canteen/transactions - Get all canteen transactions
router.get('/canteen/transactions', async (req, res) => {
  try {
    await cleanupOrphanServiceTransactions();

    const { limit = 100, canteenId = 'canteen_main' } = req.query;
    
    const transactionsRaw = await Transaction.find({ 
      createdBy: 'canteen',
      'meta.canteenId': canteenId
    })
      .sort({ timestamp: -1 })
      .limit(parseInt(limit))
      .lean();

    const transactions = await filterTransactionsForExistingStudents(transactionsRaw);
    
    // Calculate statistics
    const stats = {
      totalTransactions: transactions.length,
      totalEduCoinsReceived: transactions.reduce((sum, tx) => sum + (tx.creditAmount || 0), 0),
      totalItemsSold: transactions.reduce((sum, tx) => {
        return sum + (tx.items || []).reduce((itemSum, item) => itemSum + (item.quantity || 0), 0);
      }, 0)
    };
    
    res.json({
      success: true,
      transactions,
      stats
    });
    
  } catch (err) {
    console.error('Error fetching canteen transactions:', err);
    res.status(500).json({ success: false, message: 'Server error', details: err.message });
  }
});

// GET /api/admin/student/:id/canteen/summary - Get student's canteen purchase summary
router.get('/student/:id/canteen/summary', async (req, res) => {
  try {
    const { id } = req.params;
    
    // Find student
    const student = await Student.findOne({
      $or: [
        { _id: mongoose.Types.ObjectId.isValid(id) ? id : null },
        { roll: id }
      ]
    }).lean();
    
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found' });
    }
    
    // Get all canteen transactions for this student
    const transactions = await Transaction.find({
      studentRoll: student.roll,
      createdBy: 'canteen'
    })
      .sort({ timestamp: -1 })
      .lean();
    
    // Calculate summary
    const summary = {
      totalTransactions: transactions.length,
      totalSpent: transactions.reduce((sum, tx) => sum + (tx.debitAmount || 0), 0),
      averageTransaction: transactions.length > 0 
        ? (transactions.reduce((sum, tx) => sum + (tx.debitAmount || 0), 0) / transactions.length).toFixed(2)
        : 0,
      recentTransactions: transactions.slice(0, 10)
    };
    
    res.json({
      success: true,
      student: {
        id: student._id,
        roll: student.roll,
        name: student.name,
        currentBalance: student.coins
      },
      canteenSummary: summary
    });
    
  } catch (err) {
    console.error('Error fetching student canteen summary:', err);
    res.status(500).json({ success: false, message: 'Server error', details: err.message });
  }
});

// Parent login: POST /api/admin/parent/login
// Login using student name and roll number
router.post('/parent/login', async (req, res) => {
  try {
    const { studentName, studentRoll } = req.body;
    console.log('Parent login attempt:', { studentName, studentRoll });
    
    if (!studentName || !studentRoll) {
      return res.status(400).json({ success: false, message: 'Please enter Student Name and Roll Number' });
    }
    
    // Find student by name and roll
    const student = await Student.findOne({ 
      name: { $regex: studentName, $options: 'i' }, 
      roll: studentRoll 
    });
    
    if (!student) {
      return res.json({ success: false, message: 'Student not found. Please verify name and roll number.' });
    }
    
    // Check if parent details exist
    if (!student.parentName) {
      return res.json({ success: false, message: 'No parent information found for this student' });
    }
    
    // Return parent info from student record
    const parent = {
      _id: student._id,
      parentName: student.parentName,
      parentEmail: student.parentEmail,
      parentPhone: student.parentPhone,
      studentId: student._id,
      studentName: student.name,
      studentRoll: student.roll
    };
    
    res.json({ success: true, parent, student });
  } catch (err) {
    console.error('Parent login error:', err);
    res.status(500).json({ success: false, message: 'Server error', details: err.message });
  }
});

// Get parent details: GET /api/admin/parent/:parentId
router.get('/parent/:parentId', async (req, res) => {
  try {
    const { parentId } = req.params;
    console.log('Fetching parent details:', parentId);
    
    const coll = mongoose.connection.collection('parents');
    const parent = await coll.findOne({ 
      $or: [{ parentId }, { _id: mongoose.Types.ObjectId.isValid(parentId) ? parentId : null }] 
    });
    
    if (!parent) return res.json({ success: false, message: 'Parent not found' });
    
    // Omit password from response
    const p = { ...parent };
    delete p.password;
    res.json({ success: true, parent: p });
  } catch (err) {
    console.error('Error fetching parent details:', err);
    res.status(500).json({ success: false, message: 'Server error', details: err.message });
  }
});

// Get parent details by student ID: GET /api/admin/parent/student/:studentId
router.get('/parent/student/:studentId', async (req, res) => {
  try {
    const { studentId } = req.params;
    console.log('Fetching parent details for student:', studentId);
    
    let query = { studentId };
    
    // Try to convert to ObjectId if it looks like one
    if (mongoose.Types.ObjectId.isValid(studentId)) {
      query = { $or: [{ studentId: studentId }, { studentId: mongoose.Types.ObjectId(studentId) }] };
    }
    
    const parent = await Parent.findOne(query);
    
    if (!parent) {
      return res.json({ success: false, message: 'No parent record found for this student' });
    }
    
    res.json({ success: true, parent });
  } catch (err) {
    console.error('Error fetching parent details by student ID:', err);
    res.status(500).json({ success: false, message: 'Server error', details: err.message });
  }
});

// Get all parents: GET /api/admin/parents
router.get('/parents', async (req, res) => {
  try {
    const parents = await Parent.find().populate('studentId', 'name roll email');
    res.json({ success: true, parents });
  } catch (err) {
    console.error('Error fetching parents:', err);
    res.status(500).json({ success: false, message: 'Server error', details: err.message });
  }
});

export default router;

