# Canteen Transaction Control System - Quick Reference

## What Was Implemented

A **weekly transaction limit system** for students using the college canteen with EduCoins:

- **2 transactions per week** (Monday-Saturday)
- **Validation happens immediately upon barcode scanning**
- **Automatic weekly reset** every Monday

## Key Changes

### Backend

#### 1. New Utility: `server/utils/weeklyTransactionValidator.js`

Core validation logic with helper functions:

```javascript
import { canMakeCanteenTransaction } from "../utils/weeklyTransactionValidator.js";

// Check if student can transact this week
const result = await canMakeCanteenTransaction(studentId);
if (!result.allowed) {
  // Block access - limit exceeded
}
```

**Available Functions:**

- `getWeekStartDate()` - Get Monday 00:00:00 of current week
- `getWeekEndDate()` - Get Saturday 23:59:59 of current week
- `getWeeklyCanteenTransactionCount(studentId)` - Count this week's transactions
- `canMakeCanteenTransaction(studentId)` - Check if allowed (returns detailed status)
- `getWeeklyCanteenTransactions(studentId)` - Fetch week's transactions

#### 2. New API Routes: `server/routes/canteenTransactions.js`

**Endpoint 1: Check Transaction Limit**

```
POST /api/canteen-transactions/check-limit
Content-Type: application/json

Request Body:
{
  "studentId": "STU001"
}

Response (Allowed):
HTTP 200
{
  "success": true,
  "allowed": true,
  "transactionCount": 1,
  "remainingTransactions": 1,
  "message": "Transaction allowed. You have made 1 of 2 transactions this week."
}

Response (Blocked):
HTTP 403
{
  "success": false,
  "allowed": false,
  "transactionCount": 2,
  "message": "Limit exceeded – weekly usage completed. Please try again next week."
}
```

**Endpoint 2: Get Weekly Transactions**

```
GET /api/canteen-transactions/weekly/:studentId

Response:
HTTP 200
{
  "success": true,
  "count": 2,
  "transactions": [
    {
      "txID": "...",
      "studentId": "STU001",
      "amount": 50,
      "timestamp": "2025-12-27T12:30:00Z",
      "status": "completed",
      "items": [...]
    },
    ...
  ]
}
```

#### 3. Updated App Registration: `server/app.js`

```javascript
import canteenTransactionsRouter from "./routes/canteenTransactions.js";

// Register route
app.use("/api/canteen-transactions", canteenTransactionsRouter);
```

### Frontend

#### Canteen Scanner: `src/canteen/CanteenScanner.jsx`

**New State Variables:**

```javascript
const [limitExceeded, setLimitExceeded] = useState(false); // Block flag
const [transactionCount, setTransactionCount] = useState(0); // Weekly count
```

**Updated Validation Flow:**

```javascript
// 1. IMMEDIATE CHECK after barcode scan
const checkLimitRes = await fetch(`/api/canteen-transactions/check-limit`, {
  method: "POST",
  body: JSON.stringify({ studentId }),
});

// 2. If 403 (limit exceeded), block and exit
if (checkLimitRes.status === 403) {
  setLimitExceeded(true);
  setMessage(
    "Limit exceeded – weekly usage completed. Please try again next week."
  );
  return; // Stop here - don't load student profile
}

// 3. Only if 200 (allowed), continue to fetch student details
const res = await fetch(`/api/studentdetails/${studentId}`);
// ... load profile and show payment button
```

**New UI: Limit Exceeded Alert**

```jsx
{
  limitExceeded && (
    <div className="mt-4 p-4 bg-red-100 border-2 border-red-600 rounded-lg">
      <h3>❌ Transaction Blocked</h3>
      <p>
        Limit exceeded – weekly usage completed. Please try again next week.
      </p>
      <p>Weekly Limit: 2 per week (Monday-Saturday)</p>
      <p>Transactions this week: {transactionCount}/2</p>
      <button>Clear & Scan Another Student</button>
    </div>
  );
}
```

## How It Works

### Week Definition

- **Week Start:** Monday 00:00:00
- **Week End:** Saturday 23:59:59
- **Automatic Reset:** Every Monday at 00:00:00
- **Previous Week Transactions:** Automatically excluded

### Validation Sequence

