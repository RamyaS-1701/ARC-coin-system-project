# Weekly Scan Limit Implementation for EduCoin Canteen System

## Overview

This document describes the implementation of a strict weekly scan limit for the EduCoin canteen system. Each student is allowed a maximum of two scans (transactions) per week, with automatic reset every Monday.

## Key Features Implemented

### 1. Week Definition

- **Start Day**: Monday (00:00:00)
- **End Day**: Saturday (23:59:59)
- **Duration**: 6 days per week
- **Automatic Reset**: Every Monday without manual intervention

### 2. Scan Limit

- **Maximum Scans Per Week**: 2 scans
- **Timing**: Scans can occur on the same day or different days
- **Enforcement**: Immediate blocking at scan time if limit is reached

### 3. Error Messaging

When a student reaches the weekly limit:

- **Message**: "Limit exceeded – weekly scan limit reached. Please try again next week."
- **Placement**: Displayed prominently in the UI
- **Styling**: Red text with bold font for emphasis
- **Behavior**: System blocks all further operations

### 4. Blocking Mechanism

When the weekly limit is reached:

1. ✗ Student details are NOT loaded
2. ✗ Transaction is NOT created
3. ✗ Student wallet is NOT updated
4. ✗ Payment confirmation button is disabled
5. ✗ No transaction ledger entry is created

## Technical Implementation

### Backend Changes

#### 1. File: `server/routes/redeemEducoin.js`

**Changes**:

- Updated week calculation to use Monday-Saturday instead of Monday-Sunday
- Changed error message to match requirement exactly
- Added detailed logging for debugging

**Logic**:

```javascript
// Calculate start (Monday) and end (Saturday) of current week
const day = now.getDay(); // 0 (Sun) - 6 (Sat)
let daysToMonday;
if (day === 0) {
  daysToMonday = -6; // Sunday -> go back 6 days to previous Monday
} else if (day === 1) {
  daysToMonday = 0; // Already Monday
} else {
  daysToMonday = 1 - day; // Other days of week
}

// Count scans in current week
const count = await EducoinRedemption.countDocuments({
  studentId,
  service: "canteen",
  redeemedAt: { $gte: startOfWeek, $lte: endOfWeek },
});

// Block if limit reached
if (count >= 2) {
  return res.status(403).json({
    success: false,
    message:
      "Limit exceeded – weekly scan limit reached. Please try again next week.",
  });
}
```

**HTTP Responses**:

- `200 OK`: Scan allowed, redemption recorded
- `403 Forbidden`: Weekly limit exceeded
- `400 Bad Request`: Missing or invalid parameters
- `500 Server Error`: Database or internal error

### Frontend Changes

#### 1. File: `src/canteen/CanteenScanner.jsx`

**Changes**:

- Added `scanLockRef` to prevent duplicate scans during processing
- Added `weeklyLimitExceeded` state to track limit status
- Modified `onScanSuccess` to check weekly limit BEFORE loading student details
- Updated payment confirmation button to be disabled if limit exceeded
- Added error message styling with red color for limit exceeded state
- Reset flag when scanner is closed

**Key Features**:

```javascript
// Prevent duplicate scans with lock mechanism
const scanLockRef = useRef(false);

// Track weekly limit status
const [weeklyLimitExceeded, setWeeklyLimitExceeded] = useState(false);

// Check weekly limit FIRST - before any other operations
if (redeemRes.status === 403) {
  setWeeklyLimitExceeded(true);
  setMessage(
    "Limit exceeded – weekly scan limit reached. Please try again next week."
  );
  setStudent(null);
  return;
}

// Only load details if limit check passes
// ... fetch student details ...
```

**Scan Lock Mechanism**:

- Prevents concurrent scan processing
- Ensures exactly one scan per attempt
- Released after details are displayed

#### 2. File: `src/canteen/CanteenPage.jsx`

**Changes**:

- Added `scanLockRef` for scan process locking
- Added `weeklyLimitExceeded` state flag
- Updated `startScanner()` to initialize flags
- Modified `onScanSuccess()` to check weekly limit first
- Disabled payment confirmation button if limit exceeded
- Updated message display with error styling
- Reset flag in `closeScanner()`

**Key Features**:

```javascript
// Same scan lock and weekly limit checking as CanteenScanner
// Integrated into CanteenPage's own scanner implementation

// Check limit BEFORE student details are loaded
const redeemRes = await fetch(`${API_BASE}/api/redeem-educoin`, {
  method: "POST",
  body: JSON.stringify({ studentId, service: "canteen" }),
});

if (redeemRes.status === 403) {
  setWeeklyLimitExceeded(true);
  // Block further execution
  return;
}
```

### Data Model

#### File: `server/models/EducoinRedemption.js`

**No Changes Required**

The existing model already supports the requirement:

```javascript
{
  studentId: String,
  service: String, // 'canteen' or 'stationery'
  redeemedAt: Date // Automatically set to current timestamp
}
```

## Testing Guide

### Test Case 1: First Scan of the Week

**Steps**:

1. Open canteen scanner on a Monday-Saturday
2. Scan a student ID
3. Verify: Student details load successfully
4. Verify: Payment confirmation button is enabled
5. Verify: User can complete payment

**Expected Result**: ✓ PASS - Scan allowed, transaction processed

### Test Case 2: Second Scan of the Week

**Steps**:

