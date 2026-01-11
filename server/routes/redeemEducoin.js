
import express from 'express';
import EducoinRedemption from '../models/EducoinRedemption.js';

const router = express.Router();

// POST /api/redeem-educoin
router.post('/', async (req, res) => {
  try {
    const { studentId, service } = req.body;
    if (!studentId || !service) {
      console.log('Missing studentId or service', { studentId, service });
      return res.status(400).json({ success: false, message: 'Missing studentId or service' });
    }
    // Only enforce for canteen and stationery
    if (!['canteen', 'stationery'].includes(service)) {
      console.log('Invalid service type', { service });
      return res.status(400).json({ success: false, message: 'Invalid service type' });
    }

    // Calculate start and end of current week (Monday to Saturday)
    const now = new Date();
    const day = now.getDay(); // 0 (Sun) - 6 (Sat)
    
    // Calculate days to Monday (accounting for Sunday = 0)
    let daysToMonday;
    if (day === 0) {
      daysToMonday = -6; // Sunday -> go back 6 days to previous Monday
    } else if (day === 1) {
      daysToMonday = 0; // Already Monday
    } else {
      daysToMonday = 1 - day; // Other days of week
    }
    
    const startOfWeek = new Date(now);
    startOfWeek.setHours(0, 0, 0, 0);
    startOfWeek.setDate(now.getDate() + daysToMonday);
    
    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(startOfWeek.getDate() + 5); // Monday + 5 days = Saturday
    endOfWeek.setHours(23, 59, 59, 999);

    // Count scans for this student during this week (only for the same service)
    const query = {
      studentId,
      service,
      redeemedAt: { $gte: startOfWeek, $lte: endOfWeek }
    };
    const count = await EducoinRedemption.countDocuments(query);
    console.log(`[redeemEducoin] Student: ${studentId}, Service: ${service}`);
    console.log(`[redeemEducoin] Week: ${startOfWeek.toLocaleDateString()} to ${endOfWeek.toLocaleDateString()}`);
    console.log(`[redeemEducoin] Current scan count: ${count}`);
    console.log(`[redeemEducoin] Query:`, query);
    
    // Allow exactly 2 scans: 0→1st scan, 1→2nd scan. Block on 3rd (count would be 2)
    if (count >= 2) {
      console.log(`[redeemEducoin] ❌ BLOCKED: Weekly limit reached (${count}/2) for ${studentId}`);
      return res.status(403).json({ 
        success: false, 
        message: 'Limit exceeded – weekly stationery scan limit reached. Please try again next week.' 
      });
    }
    
    // Create the redemption record
    const redemption = await EducoinRedemption.create({ 
      studentId, 
      service,
      redeemedAt: new Date()
    });
    console.log(`[redeemEducoin] ✅ ALLOWED: New scan recorded (${count + 1}/2) for ${studentId}`, { id: redemption._id });
    return res.json({ success: true, message: 'Scan recorded successfully.' });
  } catch (err) {
    console.error('[redeemEducoin] Error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

export default router;
