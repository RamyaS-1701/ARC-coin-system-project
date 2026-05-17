import express from 'express';
import mongoose from 'mongoose';
import Parent from '../models/Parent.js';
import Student from '../models/Student.js';
import AttendanceReward from '../models/AttendanceReward.js';

const router = express.Router();

function escapeForRegex(s) {
  return String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeIdentity(value) {
  return String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function toPositiveNumber(value) {
  const n = Number(value || 0);
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}

// POST /api/parent/login
// Body: { name, email }
router.post('/login', async (req, res) => {
  try {
    const { name, email } = req.body || {};
    console.log('[POST /api/parent/login] attempt', { name: String(name || '').slice(0,40), email: String(email || '').slice(0,60) });
    if (!name || !email) return res.status(400).json({ success: false, message: 'Please provide Parent Name and Email' });

    const trimmedName = String(name).trim();
    const trimmedEmail = String(email).trim();
    const normalizedName = normalizeIdentity(trimmedName);
    const normalizedEmail = normalizeIdentity(trimmedEmail);

    // basic email validation
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRe.test(trimmedEmail)) return res.status(400).json({ success: false, message: 'Invalid email format' });

    // Find likely candidates first, then normalize and exact-compare in JS.
    // This handles legacy records that may contain accidental extra spaces.
    const emailRegexLoose = new RegExp(escapeForRegex(trimmedEmail), 'i');
    const nameRegexLoose = new RegExp(escapeForRegex(trimmedName), 'i');

    const parentCandidates = await Parent.find({
      email: emailRegexLoose,
      name: nameRegexLoose
    }).lean();

    let parents = (parentCandidates || []).filter((p) => (
      normalizeIdentity(p?.email) === normalizedEmail
      && normalizeIdentity(p?.name) === normalizedName
    ));
    console.log('[POST /api/parent/login] Parent docs matched:', (parents || []).length);

    // Fallback: if no Parent document found, try matching Student records' parent fields
    let studentIds = [];
    if (!parents || parents.length === 0) {
      console.log('[POST /api/parent/login] no Parent doc match, falling back to Student.parent fields');
      // Require both parentName and parentEmail to match on the same Student document (case-insensitive exact)
      const studentCandidates = await Student.find({
        parentEmail: emailRegexLoose,
        parentName: nameRegexLoose
      }).select('_id name roll dept section coins wallet_balance attendanceCount totalCoinsEarned totalCoinsSpent imageUrl email parentName parentEmail parentPhone').lean();

      const studentMatches = (studentCandidates || []).filter((s) => (
        normalizeIdentity(s?.parentEmail) === normalizedEmail
        && normalizeIdentity(s?.parentName) === normalizedName
      ));

      console.log('[POST /api/parent/login] Student docs matched:', (studentMatches || []).length);

      if (!studentMatches || studentMatches.length === 0) {
        return res.status(401).json({ success: false, message: 'Invalid parent credentials' });
      }

      // synthesize a parent response from provided credentials
      const synthesizedParent = {
        name: trimmedName,
        email: trimmedEmail,
        phone: '',
        synthesized: true
      };

      // compute rewards for matched students
      const studentsWithRewards = await Promise.all(studentMatches.map(async (s) => {
        try {
          const rewards = await AttendanceReward.find({ studentRoll: s.roll, wasRewarded: true })
            .sort({ attendanceDate: -1 })
            .limit(20)
            .lean();
          const stats = {
            totalRewards: rewards.length,
            totalEduCoinsEarned: rewards.reduce((sum, r) => sum + (r.rewardAmount || 0), 0)
          };
          return { ...s, rewards, rewardStats: stats };
        } catch (e) {
          return { ...s, rewards: [], rewardStats: { totalRewards: 0, totalEduCoinsEarned: 0 } };
        }
      }));

      return res.json({ success: true, parent: synthesizedParent, students: studentsWithRewards });
    } else {
      // Collect unique studentIds referenced by parent records
      studentIds = [...new Set(parents.map(p => String(p.studentId)).filter(Boolean))];
    }

    // Fetch student records
    const students = await Student.find({ _id: { $in: studentIds } })
      .select('name roll dept section coins wallet_balance attendanceCount totalCoinsEarned totalCoinsSpent imageUrl email')
      .lean();

    // Optionally fetch attendance rewards summary for each student (best-effort)
    const studentsWithRewards = await Promise.all(students.map(async (s) => {
      try {
        const rewards = await AttendanceReward.find({ studentRoll: s.roll, wasRewarded: true })
          .sort({ attendanceDate: -1 })
          .limit(20)
          .lean();
        const stats = {
          totalRewards: rewards.length,
          totalEduCoinsEarned: rewards.reduce((sum, r) => sum + (r.rewardAmount || 0), 0)
        };
        return { ...s, rewards, rewardStats: stats };
      } catch (e) {
        return { ...s, rewards: [], rewardStats: { totalRewards: 0, totalEduCoinsEarned: 0 } };
      }
    }));

    // Respond with parent info and linked students
    const safeParent = { ...parents[0] };
    delete safeParent.__v;
    res.json({ success: true, parent: safeParent, students: studentsWithRewards });
  } catch (err) {
    console.error('Parent login error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// GET /api/parent/spending-limits/:studentId
router.get('/spending-limits/:studentId', async (req, res) => {
  try {
    const { studentId } = req.params;
    if (!studentId) return res.status(400).json({ success: false, message: 'studentId is required' });

    const coll = mongoose.connection.collection('parent_spending_limits');
    const doc = await coll.findOne({ studentId: String(studentId) });

    if (!doc) {
      return res.json({
        success: true,
        limits: {
          enabled: true,
          dailyLimit: 100,
          categoryLimits: { canteen: 50, stationary: 0, library: 0 }
        }
      });
    }

    return res.json({
      success: true,
      limits: {
        enabled: doc.enabled !== false,
        dailyLimit: toPositiveNumber(doc.dailyLimit),
        categoryLimits: {
          canteen: toPositiveNumber(doc.categoryLimits?.canteen),
          stationary: toPositiveNumber(doc.categoryLimits?.stationary),
          library: toPositiveNumber(doc.categoryLimits?.library)
        }
      }
    });
  } catch (err) {
    console.error('Error fetching parent spending limits:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// PUT /api/parent/spending-limits/:studentId
router.put('/spending-limits/:studentId', async (req, res) => {
  try {
    const { studentId } = req.params;
    if (!studentId) return res.status(400).json({ success: false, message: 'studentId is required' });

    const body = req.body || {};
    const payload = {
      studentId: String(studentId),
      enabled: body.enabled !== false,
      dailyLimit: toPositiveNumber(body.dailyLimit),
      categoryLimits: {
        canteen: toPositiveNumber(body.categoryLimits?.canteen),
        stationary: toPositiveNumber(body.categoryLimits?.stationary),
        library: toPositiveNumber(body.categoryLimits?.library)
      },
      updatedAt: new Date()
    };

    const coll = mongoose.connection.collection('parent_spending_limits');
    await coll.updateOne(
      { studentId: String(studentId) },
      { $set: payload, $setOnInsert: { createdAt: new Date() } },
      { upsert: true }
    );

    return res.json({ success: true, limits: payload });
  } catch (err) {
    console.error('Error saving parent spending limits:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

export default router;
