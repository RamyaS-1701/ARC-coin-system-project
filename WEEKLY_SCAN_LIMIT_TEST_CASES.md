# Weekly Scan Limit - Integration Test Cases

## Test Environment Setup

### Prerequisites

1. Backend running on `http://localhost:5000`
2. Frontend running on `http://localhost:5173` (Vite dev server)
3. MongoDB connected with EducoinRedemption collection
4. Test students created with IDs: STU001, STU002, STU003

### Test Data

```javascript
// Clear previous test data
db.educoinredemptions.deleteMany({ service: "canteen" });

// Create test students (if needed)
db.studentdetails.insertMany([
  {
    _id: ObjectId(),
    name: "Test Student 1",
    roll: "STU001",
    dept: "CSE",
    sem: "4",
    email: "stu001@test.com",
    coins: 1000,
  },
  {
    _id: ObjectId(),
    name: "Test Student 2",
    roll: "STU002",
    dept: "ECE",
    sem: "4",
    email: "stu002@test.com",
    coins: 1000,
  },
  {
    _id: ObjectId(),
    name: "Test Student 3",
    roll: "STU003",
    dept: "ME",
    sem: "4",
    email: "stu003@test.com",
    coins: 1000,
  },
]);
```

---

## BASIC FUNCTIONALITY TESTS

### Test B1: First Scan Success

**Objective**: Verify first scan of week is allowed

**Steps**:

1. Clear EducoinRedemption records for week
2. Open Canteen Scanner
3. Scan STU001
4. Verify message shows "✅ Student loaded"
5. Verify student details displayed
6. Verify payment button enabled
7. Confirm payment

**Expected Result**: ✓ PASS

- HTTP 200 from /api/redeem-educoin
- Student details loaded
- Transaction processed
- 1 record in EducoinRedemption for STU001

---

### Test B2: Second Scan Success

**Objective**: Verify second scan of week is allowed

**Prerequisites**: Test B1 completed (STU001 has 1 scan)

**Steps**:

1. Same day or different day (within same week)
2. Scan STU001 again
3. Verify message shows "✅ Student loaded"
4. Verify student details displayed
5. Verify payment button enabled
6. Confirm payment

**Expected Result**: ✓ PASS

- HTTP 200 from /api/redeem-educoin
- Student details loaded
- Transaction processed
- 2 records in EducoinRedemption for STU001

---

### Test B3: Third Scan Blocked

**Objective**: Verify third scan of week is blocked

**Prerequisites**: Test B2 completed (STU001 has 2 scans)

**Steps**:

1. Scan STU001 again
2. Verify error message: "Limit exceeded – weekly scan limit reached. Please try again next week."
3. Verify message color is RED
4. Verify student details are NOT loaded
5. Verify student object is null/empty
6. Verify payment button is DISABLED
7. Verify no transaction created

**Expected Result**: ✓ PASS

- HTTP 403 from /api/redeem-educoin
- Error message displayed in red
- No student details shown
- Payment button disabled
- No new EducoinRedemption record
- No wallet deduction

---

### Test B4: Independent Student Counts

**Objective**: Verify each student has independent weekly count

**Prerequisites**: STU001 has 2 scans (from B2)

**Steps**:

1. Scan STU002 (first time)
2. Verify scan succeeds
3. Scan STU003 (first time)
4. Verify scan succeeds
5. Scan STU002 (second time)
6. Verify scan succeeds
7. Scan STU003 (second time)
8. Verify scan succeeds
9. Scan STU002 (third time)
10. Verify scan BLOCKED
11. Scan STU003 (third time)
12. Verify scan BLOCKED

**Expected Result**: ✓ PASS

- Each student maintains independent count
- No interference between students
- Both STU002 and STU003 reach limit independently

**Database Check**:

```javascript
db.educoinredemptions.find({ service: "canteen" }).count();
// Should be: 2 (STU001) + 2 (STU002) + 2 (STU003) = 6
```

---

## WEEK BOUNDARY TESTS

### Test W1: Friday to Saturday (Same Week)

**Objective**: Verify scans span across days within same week

**Preconditions**:

1. Clear test data
2. Set system date to Friday of current week

**Steps**:

1. Friday 10:00 AM: Scan STU001 (first time)
2. Verify success
3. Friday 2:00 PM: Scan STU001 (second time)
4. Verify success
5. Friday 5:00 PM: Scan STU001 (third time)
6. Verify BLOCKED (limit reached Friday)
7. Saturday 9:00 AM: Scan STU001 (attempt)
8. Verify BLOCKED (still same week, limit reached)
9. Saturday 11:59 PM: Scan STU001 (attempt)
10. Verify BLOCKED (still same week)

**Expected Result**: ✓ PASS

- Scans on Friday count toward week
- Scans on Saturday count toward same week
- Limit persists throughout Friday and Saturday

---

### Test W2: Saturday to Sunday to Monday

**Objective**: Verify week reset at Monday

**Preconditions**:

1. Clear test data
2. Set system date to Saturday of current week

**Steps**:

1. Saturday 11:59 AM: Scan STU001 (first time)
2. Verify success
3. Saturday 11:59 PM: Scan STU001 (second time)
4. Verify success
5. Sunday 12:00 AM (midnight): Scan STU001 (third time)
6. Verify BLOCKED (still Saturday week)
7. Sunday 11:59 PM: Scan STU001 (attempt)
8. Verify BLOCKED (still same week)
9. Monday 12:00 AM (midnight): Scan STU001 (first of new week)
10. Verify SUCCESS (new week started)
11. Monday 2:00 PM: Scan STU001 (second of new week)
12. Verify SUCCESS
13. Monday 3:00 PM: Scan STU001 (third of new week)
14. Verify BLOCKED (limit in new week)

**Expected Result**: ✓ PASS

- Limit enforced through Sunday
- Limit resets Monday at 00:00:00
- New Monday starts fresh count

**Verification**:

```javascript
// Before Monday
db.educoinredemptions
  .find({
    studentId: "STU001",
    service: "canteen",
  })
  .count(); // = 2

// After Monday scan
db.educoinredemptions
  .find({
    studentId: "STU001",
    service: "canteen",
  })
  .count(); // = 3
```

---

### Test W3: Week Boundary Edge Cases

**Objective**: Verify exact week boundaries (00:00 and 23:59)

**Steps**:

**Case 3a**: Saturday 23:59:58 scan

1. Last 2 seconds of Saturday
2. Scan STU001
3. Verify succeeds if within limit
4. Verify fails if at limit

**Case 3b**: Sunday 00:00:02 scan

1. First 2 seconds of Sunday
2. Scan STU001
3. Verify fails (still in week)

**Case 3c**: Monday 00:00:02 scan

1. First 2 seconds of Monday
2. Scan STU001 with 2 previous scans
3. Verify succeeds (NEW WEEK)

**Expected Result**: ✓ PASS

- 23:59:59 Saturday = last moment of week
- 00:00:00 Sunday = still same week
- 00:00:00 Monday = NEW WEEK

---

## DUPLICATE SCAN PREVENTION TESTS

### Test D1: Rapid Successive Scans

**Objective**: Verify duplicate scans are prevented

**Steps**:

1. Scan STU001
2. While processing (scanner still clearing), scan STU001 again
3. Verify second scan is ignored (lock prevents it)
4. Verify exactly ONE transaction created
5. Verify scan count is still 1

**Expected Result**: ✓ PASS

- Only first scan processed
- Second scan blocked by lock mechanism
- Exactly one EducoinRedemption record created
- Wallet deducted once only

---

### Test D2: Network Delay Scan

**Objective**: Verify lock handles network delays

**Steps**:

1. Open browser DevTools > Network tab
2. Set network throttle to "Slow 3G"
3. Scan STU001
4. While scanning (before response), click close button
5. Click scan again immediately
6. Verify system handles correctly

**Expected Result**: ✓ PASS

- Lock prevents concurrent processing
- No duplicate scans
- Clean state after close

---

## PAYMENT CONFIRMATION TESTS

### Test P1: Payment Button Disabled When Limit Reached

**Objective**: Verify payment button disabled for exceeded limit

**Prerequisites**: STU001 has 2 scans

**Steps**:

1. Scan STU001 (attempt third scan)
2. Verify error message appears
3. Verify payment button is DISABLED (grayed out)
4. Try clicking payment button
5. Verify click has no effect

**Expected Result**: ✓ PASS

- Button visibly disabled (gray background)
- Button click does nothing
- No payment dialog appears

---

### Test P2: Payment Button Enabled When Limit Not Reached

**Objective**: Verify payment button enabled for allowed scans

**Prerequisites**: Clear test data, STU001 has 0 scans

**Steps**:

1. Scan STU001
2. Verify student details load
3. Verify payment button is ENABLED (blue background)
4. Verify button is clickable
5. Click button
6. Verify payment dialog appears

**Expected Result**: ✓ PASS

- Button is enabled and blue
- Click works
- Payment flow continues

---

## PERSISTENCE TESTS

### Test R1: Page Refresh Preserves Count

**Objective**: Verify scan count persists across page refresh

**Prerequisites**: STU001 has 1 scan from this week

**Steps**:

1. Scan STU001 once (count = 1)
2. Refresh page (F5)
3. Scan STU001 again (attempt 2nd)
4. Verify success (count should be 2)
5. Refresh page
6. Scan STU001 again (attempt 3rd)
7. Verify BLOCKED (limit should be enforced)

**Expected Result**: ✓ PASS

- Count not reset on page refresh
- Database count persists
- Limit still enforced after refresh

---

### Test R2: Component Re-render Preserves Count

**Objective**: Verify count survives component re-render

**Prerequisites**: STU001 has 1 scan from this week

**Steps**:

1. Scan STU001 once
2. Switch to different tab/section
3. Switch back to canteen scanner
4. Scan STU001 again (attempt 2nd)
5. Verify success