1. Same student scans again (same or different day)
2. Within the current Monday-Saturday week
3. Verify: Student details load successfully
4. Verify: Payment confirmation button is enabled
5. Verify: User can complete payment

**Expected Result**: ✓ PASS - Scan allowed, transaction processed

### Test Case 3: Third Scan (Limit Exceeded)

**Steps**:

1. Same student attempts to scan a third time
2. Within the current Monday-Saturday week
3. Verify: Error message appears
4. Verify: Student details are NOT loaded
5. Verify: Payment confirmation button is DISABLED
6. Verify: No transaction is created

**Expected Result**: ✓ FAIL - Limit exceeded, scan blocked with message:
"Limit exceeded – weekly scan limit reached. Please try again next week."

### Test Case 4: Automatic Reset on Monday

**Steps**:

1. Student has used both scans in Week 1 (Mon-Sat)
2. Wait until Monday of Week 2
3. Student attempts to scan
4. Verify: Scan is allowed
5. Verify: New redemption record is created for Week 2

**Expected Result**: ✓ PASS - Limit reset, new week started

### Test Case 5: Different Students

**Steps**:

1. Student A scans twice (reaches limit)
2. Student B scans once
3. Student C scans for the first time
4. Verify: Each student has independent scan count

**Expected Result**: ✓ PASS - Each student has separate weekly count

### Test Case 6: Cross-Week Boundary

**Steps**:

1. Friday evening: Student scans twice (limit reached)
2. Saturday: Student attempts to scan (should fail)
3. Sunday: Student attempts to scan (should still fail - week ends Saturday)
4. Monday morning: Student attempts to scan (should succeed - new week)

**Expected Result**: ✓ PASS - Limit reset at Monday 00:00:00

### Test Case 7: Duplicate Scan Prevention

**Steps**:

1. Student scans and scanner is processing
2. While processing (before details load), scan same ID again
3. Verify: Only one scan is recorded
4. Verify: Duplicate scan is blocked by lock mechanism

**Expected Result**: ✓ PASS - Duplicate prevented, exactly one scan recorded

### Test Case 8: Page Refresh/Re-render

**Steps**:

1. Student scans once
2. Refresh the page or re-render the component
3. Attempt second scan
4. Verify: Scan count is still 1 (not reset)
5. Verify: Second scan is allowed
6. Attempt third scan
7. Verify: Third scan is blocked (limit reached)

**Expected Result**: ✓ PASS - Persistent counting, not reset on refresh

## Database Verification

### Query to Check Weekly Scans

```javascript
// Find all canteen scans for a student this week
const mondayOfThisWeek = new Date();
mondayOfThisWeek.setDate(
  mondayOfThisWeek.getDate() -
    (mondayOfThisWeek.getDay() === 0 ? 6 : mondayOfThisWeek.getDay() - 1)
);
mondayOfThisWeek.setHours(0, 0, 0, 0);

db.educoinredemptions.find({
  studentId: "STU001",
  service: "canteen",
  redeemedAt: {
    $gte: new Date(mondayOfThisWeek),
    $lte: new Date(mondayOfThisWeek.getTime() + 6 * 24 * 60 * 60 * 1000 - 1),
  },
});
```

## Troubleshooting

### Issue: Limit Not Being Enforced

**Possible Causes**:

1. Backend route not properly updated
2. API_BASE URL incorrect
3. Network error preventing API call
4. Browser console shows 403 error but UI not responding

**Solution**:

1. Check browser network tab for 403 responses
2. Verify redeemEducoin route is loaded
3. Check server logs for errors
4. Verify EducoinRedemption collection exists in database

### Issue: Student Can Scan More Than 2 Times

**Possible Causes**:

1. EducoinRedemption records not being created
2. Week calculation is incorrect
3. Database query is faulty

**Solution**:

1. Check EducoinRedemption collection for records
2. Verify MongoDB date comparison is correct
3. Add console.log statements in route for debugging

### Issue: Weekly Reset Not Working

**Possible Causes**:

1. Date calculations are incorrect
2. Time zone issues
3. Server time not synchronized

**Solution**:

1. Check server logs for week calculation output
2. Verify server time is correct: `new Date().toString()`
3. Use UTC dates if time zone is issue

## Performance Considerations

- **Database Query**: Count operation is O(1) with proper indexing
- **Network**: Single API call per scan (minimal overhead)
- **Client**: Scan lock prevents duplicate processing (no memory leak)
- **Scaling**: Solution scales linearly with student count

## Security Considerations

1. **Tampering Prevention**: Count is checked on server, not client
2. **Lock Mechanism**: Prevents race conditions in concurrent requests
3. **Persistent Storage**: Records stored in MongoDB, survives page refresh
4. **Audit Trail**: Each redemption creates a timestamped record

## Future Enhancements

1. Admin dashboard to view student scan history
2. Per-student exemptions from weekly limit
3. Configurable limit (currently hardcoded to 2)
4. Weekly scan report generation
5. Real-time remaining scan display to students

## Summary

The weekly scan limit implementation:

- ✓ Enforces maximum 2 scans per Monday-Saturday week
- ✓ Automatically resets every Monday
- ✓ Blocks all operations when limit is exceeded
- ✓ Prevents duplicate scans during processing
- ✓ Persists across page refreshes
- ✓ Displays clear error messages to users
- ✓ Maintains independent counts per student
