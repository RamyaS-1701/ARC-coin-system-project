# EduCoin Canteen Transaction Control System

## Overview

This system implements a **2-transaction-per-week limit** for students using the college canteen with EduCoins. The validation happens **immediately upon barcode scanning**, before any student profile is loaded.

## Key Features

### 1. **Immediate Validation on Barcode Scan**

- When a student's barcode is scanned, the system **immediately** checks the weekly transaction count
- This check happens **before** loading the student profile
- No student details or payment options are shown until validation passes

### 2. **Weekly Limit: 2 Transactions**

- Each student can make a maximum of **2 canteen transactions per week**
- Week definition: **Monday 00:00:00 to Saturday 23:59:59**
- Automatic reset every Monday at 00:00:00

### 3. **Automatic Week Management**

- No manual reset required
- Previous week transactions are automatically excluded from counts
- Uses UTC-like date calculations to determine current week boundaries

### 4. **Block on Limit Exceeded**

When a student reaches the weekly limit:

- ❌ Access is **instantly blocked**
- ❌ Student profile is **NOT loaded**
- ❌ Payment confirmation button is **disabled**
- ✅ Clear error message displayed: _"Limit exceeded – weekly usage completed. Please try again next week."_

### 5. **Transaction Recording**

- All canteen transactions are stored with:
  - Student ID
  - Transaction timestamp
  - Transaction status (completed/pending/failed)
  - Amount and items purchased
  - Created by: 'canteen'

---

## Architecture

### Backend Components

#### 1. **Weekly Transaction Validator** (`server/utils/weeklyTransactionValidator.js`)

Helper functions for managing weekly transaction limits:

```javascript
// Calculate start of current week (Monday 00:00:00)
getWeekStartDate();

// Calculate end of current week (Saturday 23:59:59)
getWeekEndDate();

// Get count of completed canteen transactions this week
getWeeklyCanteenTransactionCount(studentId);

// Check if student can make a transaction this week
canMakeCanteenTransaction(studentId);
// Returns: { allowed, transactionCount, remainingTransactions, message }

// Fetch all weekly transactions for a student
getWeeklyCanteenTransactions(studentId);
```

#### 2. **Canteen Transactions API** (`server/routes/canteenTransactions.js`)

REST endpoints for transaction validation:

```
POST /api/canteen-transactions/check-limit
Body: { studentId }
Response:
  - 200 (Success): { allowed: true, transactionCount, remainingTransactions, message }
  - 403 (Blocked): { allowed: false, transactionCount, message }
  - 400 (Bad Request): { message }
  - 500 (Error): { message }

GET /api/canteen-transactions/weekly/:studentId
Response: { success, count, transactions: [] }
```

#### 3. **Transaction Model** (`server/models/Transaction.js`)

Fields tracked for each transaction:

- `txID` - Unique transaction identifier
- `studentId` - Student reference
- `studentRoll` - Student roll number
- `items` - Array of purchased items with quantities and prices
- `amount` - Transaction amount
- `debitAmount` - Amount deducted from student
- `creditAmount` - Amount received by canteen
- `timestamp` - Transaction date/time (indexed)
- `status` - 'pending', 'completed', or 'failed'
- `createdBy` - 'canteen' for canteen purchases
- `studentBalanceAfter` - Student's remaining balance
- `canteenBalanceAfter` - Canteen's total balance

### Frontend Components

#### 1. **Canteen Scanner** (`src/canteen/CanteenScanner.jsx`)

Primary component for scanning and transaction validation.

**State Management:**

```javascript
const [student, setStudent] = useState(null); // Student details (only if allowed)
const [limitExceeded, setLimitExceeded] = useState(false); // Block flag
const [transactionCount, setTransactionCount] = useState(0); // This week's count
const [paymentAmount, setPaymentAmount] = useState(0); // Amount to charge
const [message, setMessage] = useState(""); // UI feedback
const [isProcessing, setIsProcessing] = useState(false); // Loading state
```

**Validation Flow:**

