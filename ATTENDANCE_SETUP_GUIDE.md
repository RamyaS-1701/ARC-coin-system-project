# Attendance Blockchain System - Setup & Integration Guide

## Quick Start

### Prerequisites

- Node.js + Express backend running
- MongoDB connected
- React frontend with student dashboard
- Existing blockchain system (`server/lib/blockchain.js`)

---

## What Was Added

### 1. New Model

**File**: `server/models/AttendanceReward.js`

- Stores attendance reward transactions with blockchain references
- Tracks student, subject, date, blockchain transaction ID
- Provides indexes for fast historical queries

### 2. Enhanced Backend

**File**: `server/routes/admin.js`

- Updated `POST /api/admin/attendance` to record blockchain transactions
- Added `GET /api/admin/attendance/rewards` - fetch reward history
- Added `GET /api/admin/attendance/rewards/blockchain/:txId` - verify rewards

### 3. Enhanced Frontend

**File**: `src/student/HomePage.jsx`

- New state hooks: `attendanceRewards`, `rewardsLoading`, `rewardsStats`
- New effect: Fetches attendance rewards every 30 seconds
- New section: "Attendance Reward History" with stats + recent rewards

---

## How It Works

### Teacher Marks Attendance

```
Teacher submits attendance form
  ↓
POST /api/admin/attendance
  ↓
For each present student:
  - Increment coins (+1)
  - Create blockchain block with reward payload
  - Create AttendanceReward record with blockchain reference
  - Emit SSE coin update
```

### Student Sees Rewards

```
Student dashboard loads
  ↓
GET /api/admin/attendance/rewards?roll=STUDENT_ROLL
  ↓
Dashboard shows:
  - Total rewards earned
  - Total EduCoins from attendance
  - Breakdown by subject
  - Recent 10 rewards with dates
```

### Verification

```
Student can verify any reward:
  ↓
GET /api/admin/attendance/rewards/blockchain/:txId
  ↓
Shows:
  - Blockchain block record
  - Hash verification status
  - Chain integrity status
  - Immutable proof of reward
```

---

## Testing the System

### 1. Mark Attendance with Present Students

```bash
curl -X POST http://localhost:5000/api/admin/attendance \
  -H "Content-Type: application/json" \
  -d '{
    "date": "2025-12-12T10:00:00Z",
    "department": "CSE",
    "semester": "5",
    "section": "A",
    "subject": "Data Structures",
    "startTime": "10:00",
    "endTime": "11:30",
    "markedBy": "teacher_001",
    "attendanceList": [
      {"roll": "STU001", "name": "John Doe", "email": "john@college.edu", "status": "Present"},
      {"roll": "STU002", "name": "Jane Smith", "email": "jane@college.edu", "status": "Absent"},
      {"roll": "STU003", "name": "Bob Johnson", "email": "bob@college.edu", "status": "Present"}
    ]
  }'
```

**Expected Response**:

```json
{
  "success": true,
  "attendanceId": "507f1f77bcf86cd799439011",
  "attendance": {...},
  "updatedBalances": [
    {"roll": "STU001", "coins": 51},
    {"roll": "STU003", "coins": 52}
  ],
  "attendanceRewards": [
    {
      "studentRoll": "STU001",
      "blockchainTransactionId": "abc123xyz...",
      "blockchainHash": "sha256hash...",
      "wasRewarded": true,
      "rewardAmount": 1
    },
    ...
  ]
}
```

### 2. Fetch Student's Attendance Rewards

```bash
curl http://localhost:5000/api/admin/attendance/rewards?roll=STU001&limit=50
```

**Expected Response**:

```json
{
  "success": true,
  "rewards": [
    {
      "studentRoll": "STU001",
      "subject": "Data Structures",
      "attendanceDate": "2025-12-12T10:00:00Z",
      "rewardAmount": 1,
      "attendanceStatus": "Present",
      "blockchainTransactionId": "abc123xyz...",
      "blockchainHash": "sha256hash...",
      "studentBalanceAfter": 51,
      "recordedAt": "2025-12-12T10:05:30Z"
    }
  ],
  "stats": {
    "totalRewards": 12,
    "totalEduCoinsEarned": 12,
    "rewardsBySubject": {
      "Data Structures": 8,
      "Database Systems": 4
    },
    "recentRewards": [...]
  }
}
```

