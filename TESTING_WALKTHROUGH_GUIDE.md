# EduCoin Wallet Integration - Visual Walkthrough & Testing Guide

## 👥 END USER WALKTHROUGH (Admin)

### Scenario 1: Creating Student WITH Parent Deposit

**Step 1: Open Add Student Form**

```
┌─────────────────────────────────────────────────┐
│ Admin Dashboard > Add New Student               │
├─────────────────────────────────────────────────┤
│ [Add New Student] Button                        │
└─────────────────┬───────────────────────────────┘
                  │
                  ▼
         Modal Form Opens
```

**Step 2: Fill Form**

```
┌────────────────────────────────────┐
│         Add New Student             │
├────────────────────────────────────┤
│ Name *               [___________]  │
│ Roll No *            [___________]  │
│ Class/Dept *         [___________]  │
│ Section              [___________]  │
│ Semester *           [___________]  │
│ Email *              [___________]  │
│ EduCoins (def: 50)   [________50]   │
│ Parent Deposit (₹)   [__________]   │
│                                     │
│              [Save Student]         │
└────────────────────────────────────┘
```

**Step 3: Enter Parent Deposit**

```
Admin types: 500 in "Parent Deposit Amount"

RESULT:
┌────────────────────────────────────┐
│ Parent Deposit (₹)   [______500]    │
│                                     │
│ 💰 Wallet: ₹500 → 500 EduCoins    │ ← Preview appears!
│                                     │
│              [Save Student]         │
└────────────────────────────────────┘
```

**Step 4: Submit Form**

```
Admin clicks "Save Student"
         ▼
Processing...
         ▼
Database saves:
├── Student document with wallet_balance = 500 ✓
└── ParentDeposit transaction record ✓
```

**Step 5: See Updated Table**

```
┌──────────┬────────┬───────┬────────┬────────┬────────┐
│ NAME     │ ROLL   │ DEPT  │ EMAIL  │ WALLET │ COINS  │
├──────────┼────────┼───────┼────────┼────────┼────────┤
│ John Doe │ CSE001 │ CSE   │ j@x.com│ 500    │ 50     │
└──────────┴────────┴───────┴────────┴────────┴────────┘
                              ▲
                      NEW COLUMN!
```

---

### Scenario 2: Creating Student WITHOUT Parent Deposit

**Steps are identical, EXCEPT:**

```
Step 2: Leave "Parent Deposit Amount" empty

RESULT:
┌────────────────────────────────────┐
│ Parent Deposit (₹)   [__________]   │
│                                     │
│ (No preview - field is empty)       │
│                                     │
│              [Save Student]         │
└────────────────────────────────────┘
```

**Step 5: See Table**

```
┌──────────┬────────┬───────┬────────┬────────┬────────┐
│ NAME     │ ROLL   │ DEPT  │ EMAIL  │ WALLET │ COINS  │
├──────────┼────────┼───────┼────────┼────────┼────────┤
│ Jane Doe │ CSE002 │ CSE   │ j@y.com│ 0      │ 50     │
└──────────┴────────┴───────┴────────┴────────┴────────┘
                              ▲
                    WALLET = 0 (no deposit)
```

---

## 🧪 DEVELOPER TESTING GUIDE

### Test 1: Valid Deposit

**Request:**

```javascript
POST /api/admin/student
Content-Type: application/json

{
  "name": "John Smith",
  "roll": "CSE001",
  "dept": "Computer Science",
  "email": "john@example.com",
  "sem": "2nd Sem",
  "parentDepositAmount": 500
}
```

**Expected Response (200):**

```json
{
  "success": true,
  "message": "Student added successfully!",
  "student": {
    "_id": "507f1f77bcf86cd799439011",
    "name": "John Smith",
    "roll": "CSE001",
    "coins": 50,
    "wallet_balance": 500,
    "email": "john@example.com"
  },
  "deposit": {
    "transactionId": "PDEP-1712670000000-abc123xyz",
    "educoinsAdded": 500,
    "walletBalance": 500
  }
}
```

**Verification:**

```
✓ Student created in StudentDetails collection
✓ wallet_balance = 500
✓ ParentDeposit record created
✓ transactionId is unique
✓ Response includes deposit details
```