```
Student Barcode Scanned
    ↓
Extract Student ID
    ↓
Call /api/canteen-transactions/check-limit
    ↓
    ├─→ HTTP 403 (Limit Exceeded)
    │   ├─ Set limitExceeded = true
    │   ├─ Show error message
    │   ├─ STOP (no profile load, no payment button)
    │   └─ User scans next student
    │
    └─→ HTTP 200 (Allowed)
        ├─ Fetch student profile
        ├─ Display student details
        ├─ Show payment confirmation
        └─ Allow transaction to proceed
```

## Database Queries Used

### Count Weekly Transactions

```javascript
const count = await Transaction.countDocuments({
  studentId: studentId,
  createdBy: "canteen",
  timestamp: {
    $gte: weekStartDate, // Monday 00:00:00
    $lte: weekEndDate, // Saturday 23:59:59
  },
  status: "completed", // Only count completed
});
```

### Indexes

The `Transaction` model already has these indexes:

- `{ studentRoll: 1, timestamp: -1 }` - Fast week queries
- `{ createdBy: 1, timestamp: -1 }` - Source tracking

## Configuration

### Transaction Model (`server/models/Transaction.js`)

Uses existing fields:

- `studentId` - Student identifier
- `timestamp` - When transaction occurred (indexed)
- `createdBy: 'canteen'` - Marks as canteen purchase
- `status: 'completed'` - Only completed transactions count

No model changes needed ✅

## Error Responses

| Scenario             | HTTP | Message                                         |
| -------------------- | ---- | ----------------------------------------------- |
| Student within limit | 200  | "Transaction allowed. You have made X of 2..."  |
| Limit exceeded       | 403  | "Limit exceeded – weekly usage completed..."    |
| Missing studentId    | 400  | "Missing studentId"                             |
| Server error         | 500  | "Server error while checking transaction limit" |
| Network error        | —    | "Network error. Please try again."              |

## Testing Queries

### Check a Student's Weekly Limit

```bash
curl -X POST http://localhost:5000/api/canteen-transactions/check-limit \
  -H "Content-Type: application/json" \
  -d '{"studentId": "STU001"}'
```

### Get a Student's Weekly Transactions

```bash
curl http://localhost:5000/api/canteen-transactions/weekly/STU001
```

### Manual Database Check (MongoDB)

```javascript
// Count this week's transactions for a student
db.transactions.countDocuments({
  studentId: "STU001",
  createdBy: "canteen",
  timestamp: {
    $gte: new Date("2025-12-29"), // This Monday
    $lte: new Date("2026-01-04"), // This Saturday
  },
  status: "completed",
});

// View transactions
db.transactions
  .find({
    studentId: "STU001",
    createdBy: "canteen",
    timestamp: {
      $gte: new Date("2025-12-29"),
      $lte: new Date("2026-01-04"),
    },
  })
  .sort({ timestamp: -1 });
```

## UI Behavior

### When Student is Within Limit

✅ Barcode scanned successfully  
✅ Student profile loaded and displayed  
✅ Payment confirmation button enabled  
✅ Transaction can proceed

### When Student Exceeds Limit

❌ Barcode scanned  
❌ Limit check fails (HTTP 403)  
❌ Student profile NOT loaded  
❌ Payment button NOT shown  
❌ Red alert message displayed  
❌ Must clear and scan next student

## Important Notes

1. **Immediate Validation**: Limit is checked **before** loading student profile
2. **No Workarounds**: Payment button only appears if validation passes
3. **Automatic Reset**: No manual reset needed - works automatically Monday morning
4. **Week Definition**: Monday-Saturday (Sunday is separate week)
5. **Only Completed Transactions Count**: Pending/failed don't count toward limit
6. **Fast Queries**: Uses MongoDB indexes for quick validation

## File Locations

| File                                         | Purpose                    |
| -------------------------------------------- | -------------------------- |
| `server/utils/weeklyTransactionValidator.js` | Core validation logic      |
| `server/routes/canteenTransactions.js`       | API endpoints              |
| `server/app.js`                              | Route registration         |
| `src/canteen/CanteenScanner.jsx`             | UI with validation         |
| `server/models/Transaction.js`               | Existing, used for queries |
| `CANTEEN_TRANSACTION_CONTROL_SYSTEM.md`      | Full documentation         |

## Next Steps (Optional)

1. **Test the system** with sample students
2. **Monitor error logs** for edge cases
3. **Collect feedback** from canteen staff
4. **Add admin dashboard** to view usage statistics
5. **Create email notifications** for students nearing limit
6. **Set up alerts** for unusual patterns
