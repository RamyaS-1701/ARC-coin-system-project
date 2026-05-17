# EduCoin Wallet Integration - Implementation Guide

## Overview

Enhanced the Admin Student Management feature to support EduCoin wallet integration via parent deposits. Students can now have initialized wallet balances from parent deposits converted to EduCoins.

## System Architecture

### 1. Data Model Updates

#### Student Schema Enhancement (`server/models/Student.js`)

Added new field to track parent deposit wallet balance:

```javascript
wallet_balance: { type: Number, default: 0, index: true } // EduCoins from parent deposit
```

**Rationale (MongoDB Schema Design Pattern):**

- Embedded wallet_balance directly in Student document
- Data accessed together: student info + wallet always fetched together
- Eliminates need for separate lookup
- Follows "data that is accessed together should be stored together" principle

#### New ParentDeposit Model (`server/models/ParentDeposit.js`)

Created dedicated transaction collection for parent deposits:

- `transactionId`: Unique auto-generated identifier (PDEP-timestamp-random)
- `studentId`: Reference to Student
- `studentRoll`: Denormalized for fast queries
- `amount_in_inr`: Original deposit amount
- `conversion_rate`: Fixed at 1 INR = 1 EduCoin
- `educoins_added`: Converted amount
- `wallet_balance_after`: Student's wallet after transaction
- `transaction_type`: Always "credit" for deposits
- `added_by`: Admin who created deposit
- `timestamp`: Transaction timestamp with indexes for fast queries
- `status`: Tracks transaction state (pending/completed/failed/reversed)

**Rationale:**

- Separate collection for audit trail and historical tracking
- Specialized for parent deposit flow (not canteen transactions)
- Supports future transaction queries and financial reporting
- Indexed on studentId, studentRoll, added_by, and timestamp for performance

### 2. Backend Route Enhancement (`server/routes/admin.js`)

#### Configuration

```javascript
const EDUCOINS_CONFIG = {
  CONVERSION_RATE: 1, // 1 INR = 1 EduCoin
  MIN_DEPOSIT: 0, // Minimum ₹0
  MAX_DEPOSIT: 100000, // Maximum ₹100,000
};
```

#### POST /api/admin/student Route

**New Workflow with Transaction Support:**

1. **Extract parentDepositAmount** from request
2. **Validation:**
   - Amount is numeric
   - Amount >= MIN_DEPOSIT
   - Amount <= MAX_DEPOSIT
3. **Conversion:** Calculate EduCoins using conversion rate
4. **Database Transaction (Atomic):**
   - Start MongoDB session
   - Save Student with wallet_balance
   - If deposit provided: Create ParentDeposit record
   - Commit or rollback as unit
5. **Response:**
   - Returns student data
   - Includes deposit details (if provided)
   - Transaction ID for reference

**Features:**

- Atomic operations: Student and transaction saved together
- Graceful failure: Returns validation errors with field details
- Backward compatible: Existing students created without deposit work normally
- Optional field: parentDepositAmount can be omitted (wallet defaults to 0)

### 3. Frontend Updates (`src/admin/StudentManagement.jsx`)

#### Form Changes

**New Fields:**

- `parentDepositAmount`: Optional number field
- Real-time wallet calculation display
- Shows: "₹X → Y EduCoins" conversion preview

**Feature Improvements:**

- Input validation: positive numbers only, up to 100,000
- Step 0.01 for decimal rupees
- Visual feedback with blue info box showing conversion
- Responsive design on mobile

#### UI Enhancements

**Student Table:**

- Added WALLET column to display wallet_balance
- Shows converted EduCoins from parent deposits
- Positioned before EDUCOINS column for clarity

**Form Reset:**

- Clears all fields including parentDepositAmount
- Resets calculated wallet display
- Maintains user experience after success

## Usage Flow

### Admin Creates Student with Parent Deposit:

1. Click "Add New Student"
2. Fill required fields (Name, Roll, Dept, Email, Sem)
3. Optionally enter "Parent Deposit Amount (₹)"
4. See real-time conversion: "₹300 → 300 EduCoins"
5. Click "Save Student"
6. Student created with wallet initialized:
   - wallet_balance = 300 EduCoins
   - ParentDeposit transaction logged
   - DB transaction ensures consistency

### Admin Creates Student WITHOUT Parent Deposit:

1. Fill required fields only
2. Leave "Parent Deposit Amount" empty
3. Click "Save Student"
4. Student created with:
   - wallet_balance = 0
   - No transaction record created
   - Standard flow unchanged

## Data Flow Diagram

```
ADMIN FORM (StudentManagement.jsx)
        ↓
  parentDepositAmount: "500"
        ↓
POST /api/admin/student
        ↓
┌─────────────────────────────────────┐
│ Backend Validation & Conversion     │
├─────────────────────────────────────┤
│ 1. Validate amount (0 ≤ x ≤ 100000)│
│ 2. Calculate: 500 * 1 = 500 coins   │
│ 3. Start DB transaction             │
└─────────────────────────────────────┘
        ↓
┌────────────────┐        ┌──────────────────┐
│   Student Doc  │        │ ParentDeposit Doc│
├────────────────┤        ├──────────────────┤
│ name: "John"   │        │ amount_in_inr: 500
│ roll: "CSE001" │   +    │ educoins_added:500
│ wallet_balance │        │ student_id: ref  │
│   : 500        │        │ transaction_id   │
└────────────────┘        │ timestamp        │
        ↓                  └──────────────────┘
  COMMIT to DB / on success
        ↓
  Response with deposit details
        ↓
  Table updates showing wallet = 500
```

## Validation Rules