---

### Test 2: No Deposit (Empty Field)

**Request:**

```javascript
POST /api/admin/student
Content-Type: application/json

{
  "name": "Jane Smith",
  "roll": "CSE002",
  "dept": "Computer Science",
  "email": "jane@example.com",
  "sem": "2nd Sem",
  "parentDepositAmount": ""  // empty
}
```

**Expected Response (200):**

```json
{
  "success": true,
  "message": "Student added successfully!",
  "student": {
    "_id": "507f1f77bcf86cd799439012",
    "name": "Jane Smith",
    "roll": "CSE002",
    "coins": 50,
    "wallet_balance": 0,
    "email": "jane@example.com"
  },
  "deposit": null // no deposit
}
```

**Verification:**

```
✓ Student created
✓ wallet_balance = 0 (default)
✓ No ParentDeposit record created
✓ deposit field is null
✓ Standard flow unchanged
```

---

### Test 3: Invalid Amount (Negative)

**Request:**

```javascript
POST /api/admin/student

{
  "name": "Invalid Smith",
  "roll": "CSE003",
  "parentDepositAmount": -100  // INVALID!
}
```

**Expected Response (400):**

```json
{
  "success": false,
  "message": "Validation failed",
  "details": {
    "parentDepositAmount": "Minimum deposit is ₹0"
  }
}
```

**Verification:**

```
✓ Request rejected
✓ Student NOT created
✓ ParentDeposit NOT created
✓ Error message clear
✓ No database changes
```

---

### Test 4: Amount Exceeds Maximum

**Request:**

```javascript
POST /api/admin/student

{
  "name": "Rich Smith",
  "roll": "CSE004",
  "parentDepositAmount": 150000  // EXCEEDS MAX!
}
```

**Expected Response (400):**

```json
{
  "success": false,
  "message": "Validation failed",
  "details": {
    "parentDepositAmount": "Maximum deposit is ₹100,000"
  }
}
```

**Verification:**

```
✓ Request rejected (prevents abuse)
✓ Student NOT created
✓ Database consistent
✓ Proper error returned
```

---

### Test 5: Non-Numeric Amount

**Request:**

```javascript
POST /api/admin/student

{
  "name": "Bad Data Smith",
  "roll": "CSE005",
  "parentDepositAmount": "five hundred"  // Not a number!
}
```

**Expected Response (400):**

```json
{
  "success": false,
  "message": "Invalid deposit amount",
  "details": {
    "parentDepositAmount": "Must be a valid number"
  }
}
```

**Verification:**

```
✓ Type validation works
✓ Student NOT created
✓ Helpful error message
✓ Database safe
```

---

### Test 6: Decimal Amount

**Request:**

```javascript
POST /api/admin/student

{
  "name": "Decimal Smith",
  "roll": "CSE006",
  "parentDepositAmount": 99.99  // Valid decimal
}
```

**Expected Response (200):**

```json
{
  "success": true,
  "student": {
    "wallet_balance": 99.99
  },
  "deposit": {
    "educoinsAdded": 99.99
  }
}
```

**Verification:**

```
✓ Decimal amounts accepted
✓ Conversion maintains precision
✓ Database stores correctly
```

---

### Test 7: Zero Deposit

**Request:**

```javascript
POST /api/admin/student

{
  "name": "Zero Smith",
  "roll": "CSE007",
  "parentDepositAmount": 0  // Valid (min is 0)
}
```

**Expected Response (200):**

```json
{
  "success": true,
  "student": {
    "wallet_balance": 0
  },
  "deposit": {
    "transactionId": "PDEP-...",
    "educoinsAdded": 0
  }
}
```

**Verification:**

```
✓ Zero accepted as valid
✓ ParentDeposit record created (even though amount is 0)
✓ Audit trail maintained
```

---

### Test 8: Missing Required Fields (While Providing Deposit)

**Request:**

```javascript
POST /api/admin/student

{
  "roll": "CSE008",
  "parentDepositAmount": 500
  // Missing: name, dept, email, sem
}
```

**Expected Response (400):**

```json
{
  "success": false,
  "message": "Validation failed",
  "details": {
    "name": "Name is required",
    "dept": "Department is required"
  }
}
```

