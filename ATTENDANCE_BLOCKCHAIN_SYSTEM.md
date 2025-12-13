# Blockchain-Based Attendance Reward System

## Overview

A secure, transparent blockchain-based system that rewards students with **+1 EduCoin** each time they are marked present in attendance. Every transaction is immutably recorded on a blockchain ledger for transparency and traceability.

---

## System Architecture

### 1. **Database Layer**

#### AttendanceReward Model (`server/models/AttendanceReward.js`)

Stores complete records of attendance-based reward transactions:

```javascript
{
  studentId: ObjectId (ref to StudentDetails)
  studentRoll: String (indexed)
  studentName: String
  attendanceDate: Date
  subject: String
  department: String
  semester: String
  section: String
  startTime: String
  endTime: String

  // Reward Details
  rewardAmount: Number (default: 1) // EduCoins awarded
  attendanceStatus: 'Present' | 'Absent'
  wasRewarded: Boolean (true if present and coins awarded)

  // Blockchain References
  blockchainTransactionId: String (txID from block)
  blockchainBlockIndex: Number
  blockchainHash: String (for verification)

  // Balance Tracking
  studentBalanceBefore: Number
  studentBalanceAfter: Number

  // Metadata
  markedBy: String (teacher ID)
  recordedAt: Date
  source: 'attendance' | 'manual_adjustment'
}
```

**Indexes**:

- `studentRoll + attendanceDate` (fast historical queries)
- `studentRoll + wasRewarded` (rewards-only queries)
- `blockchainTransactionId` (verification lookups)

---

### 2. **Backend API Layer**

#### POST `/api/admin/attendance`

Records attendance and automatically:

1. **Increments student coins** (+1 for each present)
2. **Records blockchain transaction** for each reward
3. **Creates AttendanceReward documents** with blockchain references
4. **Broadcasts coin updates** via SSE to connected clients

**Request Body**:

```javascript
{
  date: ISOString,
  department: String,
  semester: String,
  section: String,
  subject: String,
  startTime: String,
  endTime: String,
  markedBy: String (teacher ID),
  attendanceList: [
    { roll: String, name: String, email: String, status: 'Present'|'Absent' },
    ...
  ]
}
```

**Response**:

```javascript
{
  success: true,
  attendanceId: ObjectId,
  attendance: {...},
  updatedBalances: [{ roll, coins }, ...],
  attendanceRewards: [...blockchain references...]
}
```

---

#### GET `/api/admin/attendance/rewards?roll=<STUDENT_ROLL>&limit=200`

Fetches complete attendance reward history for a student with statistics.

**Response**:

```javascript
{
  success: true,
  rewards: [
    {
      studentRoll: String,
      subject: String,
      attendanceDate: Date,
      rewardAmount: 1,
      attendanceStatus: 'Present',
      blockchainTransactionId: String,
      blockchainHash: String,
      studentBalanceAfter: Number,
      recordedAt: Date
    },
    ...
  ],
  stats: {
    totalRewards: 42,              // Total sessions marked present
    totalEduCoinsEarned: 42,       // Total EduCoins from attendance
    rewardsBySubject: {            // Grouped by subject
      "Mathematics": 12,
      "Physics": 10,
      ...
    },
    recentRewards: [...]           // Last 5 rewards
  }
}
```

---

#### GET `/api/admin/attendance/rewards/blockchain/:txId`

Verifies a specific attendance reward transaction on the blockchain.

**Response**:

```javascript
{
  success: true,
  verified: true|false,          // Is block hash valid?
  reward: {...},                 // AttendanceReward document
  blockchainRecord: {
    transactionId: String,
    studentId: String,
    amount: 1,
    timestamp: Date,
    type: 'credit',
    currentHash: String,
    previousHash: String,
    payload: {
      studentId: String,
      roll: String,
      name: String,
      type: 'attendance_reward',
      subject: String,
      attendanceStatus: 'Present',
      rewardAmount: 1
    }
  },
  chainStatus: 'valid'|'tampered'
}
```

---

### 3. **Blockchain Layer**

#### Block Structure for Attendance Rewards

Each attendance reward creates a blockchain block with:

```javascript
{
  transactionId: String (unique txID),
  studentId: String,
  type: 'credit',
  amount: 1 (fixed for attendance),
  timestamp: ISO Date,
  previousHash: String (chain link),
  merkleRoot: null,
  currentHash: String (SHA256 of content),
  payload: {
    studentId: String,
    roll: String,
    name: String,
    type: 'attendance_reward',
    subject: String,
    attendanceStatus: 'Present',
    rewardAmount: 1
  }
}
```

#### Properties Ensuring Immutability & Security:

1. **Hash Chain**: Each block references previous block's hash

   - Tampering changes block hash → breaks chain
   - Invalid previous hash detected immediately