| Rule                         | Behavior                                 |
| ---------------------------- | ---------------------------------------- |
| No parentDepositAmount       | wallet_balance = 0 (no transaction)      |
| parentDepositAmount = 0      | wallet_balance = 0 (transaction created) |
| parentDepositAmount = "abc"  | Error: "Invalid deposit amount"          |
| parentDepositAmount = -100   | Error: "Minimum deposit is ₹0"           |
| parentDepositAmount = 150000 | Error: "Maximum deposit is ₹100,000"     |
| Duplicate submission         | Prevented by unique transactionId        |

## Error Handling

**Validation Errors (400):**

```json
{
  "success": false,
  "message": "Validation failed",
  "details": {
    "parentDepositAmount": "Maximum deposit is ₹100,000"
  }
}
```

**Missing Required Field (400):**

```json
{
  "success": false,
  "message": "Validation failed",
  "details": {
    "roll": "Roll is required"
  }
}
```

**Server Error (500):**

- Transaction automatically rolled back
- Database consistency maintained
- Error logged for debugging

## Future Enhancements

1. **Admin Configuration:**

   - Make EDUCOINS_CONFIG editable via admin panel
   - Support rate changes per academic year

2. **Transaction History:**

   - Add endpoint: `GET /api/admin/student/:id/deposits`
   - Show all deposits for a student

3. **Wallet Management:**

   - Add endpoint: `PUT /api/admin/student/:id/wallet`
   - Admin can adjust wallet manually (with audit trail)

4. **Bulk Operations:**

   - Batch deposit creation via CSV upload
   - Bulk wallet adjustments

5. **Financial Reports:**

   - Total deposits by department
   - Deposit trends over time
   - Per-admin deposit summary

6. **Reversals:**
   - Support deposit reversal transactions
   - Track status: pending → completed → reversed
   - Audit trail of reversals

## API Reference

### POST /api/admin/student

**Request:**

```json
{
  "name": "John Doe",
  "roll": "CSE001",
  "dept": "CSE",
  "section": "A",
  "sem": "2nd Sem",
  "email": "john@example.com",
  "parentDepositAmount": 500
}
```

**Success Response (200):**

```json
{
  "success": true,
  "message": "Student added successfully!",
  "student": {
    "_id": "...",
    "name": "John Doe",
    "wallet_balance": 500,
    ...
  },
  "deposit": {
    "transactionId": "PDEP-1712670123456-abc123xyz",
    "educoinsAdded": 500,
    "walletBalance": 500
  }
}
```

**Error Response (400/500):**

```json
{
  "success": false,
  "message": "...",
  "details": {...}
}
```

## Backward Compatibility

✅ **Fully backward compatible:**

- Existing student creation still works (parentDepositAmount optional)
- No breaking changes to Student schema defaults
- ParentDeposit is new collection, doesn't affect existing data
- GET /api/admin/student still works unchanged
- wallet_balance field added with default: 0

## Testing Checklist

- [ ] Create student WITHOUT deposit → wallet_balance = 0
- [ ] Create student WITH deposit → wallet_balance = amount
- [ ] Invalid amount (-100) → rejected with error
- [ ] Large amount (150000) → rejected with error
- [ ] Zero deposit (0) → accepted, transaction created
- [ ] Decimal amounts (99.99) → accepted
- [ ] Missing required fields → proper error messages
- [ ] Table displays wallet balance correctly
- [ ] Real-time calculation preview works
- [ ] Form resets after successful submission
- [ ] Try to submit with same data twice → success both times (no duplicate prevention at form level)
- [ ] Check MongoDB shows both Student and ParentDeposit records
- [ ] Verify transaction IDs are unique
- [ ] Check indexes exist (studentId, studentRoll timestamps)

## Configuration Notes

**To adjust conversion rate:**
Edit `EDUCOINS_CONFIG` in [server/routes/admin.js](server/routes/admin.js#L20):

```javascript
CONVERSION_RATE: 0.5; // 1 INR = 0.5 EduCoins
CONVERSION_RATE: 2; // 1 INR = 2 EduCoins
```

**To adjust deposit limits:**

```javascript
MIN_DEPOSIT: 50,      // Minimum ₹50
MAX_DEPOSIT: 50000    // Maximum ₹50,000
```

## Files Modified

| File                              | Changes                                                          |
| --------------------------------- | ---------------------------------------------------------------- |
| `server/models/Student.js`        | Added wallet_balance field                                       |
| `server/models/ParentDeposit.js`  | NEW - Transaction collection                                     |
| `server/routes/admin.js`          | Enhanced POST /student; Added config; Added ParentDeposit import |
| `src/admin/StudentManagement.jsx` | Added deposit form field; Updated table; Real-time validation    |

## Security Considerations

1. **Input Validation:** All amounts validated before DB operations
2. **Type Safety:** Number validation with parseFloat
3. **Atomic Transactions:** Ensures DB consistency if either operation fails
4. **Admin Attribution:** 'added_by' tracks which admin created deposit
5. **Unique IDs:** transactionId prevents duplicate tracking
6. **No SQL Injection:** Using Mongoose (parameterized)
7. **Session Management:** Admin identity via req.user (extend as needed)

## Performance Notes

- wallet_balance indexed for fast queries
- ParentDeposit indexed on studentId, timestamp for reporting
- Transaction session ensures atomicity without pessimistic locking
- Denormalized studentRoll for faster searches
- Lean() queries used where appropriate

## Troubleshooting

**Issue:** wallet_balance not showing in table

- Solution: Ensure MongoDB has the field, refresh page

**Issue:** Deposit transaction not created

- Solution: Check if parentDepositAmount was provided and valid

**Issue:** "Added_by is required" error

- Solution: Ensure req.user is populated; update to admin context

**Issue:** Large form takes too long to load

- Solution: Form is unchanged, could be image uploads - check network

---

**Last Updated:** April 9, 2026
**Status:** Ready for Testing
