# Weekly Transaction Enforcement - Testing Guide

## Quick Start Tests

Run these tests first to verify the enforcement system is working correctly.

### Test 1: First Transaction Should Pass

**Steps**:

1. Start the server: `npm run dev`
2. Open Canteen Page
3. Click "Scan ID" button
4. Scan a student ID (e.g., `STU001`)
5. Click confirm to proceed

**Expected Results**:

- ✅ Student loads successfully
- ✅ Message shows "Transaction allowed. You have 0 of 2 transactions this week."
- ✅ Payment processing completes
- ✅ Student balance deducted

**What Should NOT Happen**:

- ❌ "Weekly transaction limit exceeded" message
- ❌ Red hard-block alert
- ❌ Cannot click confirm button

---

### Test 2: Second Transaction Should Pass

**Steps**:

1. Continue from Test 1 with same student (STU001)
2. Click "Scan ID" again
3. Scan same student ID (STU001)
4. Click confirm

**Expected Results**:

- ✅ Student loads successfully
- ✅ Message shows "Transaction allowed. You have 1 of 2 transactions this week."
- ✅ Payment completes
- ✅ Student balance deducted again

**Console Verification**:

```
[SCANNER] ========== SCAN INITIATED ==========
[SCANNER] [STEP 1] Limit check response status: 200
[SCANNER] [STEP 1] Limit check passed - Current count: 1
[SCANNER] [STEP 2] Scan recorded - New count: 2
[SCANNER] ========== SCAN COMPLETE ==========
```

---

### Test 3: Third Transaction Should Be Blocked

**Steps**:

1. Continue from Test 2 (STU001 already has 2 transactions)
2. Click "Scan ID" again
3. Scan same student ID (STU001)

**Expected Results**:

- ✅ Red hard-block alert appears
- ✅ Message: "❌ ACCESS EXCEEDED"
- ✅ Shows "Weekly Limit: 2 transactions per week"
- ✅ Shows "Your Usage: 2/2 transactions this week"
- ✅ Displays next reset date
- ✅ All buttons disabled
- ✅ Student details NOT loaded
- ✅ No payment processing occurs

**Console Verification**:

```
[SCANNER] [STEP 1] Limit check response status: 403
[SCANNER] ❌ HARD BLOCK: Transaction limit exceeded (403)
[SCANNER] ========== SCAN BLOCKED - LIMIT EXCEEDED ==========
```

---

## Database Verification Tests

### Test 4: Verify Transaction Database Records

**Steps**:

1. Open MongoDB Compass or mongo shell
2. Connect to your database
3. Navigate to `transactions` collection
4. Run query:

```javascript
db.transactions
  .find({
    studentRoll: "STU001",
    createdBy: "canteen",
    status: "completed",
  })
  .pretty();
```

**Expected Results**:

- ✅ Should show exactly 2 documents (or however many scans completed)
- ✅ Each has `studentRoll: "STU001"`
- ✅ Each has `createdBy: "canteen"`
- ✅ Each has `status: "completed"`
- ✅ Each has valid timestamp
- ✅ Each has unique `txID`

**Sample Output**:

```javascript
{
  "_id": ObjectId("..."),
  "txID": "SCAN-1703001234567-abc123",
  "studentRoll": "STU001",
  "createdBy": "canteen",
  "timestamp": ISODate("2025-12-25T10:30:45.000Z"),
  "status": "completed",
  "description": "Canteen transaction - weekly usage tracked",
  "amount": 0,
  "items": [{ "itemName": "Canteen Purchase", "quantity": 1, "price": 0 }]
}
```

---

### Test 5: Verify Count Query Works Correctly

**Steps**:

1. In MongoDB, run count query for current week:

```javascript
// First, get current week dates
const now = new Date();
const day = now.getDay();
const daysToMonday = day === 0 ? 6 : day - 1;
const weekStart = new Date(now);
weekStart.setDate(now.getDate() - daysToMonday);
weekStart.setHours(0, 0, 0, 0);

const weekEnd = new Date(weekStart);
weekEnd.setDate(weekStart.getDate() + 5);
weekEnd.setHours(23, 59, 59, 999);

// Count transactions this week
db.transactions.countDocuments({
  studentRoll: "STU001",
  createdBy: "canteen",
  timestamp: { $gte: weekStart, $lte: weekEnd },
  status: "completed",
});
```

**Expected Results**:

- ✅ Returns: 2 (if you completed Tests 1-3)
- ✅ Matches the UI message exactly
- ✅ Does not include failed or pending transactions

---

## Week Reset Tests

### Test 6: Verify Week Boundaries (Same Week)

**Steps**:

1. Check current date/time
2. If today is Monday-Saturday: Continue
3. If today is Sunday: Run this test tomorrow
4. Use API endpoint to get week info:

```bash
curl http://localhost:5000/api/canteen-transactions/week-info
```

**Expected Results**:

- ✅ `weekStartDate` shows Monday of this week
- ✅ `weekEndDate` shows Saturday of this week
- ✅ `currentDay` shows today
- ✅ `nextResetDate` shows next Monday
- ✅ `message` includes "✓ Count automatically resets every Monday"

**Example Response**:

```json
{
  "success": true,
  "weekInfo": {
    "currentDay": "Thursday",
    "weekStartDate": "Mon, Dec 22, 2025",
    "weekEndDate": "Sat, Dec 27, 2025",
    "nextResetDate": "Mon, Dec 29, 2025",
    "nextResetTime": "00:00 AM (Automatic)",
    "message": "✓ Count automatically resets every Monday at 00:00 AM"
  }
}
```

---

### Test 7: Verify Count Resets on Monday (Manual Simulation)

**This test requires changing system time or creating test data with past dates**

**Steps**:

1. Insert test transaction with timestamp last Monday:

```javascript
db.transactions.insertOne({
  txID: "TEST-RESET-" + Date.now(),
  studentRoll: "STU001",
  createdBy: "canteen",
  timestamp: new Date(new Date().setDate(new Date().getDate() - 7)), // Last week
  status: "completed",
  description: "Test transaction from last week",
});
```

2. Check count for current week:

```javascript
// Query should return 2 (from Tests 1-3)
// NOT 3 (last week's transaction excluded)
```

**Expected Results**:

- ✅ Transactions from previous week NOT counted
- ✅ Only current week (Mon-Sat) counted
- ✅ Count resets automatically on Monday

---

## Edge Case Tests

### Test 8: Different Student Independence

**Steps**:

1. Scan different student (e.g., STU002)
2. First scan should pass with count 0/2
3. Second scan should pass with count 1/2
4. Third scan should pass with count 2/2 (for STU002)
5. Go back to STU001 and scan

**Expected Results**:

- ✅ STU001 still blocked (has 2/2)
- ✅ STU002 can make 3rd transaction (completely independent)
- ✅ Each student has separate counter

---

### Test 9: Simultaneous Requests (Race Condition)

**Steps**:

1. Use browser developer tools or Postman to make two simultaneous requests:

```bash
# Request 1
curl -X POST http://localhost:5000/api/canteen-transactions/check-limit \
  -H "Content-Type: application/json" \
  -d '{"studentId": "STU003"}'

# Request 2 (at almost same time)
curl -X POST http://localhost:5000/api/canteen-transactions/check-limit \
  -H "Content-Type: application/json" \
  -d '{"studentId": "STU003"}'
```

2. If STU003 has exactly 1 transaction, both should pass
3. Then make two simultaneous record-scan requests

**Expected Results**:

- ✅ Both limit checks pass (count is 1, less than 2)
- ✅ Both scans recorded successfully
- ✅ Count becomes 2
- ✅ Next scan attempt is blocked

**What NOT to See**:

- ❌ Count goes to 3 or higher
- ❌ Duplicate transactions
- ❌ Database errors

---

## Network/Error Tests

### Test 10: Network Error Handling

**Steps**:

1. Stop backend server
2. Try to scan a student
3. Observe error message
4. Start server again
5. Scan should work normally

**Expected Results**:

- ✅ Error message: "Network error. Please try again."
- ✅ Scanner stays open for retry
- ✅ No payment processed
- ✅ No database records created

---

### Test 11: Invalid Student ID

**Steps**:

1. Manually type in an invalid student ID (e.g., "INVALID123")
2. Scan or submit

**Expected Results**:

- ✅ Message: "No student found for id: INVALID123"
- ✅ No transaction created
- ✅ No limit checked (because student doesn't exist)
- ✅ Can scan another student normally

---

## Performance Tests

### Test 12: Response Time Measurement

**Steps**:

1. Open browser Developer Tools (F12)
2. Go to Network tab
3. Scan a student and observe request times

**Expected Results**:

- ✅ `check-limit` request: < 100ms
- ✅ `record-scan` request: < 100ms
- ✅ `studentdetails` request: < 100ms
- ✅ Total scan time: < 500ms

**If Slow**:

1. Check MongoDB connection
2. Check if database indexes exist
3. Check for other server processes

---

## Persistence Tests

### Test 13: Page Reload Maintains State

**Steps**:

1. Scan and complete a transaction (count: 1/2)
2. Page refresh (F5)
3. Scan same student again

**Expected Results**:

- ✅ Count shows 1/2 (persisted from before refresh)
- ✅ Can proceed with second transaction
- ✅ No double-counting

---

### Test 14: Browser Close/Reopen

**Steps**:

1. Complete 2 transactions for a student
2. Close browser completely
3. Reopen and go to Canteen Page
4. Try to scan same student

**Expected Results**:

- ✅ Hard-block still active
- ✅ Message: "Weekly transaction limit exceeded"
- ✅ Count stored in database, not browser

---

## Debug Endpoints Tests

### Test 15: Check Database Health

**Steps**:

1. Call debug endpoint:

```bash
curl http://localhost:5000/api/canteen-transactions/debug/check-db
```

**Expected Results**:

```json
{
  "status": "✅ Database Connected",
  "totalTransactions": 5,
  "byStatus": {
    "completed": 5,
    "pending": 0,
    "failed": 0
  },
  "modelConnected": true
}
```

---

### Test 16: View Student's Week Transactions

**Steps**:

1. Call debug endpoint:

```bash
curl http://localhost:5000/api/canteen-transactions/debug/student/STU001
```

**Expected Results**:

```json
{
  "studentId": "STU001",
  "weekRange": {
    "start": "Mon, Dec 22, 2025 00:00:00",
    "end": "Sat, Dec 27, 2025 23:59:59"
  },
  "thisWeekCount": 2,
  "thisWeekTransactions": [
    { "timestamp": "2025-12-25T10:30:45.000Z", "status": "completed" },
    { "timestamp": "2025-12-25T10:32:12.000Z", "status": "completed" }
  ]
}
```

---

## Console Log Verification

### Expected Log Messages

**Successful Transaction (1st)**:

```
[SCANNER] ========== SCAN INITIATED ==========
[SCANNER] Trimmed studentId: STU001
[SCANNER] [STEP 1] Fetching transaction limit...
[SCANNER] [STEP 1] Limit check response status: 200
[SCANNER] [STEP 1] Limit check passed - Current count: 0
[SCANNER] [STEP 2] Recording scan transaction...
[SCANNER] [STEP 2] Scan recorded - New count: 1
[SCANNER] [STEP 3] Fetching student details...
[SCANNER] [STEP 3] Student loaded: STU001
[SCANNER] ========== SCAN COMPLETE ==========
```

**Blocked Transaction (3rd)**:

```
[SCANNER] ========== SCAN INITIATED ==========
[SCANNER] Trimmed studentId: STU001
[SCANNER] [STEP 1] Fetching transaction limit...
[SCANNER] [STEP 1] Limit check response status: 403
[SCANNER] ❌ HARD BLOCK: Transaction limit exceeded (403)
[SCANNER] ========== SCAN BLOCKED - LIMIT EXCEEDED ==========
```

---

## Automated Test Suite (Optional)

Create file: `tests/enforcement.test.js`

```javascript
describe("Weekly Transaction Enforcement", () => {
  test("First transaction should pass", async () => {
    const result = await checkTransactionLimit("STU001");
    expect(result.allowed).toBe(true);
    expect(result.transactionCount).toBe(0);
  });

  test("Second transaction should pass", async () => {
    await recordScanTransaction("STU001");
    const result = await checkTransactionLimit("STU001");
    expect(result.allowed).toBe(true);
    expect(result.transactionCount).toBe(1);
  });

  test("Third transaction should be blocked", async () => {
    await recordScanTransaction("STU001");
    const result = await checkTransactionLimit("STU001");
    expect(result.blocked).toBe(true);
    expect(result.transactionCount).toBe(2);
  });

  test("Different students are independent", async () => {
    const stu1 = await checkTransactionLimit("STU001");
    const stu2 = await checkTransactionLimit("STU002");
    expect(stu1.transactionCount).not.toBe(stu2.transactionCount);
  });
});
```

---

## Rollback Procedures

### If Enforcement Causes Issues

**Clear All Transactions**:

```javascript
db.transactions.deleteMany({ createdBy: "canteen" });
```

**Clear Specific Student**:

```javascript
db.transactions.deleteMany({ studentRoll: "STU001", createdBy: "canteen" });
```

**Disable Enforcement (Temporary)**:

1. Comment out `/api/canteen-transactions/check-limit` in `canteenTransactions.js`
2. Or modify response to always return `allowed: true`

---

## Success Criteria

All tests should pass:

- ✅ Transactions 1-2 allowed
- ✅ Transaction 3 blocked
- ✅ Different students independent
- ✅ Database records persisted
- ✅ Week boundaries correct
- ✅ No race conditions
- ✅ Error handling works
- ✅ Page refresh maintains state

**If All Pass**: System is ready for production! 🎉
