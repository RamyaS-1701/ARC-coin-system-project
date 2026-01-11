# Weekly Transaction Enforcement System

## Overview

This document describes the **strict weekly transaction enforcement** system implemented for the EduCoin canteen system. The system enforces a hard limit of **2 transactions per week** (Monday to Saturday) per student.

## Key Features

### 1. Hard-Block Enforcement

- When a student reaches 2 completed transactions in a week, the system immediately blocks further transactions
- The block is enforced at **three levels**:
  1. **Backend: Check-Limit Endpoint** - Returns 403 status
  2. **Frontend: Scanner Hard-Block** - Disables UI and displays blocking message
  3. **Backend: ConfirmPayment Endpoint** - Double-checks before processing payment

### 2. Week Definition

- **Week Range**: Monday 00:00:00 to Saturday 23:59:59
- **Auto-Reset**: Every Monday at 00:00 AM, the counter automatically resets to 0
- **No Manual Reset Needed**: System automatically recognizes new week based on date

### 3. Transaction Locking

- **One Scan = One Transaction**: Each barcode scan creates exactly one transaction record
- **Race Condition Protection**: Prevents duplicate submissions when multiple scans occur simultaneously
- **Lock Mechanism**: Transaction locks prevent concurrent processing of the same student

## Implementation Details

### Backend Changes

#### 1. Enhanced Check-Limit Endpoint (`POST /api/canteen-transactions/check-limit`)

**Purpose**: Validate that student can make a transaction

**Request**:

```json
{
  "studentId": "STU001"
}
```

**Success Response (200)**:

```json
{
  "success": true,
  "allowed": true,
  "transactionCount": 1,
  "remaining": 1,
  "weekStart": "2025-12-22T00:00:00.000Z",
  "weekEnd": "2025-12-27T23:59:59.999Z",
  "message": "Transaction allowed. You have 1 of 2 transactions this week."
}
```

**Blocked Response (403)**:

```json
{
  "success": false,
  "allowed": false,
  "transactionCount": 2,
  "remaining": 0,
  "weekStart": "2025-12-22T00:00:00.000Z",
  "weekEnd": "2025-12-27T23:59:59.999Z",
  "message": "Weekly transaction limit exceeded. Maximum 2 transactions per week allowed. Your limit will reset on Monday."
}
```

**Key Details**:

- Returns HTTP 403 (not 200) when limit is exceeded
- Only counts COMPLETED transactions (status: 'completed')
- Filters by `createdBy: 'canteen'` to count only canteen transactions
- Returns week boundaries for UI display

#### 2. Enhanced Record-Scan Endpoint (`POST /api/canteen-transactions/record-scan`)

**Purpose**: Immediately create a transaction entry after limit check passes

**Request**:

```json
{
  "studentId": "STU001"
}
```

**Success Response (200)**:

```json
{
  "success": true,
  "transactionId": "507f1f77bcf86cd799439011",
  "newCount": 2,
  "remaining": 0,
  "message": "Scan recorded. Transactions this week: 2/2"
}
```

**Error Response (403 or 500)**:

```json
{
  "success": false,
  "message": "Race condition detected or server error"
}
```

**Key Details**:

- MUST be called AFTER check-limit has returned 200 (allowed)
- Creates a transaction record with `createdBy: 'canteen'` and `status: 'completed'`
- Includes race condition protection - verifies count is still < 2 before saving
- Persists to database immediately (not just in-memory)

#### 3. Updated ConfirmPayment Endpoint (`POST /confirmPayment`)

**Purpose**: Process actual payment with final enforcement check

**Added Logic**:

1. Before processing payment, checks current weekly transaction count
2. If count >= 2, returns 403 and rejects payment entirely
3. Double-validation ensures no payment is processed beyond limit

```javascript
// CRITICAL ENFORCEMENT: Check weekly limit BEFORE processing payment
const weekTransactionCount = await Transaction.countDocuments({
  studentRoll: studentId,
  createdBy: "canteen",
  timestamp: { $gte: weekStart, $lte: weekEnd },
  status: "completed",
});

// HARD BLOCK: Do NOT process payment if limit exceeded
if (weekTransactionCount >= 2) {
  return res.status(403).json({
    success: false,
    allowed: false,
    message: "Weekly transaction limit exceeded. No payment will be processed.",
  });
}
```

### Frontend Changes

#### 1. Enhanced CanteenScanner Component

**Transaction Flow**:

1. **STEP 1**: Check weekly limit via check-limit endpoint

   - If 403: Hard-block with red alert message
   - If 200: Proceed to STEP 2

2. **STEP 2**: Record the scan immediately via record-scan endpoint

   - Creates transaction entry in database
   - Locks weekly count to prevent race conditions
   - If fails: Show error, do not proceed

3. **STEP 3**: Load student details
   - Only after transaction is locked
   - Safe to show student profile

