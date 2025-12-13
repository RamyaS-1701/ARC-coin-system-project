import express from 'express';
import blockchain from '../lib/blockchain.js';

const router = express.Router();

// GET /api/blockchain/transactions - returns full chain for auditing (dev/admin use)
router.get('/transactions', async (req, res) => {
  try {
    const isAdmin = String(req.headers['x-admin'] || '') === '1';
    // In production only admins may fetch the full chain; allow filtered queries for student roll/id in non-admin cases
    const { studentId, roll } = req.query || {};
    if (process.env.NODE_ENV === 'production' && !isAdmin && !studentId && !roll) return res.status(403).json({ success: false, message: 'Forbidden' });

    let chain = await blockchain.getChain();

    // Filter chain server-side when studentId or roll provided
    if (studentId || roll) {
      const s = String(studentId || '').trim();
      const r = String(roll || '').trim();
      chain = (chain || []).filter(b => {
        try {
          // match by stored studentId
          if (s && b.studentId && String(b.studentId) === s) return true;
          // match by payload.studentId or payload.roll
          if (b.payload) {
            try { if (s && String(b.payload.studentId || '') === s) return true; } catch (e) {}
            try { if (r && String(b.payload.roll || '') === r) return true; } catch (e) {}
            try { if (r && String(b.payload.studentId || '') === r) return true; } catch (e) {}
          }
          // match by top-level teacherId when roll provided? not relevant
          return false;
        } catch (e) { return false; }
      });
    }

    return res.json({ success: true, length: chain.length, chain });
  } catch (err) {
    console.error('Error fetching blockchain transactions', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// GET /api/blockchain/validate - validate chain integrity
router.get('/validate', async (req, res) => {
  try {
    const result = await blockchain.validateChain();
    return res.json({ success: true, result });
  } catch (err) {
    console.error('Error validating blockchain', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

export default router;