### 3. Verify a Specific Reward on Blockchain

```bash
curl http://localhost:5000/api/admin/attendance/rewards/blockchain/abc123xyz
```

**Expected Response**:

```json
{
  "success": true,
  "verified": true,
  "reward": {
    "studentRoll": "STU001",
    "subject": "Data Structures",
    "blockchainHash": "sha256hash...",
    "wasRewarded": true
  },
  "blockchainRecord": {
    "transactionId": "abc123xyz",
    "studentId": "507f1f77bcf86cd799439012",
    "amount": 1,
    "type": "credit",
    "timestamp": "2025-12-12T10:05:30Z",
    "currentHash": "sha256hash...",
    "payload": {
      "type": "attendance_reward",
      "subject": "Data Structures",
      "attendanceStatus": "Present"
    }
  },
  "chainStatus": "valid"
}
```

---

## Verification Points

### 1. Database Level

```javascript
// Check AttendanceReward was created
db.attendancerewards.findOne({ blockchainTransactionId: "abc123xyz" });

// Should show:
// - studentRoll, subject, attendanceDate
// - blockchainTransactionId, blockchainHash
// - wasRewarded: true
// - studentBalanceAfter: incremented by 1
```

### 2. Blockchain Level

```javascript
// Verify block exists and is valid
GET /api/blockchain/transactions?roll=STU001
// Should show attendance_reward type blocks

GET /api/blockchain/validate
// Should show: { valid: true, length: X }
```

### 3. Student Balance

```javascript
// Verify coin increment
db.studentdetails.findOne({ roll: "STU001" });
// coins field should match studentBalanceAfter in AttendanceReward
```

---

## Dashboard Features

### Statistics Cards

- **Total Attendance Rewards**: Count of sessions marked present
- **EduCoins Earned**: Sum of rewards from attendance

### Recent Rewards List

- Shows 10 most recent attendance rewards
- For each reward displays:
  - Subject name (clickable)
  - Date in readable format
  - Time slot (start - end)
  - Status: ✓ Present
  - EduCoins awarded: +1 ED
  - Blockchain verification status

### Auto-Refresh

- Polls every 30 seconds
- Updates statistics and rewards list
- Integrates with existing SSE coin updates

---

## Data Model Relationships

```
Attendance (original class record)
  ├─ date, subject, department, semester
  ├─ attendanceList[{ roll, name, status: "Present"/"Absent" }]
  └─ markedBy (teacher)

     ↓ (for each Present student)

AttendanceReward (processed reward)
  ├─ studentRoll, subject, attendanceDate
  ├─ wasRewarded: true, rewardAmount: 1
  ├─ blockchainTransactionId ────┐
  ├─ blockchainHash             │
  └─ studentBalanceAfter        │
                                 │
                        Blockchain Block
                        ├─ transactionId
                        ├─ amount: 1
                        ├─ type: 'credit'
                        ├─ currentHash
                        ├─ previousHash (chain)
                        └─ payload: { type: 'attendance_reward', ... }
                                 │
                        Referenced by Transaction
                        └─ legacy tracking (optional)
```

---

## Workflow Summary

### For Teachers

1. Select date, subject, section
2. Mark attendance (Present/Absent)
3. Submit
4. System automatically:
   - Saves attendance record
   - Rewards present students (+1 coin)
   - Records blockchain blocks
   - Broadcasts coin updates via SSE

### For Students

1. View dashboard → "Attendance Reward History" section
2. See total rewards and EduCoins earned
3. View recent 10 rewards with dates and subjects
4. Click on a reward to verify it on blockchain
5. Confirm immutability via blockchain hash

### For Admins

1. Monitor attendance reward system
2. Verify blockchain integrity: `GET /api/blockchain/validate`
3. Audit specific rewards: `GET /api/admin/attendance/rewards/blockchain/:txId`
4. Track per-student reward history
5. Generate reports by subject/date