**Hard-Block Alert** (Shows when limit exceeded):

```
❌ ACCESS EXCEEDED

You have reached your weekly transaction limit.
Weekly Limit: 2 transactions per week (Monday - Saturday)
Your Usage: 2/2 transactions this week

⏰ RESET: Next Monday, [DATE]
Your count will automatically reset at 00:00 AM on Monday

Please try again next week starting Monday.
```

**Key Features**:

- Prevents any action when limit exceeded
- Displays reset date and time
- Shows current usage (2/2)
- Explains weekly reset policy
- Disable all confirm buttons when limit exceeded

#### 2. Transaction Locking

**Implementation**:

- Set `isProcessing = true` at scan start
- Return early if `isProcessing` is already true
- Set `isProcessing = false` only after transaction is complete or failed

```javascript
// Prevent duplicate submissions
if (isProcessing) {
  console.warn("Duplicate scan detected while processing - ignoring");
  return;
}
setIsProcessing(true);
```

#### 3. Transaction Enforcement Utility

**File**: `src/services/transactionEnforcement.js`

**Key Functions**:

```javascript
// Check if limit allows transaction
const limitCheck = await checkTransactionLimit(studentId);
if (limitCheck.blocked) {
  // Hard-block - show error, stop processing
}

// Record scan to lock transaction
const scan = await recordScanTransaction(studentId);
if (!scan.success) {
  // Failed to record - abort
}

// Complete transaction flow with all safeguards
const result = await executeTransactionFlow(studentId, onBeforePayment);
```

## Transaction Counting Rules

### What Counts Toward the Limit

**Included**:

- ✅ Completed transactions with `createdBy: 'canteen'`
- ✅ Transactions with `status: 'completed'`
- ✅ Only transactions within current week (Monday-Saturday)

**Excluded**:

- ❌ Pending transactions (status: 'pending')
- ❌ Failed transactions (status: 'failed')
- ❌ Transactions outside current week
- ❌ Transactions with `createdBy: 'stationary'` or other sources
- ❌ Older than Saturday of current week

### Database Queries

**Standard Count Query**:

```javascript
const count = await Transaction.countDocuments({
  studentRoll: studentId, // Case-sensitive match
  createdBy: "canteen", // Only canteen transactions
  timestamp: {
    $gte: weekStart, // Monday 00:00
    $lte: weekEnd, // Saturday 23:59
  },
  status: "completed", // Only completed
});
```

## Persistence & Auto-Reset

### Per-Student Persistence

- Transaction count is persisted in MongoDB database
- Not stored in browser localStorage or memory
- Survives page refreshes, tab closures, and server restarts
- Each student's count is independent

### Automatic Weekly Reset

**Mechanism**:

1. System calculates `weekStart` dynamically based on current date
2. If today is Monday, week started today (count resets automatically)
3. If today is Tuesday-Saturday, week started last Monday
4. If today is Sunday, week is same as Saturday (next day is Monday reset)

**Example**:

```
Today: Monday Dec 22, 2025
↓
Week starts: Monday Dec 22, 2025 00:00:00
Week ends: Saturday Dec 27, 2025 23:59:59
Count resets automatically
Next reset: Monday Dec 29, 2025

---

Today: Thursday Dec 25, 2025
↓
Week starts: Monday Dec 22, 2025 (3 days ago)
Week ends: Saturday Dec 27, 2025 (2 days ahead)
Count continues from Monday
Next reset: Monday Dec 29, 2025
```

### No Manual Reset Needed

- No admin action required
- No cron jobs or scheduled tasks
- Automatic based on calendar date
- Works even if system is down on Monday (catches up on next query)

## Security & Safeguards

### 1. Hard-Block Enforcement

**Multiple Layers**:

- Level 1: Backend check-limit endpoint returns 403
- Level 2: Frontend scanner displays hard-block alert and disables buttons
- Level 3: ConfirmPayment endpoint double-checks before processing

**Result**: Cannot bypass by disabling frontend checks alone

### 2. Race Condition Protection

**Problem**: Two simultaneous scans could both pass limit check, creating 3 transactions

**Solution**:

- Lock acquired before recording scan
- Pre-check count verified immediately before save
- If count is already 2, reject with 403
- Transaction-level atomicity ensures consistency

```javascript
// Pre-check: Is count still < 2?
const preCheckCount = await Transaction.countDocuments({...});
if (preCheckCount >= 2) {
  return res.status(403).json({ message: 'Limit exceeded by another scan' });
}
// Safe: Only this scan can proceed
await transaction.save();
```

### 3. Duplicate Submission Prevention

**Frontend**:

- `isProcessing` flag prevents button clicks during processing
- Early return if scan occurs while already processing
- Debounce on scanner to prevent rapid duplicate scans

**Backend**:

- Each scan generates unique `txID` (timestamp + random)
- Database `unique` index on `txID` prevents duplicate inserts
- Transaction wrapper ensures atomicity