```
1. Barcode Scanned
   ↓
2. Extract Student ID from Barcode
   ↓
3. Call /api/canteen-transactions/check-limit
   ↓
   IF 403 Response (Limit Exceeded):
   ├─ Set limitExceeded = true
   ├─ Set transactionCount
   ├─ Show error message
   ├─ Do NOT load student profile
   └─ Do NOT show payment button

   IF 200 Response (Allowed):
   ├─ Fetch student details from /api/studentdetails/{studentId}
   ├─ Display student profile
   ├─ Show payment confirmation button
   └─ Allow transaction to proceed

   IF Error/Network:
   └─ Show error and restart scanner
```

---

## API Integration

### Integration Points

#### 1. **Check Transaction Limit** (Immediate on Scan)

```javascript
const checkLimitRes = await fetch(`/api/canteen-transactions/check-limit`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ studentId }),
});

if (checkLimitRes.status === 403) {
  // Limit exceeded - block access
  const data = await checkLimitRes.json();
  setLimitExceeded(true);
  setMessage(data.message); // "Limit exceeded – weekly usage completed..."
  return; // Stop processing
}
```

#### 2. **Fetch Student Details** (Only if Allowed)

```javascript
const res = await fetch(`/api/studentdetails/${studentId}`);
const studentData = await res.json();
// Load profile only if we reach here
```

#### 3. **Process Payment** (Existing Flow)

```javascript
const res = await fetch(`/api/studentdetails/${studentId}/deduct`, {
  method: "POST",
  body: JSON.stringify({ amount: paymentAmount }),
});
```

---

## UI/UX Flow

### Scenario 1: Student Within Limit (< 2 transactions)

```
SCANNER SCREEN
↓
Barcode Scanned: "STU001"
↓
✅ Checking weekly limit...
↓
✅ Limit check passed (1/2 transactions)
↓
Student Details Loaded:
┌─────────────────────────────────┐
│ [Student Photo]                 │
│ ID: STU001                       │
│ Name: John Doe                   │
│ Department: CSE                  │
│ Balance: 500 EduCoins            │
│                                  │
│ Amount to charge: [_____]        │
│ [Confirm Payment Button]         │
└─────────────────────────────────┘
```

### Scenario 2: Student at Limit (2 transactions)

```
SCANNER SCREEN
↓
Barcode Scanned: "STU002"
↓
❌ Checking weekly limit...
↓
❌ LIMIT EXCEEDED (2/2 transactions)
↓
BLOCKED ACCESS SCREEN
┌──────────────────────────────────┐
│ ❌ TRANSACTION BLOCKED           │
│                                  │
│ Limit exceeded – weekly usage    │
│ completed. Please try again      │
│ next week.                       │
│                                  │
│ Weekly Limit: 2 per week         │
│ (Monday-Saturday)                │
│ Transactions this week: 2/2      │
│                                  │
│ [Clear & Scan Another Student]   │
└──────────────────────────────────┘

NO STUDENT PROFILE LOADED
NO PAYMENT BUTTON SHOWN
```

---

## Database Queries

### Count Weekly Transactions (Backend)

```javascript
const weekStart = getWeekStartDate(); // Monday 00:00:00
const weekEnd = getWeekEndDate(); // Saturday 23:59:59

const count = await Transaction.countDocuments({
  studentId: studentId,
  createdBy: "canteen",
  timestamp: { $gte: weekStart, $lte: weekEnd },
  status: "completed",
});
```

### Get Detailed Weekly Transactions

```javascript
const transactions = await Transaction.find({
  studentId: studentId,
  createdBy: "canteen",
  timestamp: { $gte: weekStart, $lte: weekEnd },
  status: "completed",
}).sort({ timestamp: -1 });
```

---

## Week Definition & Calculation

### Current Week Determination

The system uses Monday-to-Saturday weeks:

| Day       | Week Includes? |
| --------- | -------------- |
| Monday    | Yes (start)    |
| Tuesday   | Yes            |
| Wednesday | Yes            |
| Thursday  | Yes            |
| Friday    | Yes            |
| Saturday  | Yes (end)      |
| Sunday    | NO (previous)  |

### Algorithm for Week Start