2. **SHA256 Hashing**: Deterministic content hashing

   - Same content = same hash
   - Any field change = different hash

3. **Indexed Querying**: Fast verification by txID

4. **Quarantine Mechanism**: Prevents adding blocks if ledger tampered

---

### 4. **Frontend Layer**

#### Student Dashboard - Attendance Reward Section

**Location**: `src/student/HomePage.jsx`

**Features**:

- **Real-time statistics cards**:

  - Total attendance rewards (session count)
  - Total EduCoins earned from attendance
  - Breakdown by subject

- **Recent rewards list** (10 most recent):

  - Subject name
  - Attendance date
  - Time slot
  - Status (✓ Present)
  - EduCoins awarded (+1)
  - Blockchain verification status

- **Automatic polling**: Updates every 30 seconds

**State Management**:

```javascript
const [attendanceRewards, setAttendanceRewards] = useState([]);
const [rewardsLoading, setRewardsLoading] = useState(false);
const [rewardsStats, setRewardsStats] = useState(null);
```

---

## Workflow: From Attendance Mark to Blockchain Record

### Step 1: Teacher Marks Attendance

Teacher submits attendance form via admin panel:

- Selects date, subject, department, time
- Marks students as Present or Absent
- Submits via `POST /api/admin/attendance`

### Step 2: Backend Processing

```
1. Save Attendance document (class session)
   ↓
2. Identify Present students (presentRolls array)
   ↓
3. For each present student:
   a) Increment coins: Student.coins += 1
   b) Create Transaction record (legacy tracking)
   c) Create blockchain block with payload
   d) Create AttendanceReward document with blockchain reference
   e) Emit SSE coin update event
   ↓
4. Return response with updatedBalances + attendanceRewards
```

### Step 3: Blockchain Recording

For each present student:

```javascript
// addBlock to blockchain
const block = await blockchain.addBlock({
  studentId: student._id,
  type: "credit",
  amount: 1,
  payload: {
    studentId: student._id,
    roll: student.roll,
    name: student.name,
    type: "attendance_reward",
    subject: subject,
    attendanceStatus: "Present",
    rewardAmount: 1,
  },
});

// Record blockchain reference in AttendanceReward
await AttendanceReward.create({
  studentId: student._id,
  blockchainTransactionId: block.transactionId,
  blockchainHash: block.currentHash,
  // ... other fields
});
```

### Step 4: Student View Update

- Student dashboard fetches rewards every 30 seconds
- Real-time SSE updates coin balance immediately
- Shows new attendance reward in "Recent Rewards" section
- Links to blockchain record for verification

---

## Security & Immutability Features

### 1. **Blockchain Integrity**

- Every block contains SHA256 hash of content
- Block hash depends on all fields (student, amount, timestamp, etc)
- Changing any field invalidates hash
- Chain validation checks:
  - Current block hash matches content
  - Previous block hash matches stored link

### 2. **Blockchain Verification Endpoint**

```
GET /api/admin/attendance/rewards/blockchain/:txId
```

Returns:

- Complete blockchain record
- Verification status (valid/tampered)
- Chain status
- AttendanceReward database record
- Comparison confirms data integrity

### 3. **Audit Trail**

AttendanceReward fields provide complete context:

- **studentBalanceBefore/After**: Proves balance update
- **markedBy**: Who marked attendance (teacher ID)
- **recordedAt**: When blockchain record created
- **blockchainHash**: Immutable proof

### 4. **Multi-Layer Redundancy**

- **Database**: Attendance (original entry)
- **Database**: AttendanceReward (processed reward)
- **Database**: Transaction (legacy tracking)
- **Blockchain**: Immutable ledger
- **Student Dashboard**: Real-time view

---

## Student Interaction Flow

### 1. **Receive Attendance Reward**

```
[Teacher marks present]
↓
[Backend: Increment coins + add blockchain block]
↓
[SSE coin update sent to student]
↓
[Student's coin balance updates immediately]
```

### 2. **View Reward History**

```
[Student opens dashboard]
↓
[Frontend: GET /api/admin/attendance/rewards?roll=X]
↓
[Shows statistics + recent 10 rewards]
↓
[Polls every 30s for new rewards]
```

### 3. **Verify Reward on Blockchain**

```
[Student clicks on reward]
↓
[Frontend: GET /api/admin/attendance/rewards/blockchain/:txId]
↓
[Shows blockchain record + verification status]
↓
[Student sees immutable proof of reward]
```

---

## Key Data Flows

### Real-Time Coin Updates

```
Attendance marked
  → SSE event emitted
  → coinUpdate { roll, coins }
  → All connected students receive update
  → Dashboard coin balance updates instantly
```

### Blockchain Recording