**Verification:**

```
✓ Standard validation still applies
✓ Required fields checked first
✓ Both Student and Deposit validation work together
```

---

## 📊 MongoDB Verification Tests

### Test A: Verify Student Document

**Query:**

```javascript
db.studentdetails.findOne({ roll: "CSE001" });
```

**Expected Output:**

```json
{
  "_id": ObjectId("507f1f77bcf86cd799439011"),
  "name": "John Smith",
  "roll": "CSE001",
  "coins": 50,
  "wallet_balance": 500,  // ← NEW FIELD
  "email": "john@example.com",
  "createdAt": ISODate("2026-04-09T...")
}
```

**Verification:**

```
✓ wallet_balance field exists
✓ Value is 500 (from deposit)
✓ Other fields unchanged
```

---

### Test B: Verify ParentDeposit Record

**Query:**

```javascript
db.parentdeposits.findOne({ studentRoll: "CSE001" });
```

**Expected Output:**

```json
{
  "_id": ObjectId("607f1f77bcf86cd799439099"),
  "transactionId": "PDEP-1712670123456-abc123xyz",
  "studentId": ObjectId("507f1f77bcf86cd799439011"),
  "studentRoll": "CSE001",
  "amount_in_inr": 500,
  "educoins_added": 500,
  "conversion_rate": 1,
  "transaction_type": "credit",
  "status": "completed",
  "added_by": "admin@example.com",
  "wallet_balance_after": 500,
  "timestamp": ISODate("2026-04-09T..."),
  "description": "Parent deposit: ₹500 → 500 EduCoins"
}
```

**Verification:**

```
✓ ParentDeposit collection exists
✓ Transaction record created
✓ All fields populated correctly
✓ Timestamp recorded
✓ Conversion rate logged
```

---

### Test C: Verify Indexes Exist

**Query:**

```javascript
db.parentdeposits.getIndexes();
```

**Expected Output includes:**

```json
[
  { "key": { "_id": 1 } },
  { "key": { "transactionId": 1 }, "unique": true },
  { "key": { "studentId": 1, "timestamp": -1 } },
  { "key": { "studentRoll": 1, "timestamp": -1 } },
  { "key": { "added_by": 1, "timestamp": -1 } },
  { "key": { "status": 1, "timestamp": -1 } }
]
```

**Verification:**

```
✓ transactionId index exists (unique)
✓ studentId index exists (for history)
✓ studentRoll index exists (for queries)
✓ Timestamp indexes exist (for sorting)
✓ Performance optimized
```

---

### Test D: Verify Atomic Transaction

**Scenario:** Simulate connection failure

**Expected Behavior:**

```
If connection fails AFTER saving Student
  BUT BEFORE creating ParentDeposit:

  Transaction ROLLS BACK:
  ├── Student document DELETED
  ├── ParentDeposit NOT created
  └── Database remains CONSISTENT

Result: Either BOTH saved or NEITHER saved (never partial)
```

---

## 🎯 Frontend Validation Tests

### Test F1: Form Field Appears

**Steps:**

1. Click "Add New Student"
2. Scroll down in form

**Expected:**

```
✓ "Parent Deposit Amount (INR) - Optional" field visible
✓ Input accepts positive numbers
✓ Placeholder shows: "Enter deposit amount (₹)"
```

**Test Code (Browser Console):**

```javascript
// Check field exists
document.getElementById("parentDepositAmount") !== null;
// Should return: true

// Check field accepts numbers
const input = document.getElementById("parentDepositAmount");
input.type === "number"; // Should be: true
```

---

### Test F2: Real-Time Preview Works

**Steps:**

1. Click "Add New Student"
2. Enter 500 in Parent Deposit field

**Expected:**

```
Immediately see:
💰 Wallet: ₹500 → 500 EduCoins

(Blue info box appears in real-time)
```

**Test Code:**

```javascript
// Type 500 in field
const input = document.getElementById("parentDepositAmount");
input.value = "500";
input.dispatchEvent(new Event("change"));

// Check preview appears
setTimeout(() => {
  const preview = document.querySelector('[style*="backgroundColor"]');
  preview.textContent.includes("500 EduCoins");
  // Should be: true
}, 100);
```

---