```javascript
function getWeekStartDate() {
  const now = new Date();
  const day = now.getDay(); // 0=Sunday, 1=Monday, ..., 6=Saturday

  // Calculate days to subtract to get to Monday
  const daysToMonday = day === 0 ? 6 : day - 1;

  const weekStart = new Date(now);
  weekStart.setDate(now.getDate() - daysToMonday);
  weekStart.setHours(0, 0, 0, 0);

  return weekStart;
}
```

### Examples

**Today: Wednesday, Dec 25, 2025**

- Week starts: Monday, Dec 23, 2025 @ 00:00:00
- Week ends: Saturday, Dec 28, 2025 @ 23:59:59

**Today: Sunday, Dec 28, 2025**

- Week starts: Monday, Dec 22, 2025 @ 00:00:00
- Week ends: Saturday, Dec 27, 2025 @ 23:59:59

**Today: Monday, Dec 29, 2025** (Week Reset)

- Week starts: Monday, Dec 29, 2025 @ 00:00:00
- Week ends: Saturday, Jan 4, 2026 @ 23:59:59
- Previous week transactions NOT counted ✅

---

## Error Handling

### Network Errors

```
"Network error. Please try again."
→ Scanner restarts automatically
```

### Student Not Found

```
"No student found for id: [ID]"
→ Scanner restarts after 2 seconds
```

### Transaction Limit Exceeded

```
"Limit exceeded – weekly usage completed. Please try again next week."
→ Student profile NOT loaded
→ Payment button NOT shown
→ User can clear and scan another student
```

### Server Errors

```
"Transaction limit check failed. Please try again."
→ Scanner restarts automatically
```

---

## Testing the System

### Test Case 1: First Transaction (Allowed)

1. Scan student with 0 transactions this week
2. ✅ Should load student profile
3. ✅ Should show payment button
4. ✅ Should allow transaction

### Test Case 2: Second Transaction (Allowed)

1. Student with 1 transaction scans
2. ✅ Should load student profile
3. ✅ Should show payment button
4. ✅ Should allow transaction

### Test Case 3: Exceeds Limit (Blocked)

1. Scan student with 2 completed transactions this week
2. ❌ Should NOT load student profile
3. ❌ Should NOT show payment button
4. ❌ Should show limit exceeded message
5. ❌ Payment disabled

### Test Case 4: Week Reset (Auto)

1. Make 2 transactions Monday-Saturday
2. On Sunday, transactioncount should still reflect Saturday's limit
3. On next Monday 00:00:01, count should reset to 0
4. ✅ First transaction of new week should be allowed

---

## Summary

| Aspect                         | Implementation                                                         |
| ------------------------------ | ---------------------------------------------------------------------- |
| **Limit**                      | 2 transactions per week                                                |
| **Week Duration**              | Monday 00:00 - Saturday 23:59                                          |
| **Validation Timing**          | Immediately on barcode scan                                            |
| **Profile Loading**            | Only if validation passes                                              |
| **Payment Button**             | Only if validation passes                                              |
| **Error Message**              | "Limit exceeded – weekly usage completed. Please try again next week." |
| **Reset Mechanism**            | Automatic on Monday 00:00:00                                           |
| **Previous Week Transactions** | Automatically excluded                                                 |
| **Transaction Storage**        | Timestamp-indexed for fast queries                                     |

---

## Files Modified/Created

### New Files

- `server/utils/weeklyTransactionValidator.js` - Validation logic
- `server/routes/canteenTransactions.js` - API endpoints

### Modified Files

- `server/app.js` - Register new routes
- `src/canteen/CanteenScanner.jsx` - Add immediate validation on scan

### Model Dependencies

- `server/models/Transaction.js` - Used for transaction queries
- `server/models/StudentDetails.js` - Implicit reference for student lookups

---

## Future Enhancements

1. **Admin Dashboard**: View weekly transaction history per student
2. **Notifications**: Alert students when approaching limit
3. **Appeal Process**: Allow teachers/admins to override limits in exceptional cases
4. **Analytics**: Track weekly usage patterns
5. **Rollover Policy**: Option to accumulate unused transactions to next week
6. **Custom Limits**: Different limits per department or year
7. **Temporary Suspension**: Temporarily allow extra transactions for events