**Expected Result**: ✓ PASS

- Re-mounting component doesn't reset count
- Backend database is source of truth
- Limit enforced correctly

---

## ERROR HANDLING TESTS

### Test E1: Network Error on Limit Check

**Objective**: Verify graceful handling of network errors

**Steps**:

1. Open DevTools > Network tab
2. Set network to "Offline"
3. Try to scan STU001
4. Verify error message: "Network error. Please try again."
5. Restore network
6. Try scan again
7. Verify works normally

**Expected Result**: ✓ PASS

- Clear error message shown
- Scanner can be retried
- No stuck state

---

### Test E2: Server Error (500)

**Objective**: Verify handling of backend errors

**Steps**:

1. Temporarily disable MongoDB
2. Try to scan
3. Verify error message: "Error checking weekly limit. Please try again."
4. Re-enable MongoDB
5. Try scan again
6. Verify works

**Expected Result**: ✓ PASS

- Clear error message
- System recovers when server recovers
- No data corruption

---

## VISUAL/UX TESTS

### Test U1: Error Message Visibility

**Objective**: Verify error message is clearly visible

**Steps**:

1. Reach limit (2 scans)
2. Attempt third scan
3. Verify error message:
   - Is RED colored
   - Is BOLD font
   - Is in prominent location
   - Not cut off or hidden
4. Compare with success message (green)

**Expected Result**: ✓ PASS

- Error message clearly distinct from success
- Impossible to miss
- Good visual hierarchy

---

### Test U2: Button State Changes

**Objective**: Verify button visual changes with limit

**Steps**:

1. Scan within limit
2. Verify button is:
   - Blue background
   - White text
   - Enabled state (cursor: pointer)
3. Reach limit
4. Attempt another scan
5. Verify button is:
   - Gray background
   - Gray text
   - Disabled state (cursor: not-allowed)
6. Has tooltip: "Weekly scan limit reached"

**Expected Result**: ✓ PASS

- Clear visual distinction
- Good UX feedback

---

## PERFORMANCE TESTS

### Test F1: Response Time

**Objective**: Verify limit check is fast

**Steps**:

1. Open DevTools > Network tab
2. Scan STU001
3. Check request to /api/redeem-educoin
4. Verify response time < 500ms
5. Note: Database with 10,000+ students

**Expected Result**: ✓ PASS

- Response time acceptable
- No noticeable delay to user
- Count query is fast with index

---

### Test F2: Multiple Students

**Objective**: Verify performance with many students

**Steps**:

1. Create test data for 100 students
2. Each with 1-2 scans this week
3. Scan different students
4. Verify response times consistent
5. No degradation as data grows

**Expected Result**: ✓ PASS

- Linear performance scaling
- No exponential slowdown
- Suitable for production

---

## REGRESSION TESTS

### Test R1: Existing Features Not Broken

**Objective**: Verify previous functionality still works

**Steps**:

1. Scan within limit
2. Confirm payment works
3. Verify wallet deducted
4. Verify transaction ledger updated
5. Verify menu items can be edited
6. Verify scanner can be reopened

**Expected Result**: ✓ PASS

- All existing features work
- No regressions
- Backward compatible

---

## Summary Checklist

- [ ] All Basic Functionality tests pass
- [ ] All Week Boundary tests pass
- [ ] All Duplicate Prevention tests pass
- [ ] All Payment Confirmation tests pass
- [ ] All Persistence tests pass
- [ ] All Error Handling tests pass
- [ ] All Visual/UX tests pass
- [ ] All Performance tests pass
- [ ] All Regression tests pass
- [ ] Database integrity verified
- [ ] No errors in console
- [ ] No memory leaks detected
- [ ] Ready for production deployment

---

## Notes for Testers

1. **Time Manipulation**: Use system date/time tools or mock in browser for W1-W3 tests
2. **Database Verification**: Always check EducoinRedemption collection after tests
3. **Network Throttling**: Chrome DevTools > Network > Throttle settings
4. **Console Logging**: Check browser console for debug info from components
5. **Server Logs**: Monitor server terminal for backend logging
6. **Data Cleanup**: Run cleanup query between test sets to avoid data pollution

## Test Report Template

```
Date: _______________
Tester: _______________
Environment: Dev / Staging / Production

Test Results:
- Basic Functionality: _____ (PASS/FAIL)
- Week Boundaries: _____ (PASS/FAIL)
- Duplicate Prevention: _____ (PASS/FAIL)
- Payment Confirmation: _____ (PASS/FAIL)
- Persistence: _____ (PASS/FAIL)
- Error Handling: _____ (PASS/FAIL)
- Visual/UX: _____ (PASS/FAIL)
- Performance: _____ (PASS/FAIL)
- Regression: _____ (PASS/FAIL)

Issues Found:
1. _______________
2. _______________

Overall Status: READY FOR DEPLOYMENT / NEEDS FIXES
```