---

## Configuration

### Reward Amount (Customizable)

Currently: **+1 EduCoin per present session**

To change, modify in `server/routes/admin.js`:

```javascript
rewardAmount: 1; // Change this value
```

### Polling Interval (Frontend)

Currently: **30 seconds**

To change, modify in `src/student/HomePage.jsx`:

```javascript
const tid = setInterval(fetchAttendanceRewards, 30000); // Change interval (ms)
```

### Limit on API Responses

Currently: **200 rewards per request** (configurable)

API accepts `?limit=` parameter:

```
GET /api/admin/attendance/rewards?roll=STU001&limit=100
```

---

## Error Handling

### Common Issues

#### 1. Blockchain Block Creation Fails

- **Cause**: Blockchain quarantine flag set
- **Check**: `server/flags/quarantine.json`
- **Solution**: Remove quarantine or reset ledger

#### 2. AttendanceReward Not Created

- **Cause**: Transaction already exists with same ID
- **Check**: Database unique constraint on `blockchainTransactionId`
- **Solution**: Verify duplicate attendance not submitted twice

#### 3. Rewards Not Appearing in Dashboard

- **Cause**: Frontend caching or API timeout
- **Solution**:
  - Clear browser cache
  - Check network tab for API calls
  - Verify `roll` parameter in URL

---

## Monitoring & Maintenance

### Health Checks

```bash
# Check blockchain integrity
curl http://localhost:5000/api/blockchain/validate

# Check if SSE coin updates working
# (Open browser DevTools → Network → EventSource)

# Verify attendance reward endpoints
curl http://localhost:5000/api/admin/attendance/rewards?roll=STU001&limit=5
```

### Performance Tips

1. Use index on `studentRoll` for fast reward queries
2. Limit daily syncs to off-peak hours
3. Archive old rewards (> 1 year) periodically
4. Monitor blockchain size (may grow large over time)

---

## Troubleshooting

### Student Not Receiving Coins

```javascript
// Check 1: Was attendance marked Present?
db.attendance.findOne({ date: ISODate("2025-12-12") })
  → look for status: "Present" in attendanceList

// Check 2: Was coins incremented?
db.studentdetails.findOne({ roll: "STU001" })
  → verify coins field increased

// Check 3: Was blockchain block created?
GET /api/blockchain/transactions?roll=STU001
  → should show attendance_reward type blocks
```

### Blockchain Record Missing

```javascript
// Check blockchain chain integrity
GET / api / blockchain / validate;
// If valid: false, there's a tampering issue

// Check specific block
db.blocks.findOne({ transactionId: "abc123xyz" });
// Should exist with valid hash
```

### Dashboard Not Updating

```javascript
// Check API response
GET /api/admin/attendance/rewards?roll=STU001

// Check browser console for errors
// Check if student roll is correct
// Verify SSE connection in DevTools Network tab
```

---

## Future Enhancements

Consider implementing:

1. **Bonus Multipliers**: Extra rewards for perfect attendance
2. **Subject Weighting**: Different reward amounts by subject
3. **Penalty System**: Negative points for absences
4. **Blockchain Export**: Download attendance certificate
5. **Comparative Analytics**: Class/department comparisons
6. **Mobile App**: Native mobile attendance view

---

## Files Changed/Added

### New Files

- `server/models/AttendanceReward.js`
- `ATTENDANCE_BLOCKCHAIN_SYSTEM.md` (documentation)
- `ATTENDANCE_SETUP_GUIDE.md` (this file)

### Modified Files

- `server/routes/admin.js` (enhanced attendance + added reward endpoints)
- `src/student/HomePage.jsx` (added rewards section + stats)

---

## Support & Questions

For issues or questions:

1. Check the logs: `server/app.js` console output
2. Verify database collections: `db.attendancerewards.find()`
3. Test blockchain: `GET /api/blockchain/validate`
4. Review error messages in browser DevTools console

---

**System Ready for Use** ✓

The blockchain-based attendance reward system is now fully integrated and ready for production use.