### Test F3: Table Shows Wallet Column

**Steps:**

1. View student list after creation

**Expected Table Structure:**

```
NAME | ROLL | DEPT | SECTION | SEM | EMAIL | WALLET | EDUCOINS
John | CS01 |  CS  |    A    | 2   |  j@x  |  500   |    50
```

**Test Code:**

```javascript
// Check WALLET header exists
const headers = document.querySelectorAll("th");
Array.from(headers).some((h) => h.textContent === "WALLET");
// Should be: true

// Check wallet value displays
const rows = document.querySelectorAll("tbody tr");
rows[0].cells[7].textContent === "500";
// Should be: true
```

---

### Test F4: Form Resets After Success

**Steps:**

1. Fill form with deposit = 500
2. Click "Save Student"
3. Wait for success
4. Check if form cleared

**Expected:**

```
✓ Form closes
✓ Table refreshes with new student
✓ Wallet column shows 500
✓ Form ready for next entry (if opened again)
```

---

## ✅ COMPREHENSIVE TEST CHECKLIST

### API Tests

- [ ] POST /student with deposit → 200 (Student + Transaction created)
- [ ] POST /student without deposit → 200 (Student only, no transaction)
- [ ] POST /student with deposit = 0 → 200 (Transaction with 0 amount)
- [ ] POST /student with deposit = -100 → 400 (Rejected)
- [ ] POST /student with deposit = 150000 → 400 (Exceeds max)
- [ ] POST /student with deposit = "abc" → 400 (Invalid type)
- [ ] POST /student with missing required field + deposit → 400 (Both validated)

### Database Tests

- [ ] Student.wallet_balance field exists
- [ ] Student.wallet_balance = 500 (when deposited)
- [ ] Student.wallet_balance = 0 (when no deposit)
- [ ] ParentDeposit collection has records
- [ ] ParentDeposit.transactionId is unique
- [ ] ParentDeposit indexes created
- [ ] Atomic transaction: both save or neither

### UI Tests

- [ ] "Parent Deposit Amount" field visible
- [ ] Field accepts numbers and decimals
- [ ] Real-time preview appears (₹X → Y EduCoins)
- [ ] Preview updates on input change
- [ ] Form resets after success
- [ ] Table has WALLET column
- [ ] WALLET column shows wallet_balance
- [ ] Form field is truly optional
- [ ] Success message appears
- [ ] Error messages are clear

### Edge Cases

- [ ] Submit same data twice (both should succeed)
- [ ] Very large decimals (99.99999999)
- [ ] Paste deposit amount from clipboard
- [ ] Browser back button (doesn't create duplicate)
- [ ] Rapid form submissions (debounced properly)
- [ ] Network timeout (transaction rolls back)

---

## 🐛 Troubleshooting Guide

### Issue: wallet_balance not showing in table

**Diagnosis:**

```javascript
// Check if field exists on student
db.studentdetails.findOne().wallet_balance;
// If undefined, field not populated
```

**Solution:**

- Hard refresh React app (Ctrl+Shift+R)
- Check MongoDB has field on recent students
- Restart backend if needed

---

### Issue: ParentDeposit not created

**Diagnosis:**

```javascript
// Check if collection exists
db.parentdeposits.count();
// If 0, no documents saved
```

**Solution:**

- Verify MongoDB connection
- Check backend logs for errors
- Ensure transactionId auto-generation works

---

### Issue: Form field doesn't reset

**Diagnosis:**

- Open browser DevTools
- Check React state after submission

**Solution:**

- Check `handleAddStudent` success branch
- Verify `setFormData` is called with empty values

---

## 📈 Performance Validation

### Test: Response Time

```javascript
console.time('student-create');
await fetch('/api/admin/student', {
  method: 'POST',
  body: JSON.stringify({...})
});
console.timeEnd('student-create');

// Expected: ~100-200ms
```

### Test: Database Query Time

```javascript
// Create index
db.studentdetails.createIndex({ wallet_balance: 1 });

// Measure query time
db.studentdetails
  .find({ wallet_balance: { $gt: 0 } })
  .explain("executionStats");

// Should show index used
```

---

**All tests should PASS before production deployment.**

**Status: Ready for QA Testing**
