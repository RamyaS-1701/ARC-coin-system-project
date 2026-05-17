# EduCoin Wallet Integration - Quick Reference

## What Was Added?

### 1. New Student Field

- `wallet_balance` (Number, default: 0) - EduCoins from parent deposits

### 2. New ParentDeposit Collection

Tracks parent deposit transactions:

- `transactionId` - Unique ID
- `studentId` - Reference to student
- `amount_in_inr` - Deposit amount in rupees
- `educoins_added` - Converted amount (1 INR = 1 EduCoin)
- `added_by` - Admin who created deposit
- `timestamp` - When created

### 3. Enhanced Admin Student Form

- New optional field: "Parent Deposit Amount (INR)"
- Real-time preview: "₹500 → 500 EduCoins"
- Table now shows WALLET column with wallet_balance

### 4. Backend Logic

- Validates deposit (0 to ₹100,000)
- Converts INR to EduCoins (1:1 rate)
- Creates atomic transaction (student + deposit)
- Returns deposit details in response

## How to Use

### As Admin (UI):

1. Create new student
2. Fill form, optionally enter "Parent Deposit Amount"
3. See conversion preview
4. Save → student created with wallet initialized

### As Developer:

```javascript
// Files to modify config:
server/routes/admin.js (line ~20)
EDUCOINS_CONFIG.CONVERSION_RATE  // Change rate
EDUCOINS_CONFIG.MAX_DEPOSIT      // Change max limit

// To query deposits:
ParentDeposit.find({ studentId })
ParentDeposit.find({ studentRoll })
```

## Key Design Patterns Used

| Pattern             | Where                        | Why                               |
| ------------------- | ---------------------------- | --------------------------------- |
| Embedding           | wallet_balance in Student    | Always accessed together          |
| Denormalization     | studentRoll in ParentDeposit | Fast queries by roll              |
| Atomic Transactions | POST /student route          | Consistency: save both or neither |
| Index Strategy      | timestamp, studentId, status | Performance for queries/reports   |

## Validation Rules

```
parentDepositAmount: undefined → wallet_balance = 0 (no transaction)
parentDepositAmount: 0        → wallet_balance = 0 (transaction created)
parentDepositAmount: -100     → ERROR: minimum is ₹0
parentDepositAmount: 150000   → ERROR: maximum is ₹100,000
parentDepositAmount: "abc"    → ERROR: not a number
```

## API Contract

**POST /api/admin/student**

Request (now includes optional deposit):

```json
{
  "name": "John",
  "roll": "CSE001",
  "parentDepositAmount": 500 // ← NEW, optional field
}
```

Response (includes deposit info if provided):

```json
{
  "success": true,
  "student": { "wallet_balance": 500, ... },
  "deposit": {
    "transactionId": "PDEP-...",
    "educoinsAdded": 500,
    "walletBalance": 500
  }
}
```

## Configuration

**Location:** `server/routes/admin.js` (lines 20-24)

```javascript
const EDUCOINS_CONFIG = {
  CONVERSION_RATE: 1, // Change this to adjust INR→EduCoin rate
  MIN_DEPOSIT: 0, // Minimum allowed deposit
  MAX_DEPOSIT: 100000, // Maximum allowed deposit
};
```

## Backward Compatibility

✅ Fully compatible

- Old students: wallet_balance = 0 automatically
- Existing endpoints unchanged
- New fields optional
- Can create students without deposits

## Files Changed

```
✏️  server/models/Student.js           (added wallet_balance field)
✨ server/models/ParentDeposit.js      (new file for transactions)
✏️  server/routes/admin.js              (enhanced POST /student)
✏️  src/admin/StudentManagement.jsx    (added deposit form & WALLET column)
```

## Common Tasks

### View all deposits for a student

```javascript
const deposits = await ParentDeposit.find({
  studentId: studentObjectId,
}).sort({ timestamp: -1 });
```

### Calculate total deposits by department

```javascript
const totalByDept = await ParentDeposit.aggregate([
  {
    $lookup: {
      from: "StudentDetails",
      localField: "studentId",
      foreignField: "_id",
      as: "studentInfo",
    },
  },
  { $unwind: "$studentInfo" },
  {
    $group: {
      _id: "$studentInfo.dept",
      totalINR: { $sum: "$amount_in_inr" },
      totalEduCoins: { $sum: "$educoins_added" },
      count: { $sum: 1 },
    },
  },
]);
```

### Change conversion rate temporarily

```javascript
// In any route handler:
const customRate = 0.5; // 1 INR = 0.5 EduCoins
const eduCoins = depositAmount * customRate;
```

## Testing Quick Checklist

- [ ] Create student with ₹500 deposit → wallet = 500
- [ ] Create student without deposit → wallet = 0
- [ ] Try ₹-100 → error
- [ ] Try ₹150000 → error
- [ ] Refresh table → new wallet column shows
- [ ] Check MongoDB: Student.wallet_balance exists
- [ ] Check MongoDB: ParentDeposit collection has record
- [ ] Form resets after success
- [ ] Conversion preview appears when typing amount

## Troubleshooting

| Problem                 | Solution                                              |
| ----------------------- | ----------------------------------------------------- |
| wallet_balance always 0 | Check DB sync - field might not exist on old docs     |
| Deposit not saved       | Ensure MongoDB connection working; check logs         |
| Form field not visible  | Clear browser cache, hard refresh                     |
| "Added_by is required"  | Admin context not in req.user - check auth middleware |

## Performance Tips

- wallet_balance is indexed (fast lookups)
- ParentDeposit queries indexed by studentId and timestamp
- Use `.lean()` for read-only operations
- Batch updates with updateMany if needed

---

**Quick Links:**

- [Full Guide](EDUCOINS_WALLET_INTEGRATION_GUIDE.md)
- [Student Model](server/models/Student.js)
- [ParentDeposit Model](server/models/ParentDeposit.js)
- [Admin Routes](server/routes/admin.js)
- [UI Component](src/admin/StudentManagement.jsx)