```
Present student identified
  → blockchain.addBlock() called
  → Creates block with txID + hash
  → AttendanceReward saved with txID reference
  → Blockchain and database are linked
```

### Verification

```
GET /blockchain/:txId
  → Fetch block from blockchain
  → Fetch reward from database
  → Compare transaction IDs + hashes
  → Verify chain integrity
  → Return verification status
```

---

## Transparency & Traceability Guarantees

### 1. **Who Marked?**

- `AttendanceReward.markedBy` = teacher ID
- Recorded at time of attendance

### 2. **When Was It Recorded?**

- `AttendanceReward.attendanceDate` = class date
- `AttendanceReward.recordedAt` = blockchain entry time
- `block.timestamp` = blockchain timestamp

### 3. **What Subject?**

- `AttendanceReward.subject` = subject name
- `block.payload.subject` = subject in blockchain

### 4. **Proof of Reward**

- `blockchainHash` = immutable proof
- Hash includes: studentId, amount, timestamp, subject, status
- Changing any field invalidates hash

### 5. **Balance Change**

- `studentBalanceBefore` = coins before reward
- `studentBalanceAfter` = coins after reward
- Difference = reward amount (+1)

---

## Example Usage Scenarios

### Scenario 1: Check If Attendance Reward Was Recorded

```javascript
// Teacher marks 30 students present
POST /api/admin/attendance {
  date: "2025-12-12T10:00:00Z",
  subject: "Mathematics",
  markedBy: "teacher_001",
  attendanceList: [
    { roll: "STU001", name: "John", status: "Present" },
    { roll: "STU002", name: "Jane", status: "Present" },
    // ... 28 more students
  ]
}

// Response: 30 new blockchain blocks created, 30 AttendanceRewards recorded
// Each student's coins incremented by 1
```

### Scenario 2: Student Verifies Reward

```javascript
// Student opens dashboard
GET /api/admin/attendance/rewards?roll=STU001
// Returns: 42 total rewards, 42 EduCoins earned, broken down by subject

// Student clicks on specific reward
GET /api/admin/attendance/rewards/blockchain/abc123xyz
// Returns: Blockchain block + AttendanceReward record + verification status
// Confirms: Hash valid, chain intact, reward immutable
```

### Scenario 3: Admin Verifies System Integrity

```javascript
GET /api/blockchain/validate
// Returns: Chain is valid, no tampering detected, 1000+ blocks verified

// Check specific student's rewards
GET /api/admin/attendance/rewards?roll=STU001&limit=100
// Returns: 42 verified attendance rewards
// Each linked to blockchain block via transactionId
```

---

## Technical Stack Summary

| Component          | Technology          | Purpose                                                  |
| ------------------ | ------------------- | -------------------------------------------------------- |
| **Database**       | MongoDB             | Stores Attendance, AttendanceReward, Transaction records |
| **Blockchain**     | Custom SHA256 chain | Immutable ledger for rewards                             |
| **Backend**        | Node.js/Express     | REST API + SSE coin updates                              |
| **Frontend**       | React               | Student dashboard + real-time updates                    |
| **Hash Algorithm** | SHA256              | Cryptographic proof of data integrity                    |
| **Real-Time**      | Server-Sent Events  | Instant coin balance updates                             |

---

## File Structure

```
server/
  models/
    AttendanceReward.js    ← New model for reward tracking
  routes/
    admin.js               ← Enhanced with blockchain + rewards APIs
  lib/
    blockchain.js          ← Existing blockchain implementation

src/
  student/
    HomePage.jsx           ← Enhanced with rewards section + stats
```

---

## API Reference

### Endpoints Added/Enhanced

| Method | Endpoint                                         | Purpose                                     |
| ------ | ------------------------------------------------ | ------------------------------------------- |
| `POST` | `/api/admin/attendance`                          | Mark attendance + create blockchain rewards |
| `GET`  | `/api/admin/attendance/rewards`                  | Fetch student's reward history              |
| `GET`  | `/api/admin/attendance/rewards/blockchain/:txId` | Verify specific reward                      |

---

## Future Enhancements

1. **Attendance Penalty System**: Negative rewards for repeated absences
2. **Blockchain Export**: Download attendance rewards as blockchain certificate
3. **Subject-Based Incentives**: Different rewards for different subjects
4. **Batch Verification**: Verify multiple rewards at once
5. **Ledger Analytics**: Charts showing attendance trends + reward earnings
6. **Multi-Factor Verification**: Biometric + blockchain confirmation

---

## Conclusion

This system provides a **transparent, secure, and immutable** record of attendance-based rewards. Every student interaction is recorded on blockchain, preventing manipulation while ensuring complete traceability. Students can verify their rewards anytime and admins can audit the system with cryptographic certainty.