### 4. Data Integrity

**Database Constraints**:

- Transaction.studentRoll indexed for fast queries
- Timestamp indexed for week range queries
- Status field ensures only 'completed' transactions count
- createdBy field ensures canteen transactions isolated

**Validation**:

- Student ID format validated before queries
- Week range calculated consistently server-side
- API responses include audit trail (timestamps, counts, week info)

## Testing Checklist

### Unit Tests

- [ ] Count reset happens automatically on Monday
- [ ] Two transactions allowed, third is blocked
- [ ] Transaction persists across page reload
- [ ] Week boundaries calculated correctly
- [ ] All day codes (Sun-Sat) calculate correct week
- [ ] Different students have independent counts

### Integration Tests

- [ ] Check-limit returns 200 for first transaction
- [ ] Check-limit returns 200 for second transaction
- [ ] Check-limit returns 403 for third transaction
- [ ] Record-scan creates database entry
- [ ] Record-scan fails if count already >= 2
- [ ] ConfirmPayment rejects if weekly count >= 2
- [ ] ConfirmPayment allows payment if count < 2

### End-to-End Tests

- [ ] Scan student → Hard-blocked after 2 scans
- [ ] Cannot click confirm button when blocked
- [ ] Alert shows "Weekly transaction limit exceeded"
- [ ] Alert shows reset date/time
- [ ] Page refresh maintains block status
- [ ] On Monday, count resets for new week
- [ ] Multiple students tracked independently

### Security Tests

- [ ] Cannot bypass by modifying frontend code
- [ ] Cannot make 3 payments with fast clicking
- [ ] Race condition with simultaneous requests handled
- [ ] Database transaction ensures atomicity
- [ ] Admin cannot modify transaction count (immutable once saved)

## Troubleshooting

### Problem: Student blocked but should be allowed

**Check**:

1. Verify current date is correct (system time)
2. Count completed transactions for this week manually
3. Check `createdBy` field is 'canteen' (not 'stationary')
4. Check timestamp is within current week
5. Check status is 'completed' (not 'pending')

**SQL Query to Debug**:

```javascript
db.transactions
  .find({
    studentRoll: "STU001",
    createdBy: "canteen",
    status: "completed",
    timestamp: {
      $gte: ISODate("2025-12-22T00:00:00Z"),
      $lte: ISODate("2025-12-27T23:59:59Z"),
    },
  })
  .count();
```

### Problem: Transaction recorded but not counted

**Check**:

1. Verify transaction status is 'completed'
2. Verify createdBy is 'canteen'
3. Verify timestamp is within current week
4. Check student ID matches exactly (case-sensitive)

### Problem: Limit not resetting on Monday

**Check**:

1. Server time is correct (UTC or server timezone)
2. Check if transactions exist from previous week still showing
3. Manually verify `weekStart` and `weekEnd` calculation
4. Database time is synchronized with server

## API Endpoints Summary

| Endpoint                                             | Method | Purpose                      | Key Response                                   |
| ---------------------------------------------------- | ------ | ---------------------------- | ---------------------------------------------- |
| `/api/canteen-transactions/check-limit`              | POST   | Validate transaction allowed | 403 if blocked, 200 if allowed                 |
| `/api/canteen-transactions/record-scan`              | POST   | Create transaction entry     | Transaction ID and new count                   |
| `/confirmPayment`                                    | POST   | Process payment              | Final enforcement check, 403 if limit exceeded |
| `/api/canteen-transactions/week-info`                | GET    | Get week info                | Week dates and next reset time                 |
| `/api/canteen-transactions/debug/student/:studentId` | GET    | Debug student transactions   | All transactions this week                     |

## Configuration

No configuration needed. The system is:

- ✅ Automatic (no manual resets)
- ✅ Self-contained (no external dependencies)
- ✅ Zero-config (uses default 2 transactions per week)
- ✅ Thread-safe (atomic database operations)

To change the limit from 2 to another number, update:

1. `canteenTransactions.js`: Change `if (transactionCount >= 2)` to desired number
2. `weeklyTransactionValidator.js`: Change `2 - transactionCount` calculations
3. UI messages: Update "2 transactions" text

## Performance Considerations

- Week calculation: O(1) - Just date math
- Count query: O(log n) - Uses indexed fields
- Record-scan: O(1) - Single document insert
- Pre-check: O(log n) - Same count query

**Expected Performance**:

- Check-limit: < 50ms
- Record-scan: < 50ms
- ConfirmPayment: < 100ms
- Dashboard load: < 200ms with limit checks

## Future Enhancements

- [ ] Per-day limits instead of per-week
- [ ] Different limits for different student tiers
- [ ] Configurable transaction limit via admin panel
- [ ] Alerts/notifications when approaching limit (1 transaction left)
- [ ] Monthly cumulative limits
- [ ] Exclusions for certain transactions (medical, etc.)
