# Weekly Scan Limit - Architecture & Flow Diagrams

## System Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                     FRONTEND (React)                             │
├─────────────────────────────────────────────────────────────────┤
│                                                                   │
│  ┌─────────────────────────┐      ┌──────────────────────────┐  │
│  │  CanteenScanner.jsx     │      │   CanteenPage.jsx        │  │
│  │  ─────────────────────  │      │   ────────────────       │  │
│  │  • Scanner UI           │      │  • Menu & Cart           │  │
│  │  • Student Details      │      │  • Scanner UI            │  │
│  │  • Payment Confirmation │      │  • Transaction History   │  │
│  │                         │      │                          │  │
│  └────────────┬────────────┘      └──────────┬───────────────┘  │
│               │                              │                   │
│               └──────────────┬───────────────┘                   │
│                              │                                   │
│                   1. POST /api/redeem-educoin                    │
│                      (studentId, service)                        │
│                              │                                   │
└──────────────────────────────┼───────────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────────┐
│                      BACKEND (Express)                           │
├─────────────────────────────────────────────────────────────────┤
│                                                                   │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │  redeemEducoin.js Route Handler                          │   │
│  │  ──────────────────────────────────────────────────────  │   │
│  │                                                           │   │
│  │  1. Parse request (studentId, service)                   │   │
│  │  2. Calculate week range (Monday-Saturday)               │   │
│  │  3. Query EducoinRedemption collection                   │   │
│  │  4. Count scans in current week                          │   │
│  │                                                           │   │
│  │     if (count >= 2):                                     │   │
│  │       return 403 Forbidden + error message               │   │
│  │     else:                                                │   │
│  │       create new redemption record                       │   │
│  │       return 200 OK + success                            │   │
│  │                                                           │   │
│  └────────┬───────────────────────────────────────┬─────────┘   │
│           │                                       │              │
│           │ (if count < 2)                        │ (always)     │
│           ▼                                       ▼              │
│  ┌──────────────────────┐            ┌──────────────────────┐   │
│  │ EducoinRedemption    │            │ Database (MongoDB)   │   │
│  │ Create New Record    │            │ ─────────────────    │   │
│  └──────────────────────┘            │ educoinredemptions   │   │
│                                      │ ────────────────     │   │
│                                      │ Stores all scans     │   │
│                                      └──────────────────────┘   │
│                                                                   │
└─────────────────────────────────────────────────────────────────┘
```

---

## Scan Processing Flow

```
┌─────────────────────────┐
│  Student Scans QR Code  │
└────────────┬────────────┘
             │
             ▼
┌─────────────────────────────────────────────────────┐
│ Scanner Captures Barcode: "STU001"                  │
│ Locks scan process (scanLockRef = true)             │
└────────────┬────────────────────────────────────────┘
             │
             ▼
        ┌─────────────────────────────────────────────────────┐
        │ REQUEST: POST /api/redeem-educoin                   │
        │ {                                                    │
        │   studentId: "STU001",                              │
        │   service: "canteen"                                │
        │ }                                                    │
        └────────────┬────────────────────────────────────────┘
                     │
                     ▼
        ┌─────────────────────────────────────────────────────┐
        │ BACKEND: Calculate Week Range                        │
        │                                                      │
        │ Today: 2025-01-15 (Wednesday)                        │
        │ dayOfWeek: 3                                         │
        │                                                      │
        │ Calculate Monday:                                    │
        │   daysToMonday = 1 - 3 = -2                          │
        │   Monday = 2025-01-15 + (-2) = 2025-01-13            │
        │                                                      │
        │ Calculate Saturday:                                  │
        │   Saturday = Monday + 5 = 2025-01-18                 │
        │                                                      │
        │ Query:                                               │
        │   WHERE studentId = "STU001"                         │
        │   AND service = "canteen"                            │
        │   AND redeemedAt >= 2025-01-13 00:00:00              │
        │   AND redeemedAt <= 2025-01-18 23:59:59              │
        └────────────┬────────────────────────────────────────┘
                     │
                     ▼
        ┌─────────────────────────────────────────────────────┐
        │ DATABASE: Count Matching Records                     │
        │                                                      │
        │ Current week scans for STU001: 2                     │
        └────────────┬────────────────────────────────────────┘
                     │
                     ▼
        ┌──────────────────────────────────────────────────────┐
        │ DECISION: Is count >= 2?                             │
        └────┬─────────────────────────────────┬──────────────┘
             │                                 │
             │ YES (count >= 2)                │ NO (count < 2)
             │                                 │
             ▼                                 ▼
    ┌─────────────────────┐        ┌──────────────────────────┐
    │ RESPONSE: 403       │        │ RESPONSE: 200 OK         │
    │ Forbidden           │        │ Create Redemption Record │
    │                     │        │                          │
    │ Message:            │        │ INSERT INTO              │
    │ "Limit exceeded–    │        │  educoinredemptions      │
    │  weekly scan limit  │        │ VALUES (                 │
    │  reached. Please    │        │   studentId: "STU001",   │
    │  try again next     │        │   service: "canteen",    │
    │  week."             │        │   redeemedAt: now()      │
    │                     │        │ )                        │
    └────────┬────────────┘        └──────────┬───────────────┘
             │                                │
             ▼                                ▼
    ┌──────────────────────────┐  ┌──────────────────────────┐
    │ FRONTEND RECEIVES 403    │  │ FRONTEND RECEIVES 200    │
    │                          │  │                          │
    │ • Set error state        │  │ • Fetch student details  │
    │ • Show red error message │  │ • Load student data      │
    │ • Disable payment button │  │ • Enable payment button  │
    │ • Don't load student     │  │ • Show success message   │
    │ • Don't create txn       │  │ • Allow payment          │
    │ • Don't update wallet    │  │                          │
    │ • Release scan lock      │  │ • Release scan lock      │
    │                          │  │                          │
    └──────────────────────────┘  └──────────────────────────┘
             │                                │
             ▼                                ▼
    ┌──────────────────────────┐  ┌──────────────────────────┐
    │ USER SEES:               │  │ USER SEES:               │
    │ ────────────────         │  │ ─────────────────        │
    │ RED TEXT:                │  │ GREEN TEXT:              │
    │ "Limit exceeded–         │  │ "✅ Student loaded"      │
    │  weekly scan limit..."   │  │                          │
    │                          │  │ Student Details:         │
    │ No student shown         │  │ • Name                   │
    │ Payment button: DISABLED │  │ • Dept                   │
    │                          │  │ • Balance                │
    │ (Cannot proceed)         │  │ Payment button: ENABLED  │
    │                          │  │ (Can confirm payment)    │
    └──────────────────────────┘  └──────────────────────────┘
             │                                │
             ▼                                ▼
    ┌──────────────────────────┐  ┌──────────────────────────┐
    │ USER ACTION:             │  │ USER ACTION:             │
    │ Tries again next Monday  │  │ Confirms payment         │
    │                          │  │ (normal flow continues)  │
    └──────────────────────────┘  └──────────────────────────┘
```

---

## Week Calculation Logic

```
┌────────────────────────────────────────────────────────────────┐
│                     WEEK DEFINITION                             │
├────────────────────────────────────────────────────────────────┤
│                                                                  │
│  JavaScript getDay() values:                                    │
│  0 = Sunday    3 = Wednesday   5 = Friday                       │
│  1 = Monday    4 = Thursday    6 = Saturday                     │
│  2 = Tuesday                                                    │
│                                                                  │
│  ┌────────────────────────────────────────────────┐            │
│  │          MON    TUE    WED    THU    FRI    SAT │            │
│  │           1      2      3      4      5      6  │            │
│  │ ├──────────────────────────────────────────────┤ │ WEEK      │
│  │ │ SCANS COUNTED IN WEEKLY LIMIT                 │ │ SCANS     │
│  │ └──────────────────────────────────────────────┘ │ COUNTED   │
│  │                                                   │           │
│  │          SUN (7)                                 │           │
│  │           0                                      │ NOT IN     │
│  │ ┌────────┐  (Previous week scans still blocked)   │ CURRENT   │
│  │                                                   │ WEEK      │
│  └────────────────────────────────────────────────┘            │
│                                                                  │
│  Example: Week of Jan 13-18, 2025                               │
│  ┌───────┬───────┬───────┬───────┬───────┬────────┬────────┐   │
│  │  MON  │  TUE  │  WED  │  THU  │  FRI  │  SAT   │  SUN   │   │
│  │ 01/13 │ 01/14 │ 01/15 │ 01/16 │ 01/17 │ 01/18  │ 01/19  │   │
│  ├───────┼───────┼───────┼───────┼───────┼────────┼────────┤   │
│  │  ✓    │   ✓   │   ✓   │   ✓   │   ✓   │   ✓    │   ✗    │   │
│  │ SCAN  │ SCAN  │ SCAN  │ SCAN  │ SCAN  │ SCAN   │ RESET  │   │
│  │LIMIT  │LIMIT  │LIMIT  │LIMIT  │LIMIT  │LIMIT   │ ON     │   │
│  │ =2    │ =2    │ =2    │ =2    │ =2    │ =2     │ MON    │   │
│  └───────┴───────┴───────┴───────┴───────┴────────┴────────┘   │
│                                                                  │
│  Calculation Examples:                                           │
│  ─────────────────────────────────────────────────────────────  │
│                                                                  │
│  If today is: Tuesday (Jan 14, dayOfWeek=2)                    │
│    daysToMonday = 1 - 2 = -1                                    │
│    Monday = Jan 14 + (-1) = Jan 13 ✓                            │
│                                                                  │
│  If today is: Thursday (Jan 16, dayOfWeek=4)                   │
│    daysToMonday = 1 - 4 = -3                                    │
│    Monday = Jan 16 + (-3) = Jan 13 ✓                            │
│                                                                  │
│  If today is: Saturday (Jan 18, dayOfWeek=6)                   │
│    daysToMonday = 1 - 6 = -5                                    │
│    Monday = Jan 18 + (-5) = Jan 13 ✓                            │
│                                                                  │
│  If today is: Sunday (Jan 19, dayOfWeek=0)                     │
│    daysToMonday = -6                                            │
│    Monday = Jan 19 + (-6) = Jan 13 (previous week) ✓            │
│                                                                  │
│  If today is: Monday (Jan 20, dayOfWeek=1)                     │
│    daysToMonday = 1 - 1 = 0                                     │
│    Monday = Jan 20 + 0 = Jan 20 (NEW WEEK!) ✓                  │
│                                                                  │
└────────────────────────────────────────────────────────────────┘
```

---

## Scan Lock Mechanism

```
┌──────────────────────────────────────────────────────────────┐
│           DUPLICATE SCAN PREVENTION (SCAN LOCK)               │
├──────────────────────────────────────────────────────────────┤
│                                                                │
│  Scenario: Rapid successive scans while processing             │
│                                                                │
│  Timeline:                                                     │
│  ───────────────────────────────────────────────────────────  │
│                                                                │
│  Time T0:  First scan detected                                 │
│            scanLockRef = false → true  (LOCK ACQUIRED)         │
│            │                                                  │
│            ├─ Check weekly limit                              │
│            ├─ Query database                                  │
│            ├─ Fetch student details                           │
│            │                                                  │
│  Time T1:  Second scan detected (while processing)            │
│            Check: scanLockRef = true                           │
│            Result: IGNORED (lock prevents)                     │
│            │                                                  │
│  Time T2:  First scan completes                               │
│            scanLockRef = true → false  (LOCK RELEASED)         │
│            Details shown to user                              │
│                                                                │
│  Database Result:                                              │
│  ┌─────────────────────┐      ┌─────────────────────┐         │
│  │ WITHOUT LOCK        │      │ WITH LOCK (CORRECT) │         │
│  ├─────────────────────┤      ├─────────────────────┤         │
│  │ Scan 1: recorded ✓  │      │ Scan 1: recorded ✓  │         │
│  │ Scan 2: recorded ✓  │      │ Scan 2: ignored ✗   │         │
│  │ (DUPLICATE!)        │      │ (NO DUPLICATE)      │         │
│  │                     │      │                     │         │
│  │ Count: 2 scans      │      │ Count: 1 scan       │         │
│  │ (WRONG)             │      │ (CORRECT)           │         │
│  └─────────────────────┘      └─────────────────────┘         │
│                                                                │
│  Code Implementation:                                          │
│  ─────────────────────────────────────────────────────────    │
│                                                                │
│  const scanLockRef = useRef(false);                            │
│                                                                │
│  async function onScanSuccess(decodedText) {                  │
│    if (isProcessing || scanLockRef.current) return;  ← CHECK   │
│    scanLockRef.current = true;  ← ACQUIRE LOCK                │
│                                                                │
│    try {                                                      │
│      // ... process scan ...                                  │
│    } finally {                                                │
│      scanLockRef.current = false;  ← RELEASE LOCK             │
│    }                                                          │
│  }                                                            │
│                                                                │
└──────────────────────────────────────────────────────────────┘
```

---

## State Management

```
┌──────────────────────────────────────────────────────────────┐
│                   FRONTEND STATE VARIABLES                     │
├──────────────────────────────────────────────────────────────┤
│                                                                │
│  Component State:                                              │
│  ────────────────────────────────────────────────────────────  │
│                                                                │
│  useState Variables:                                           │
│  ├─ isProcessing: boolean         (is scan being processed?)  │
│  ├─ scanning: boolean              (is scanner active?)       │
│  ├─ weeklyLimitExceeded: boolean   (is limit reached?)        │
│  ├─ student: object                (loaded student data)      │
│  ├─ message: string                (UI message to user)       │
│  └─ paymentAmount: number          (amount to charge)         │
│                                                                │
│  useRef Variables:                                             │
│  ├─ scanLockRef: boolean           (prevents duplicate scans)  │
│  ├─ scannerInstanceRef: object     (scanner instance)         │
│  └─ scannerStartingRef: boolean    (is scanner starting?)     │
│                                                                │
│  State Transitions During Scan:                                │
│  ───────────────────────────────────────────────────────────  │
│                                                                │
│  SCAN DETECTED                                                │
│       │                                                       │
│       ├─→ isProcessing = true                                 │
│       ├─→ message = "Processing..."                           │
│       ├─→ scanLockRef = true                                  │
│       │                                                       │
│       ▼─→ CHECK WEEKLY LIMIT                                  │
│                                                                │
│  IF LIMIT EXCEEDED (count >= 2):                              │
│       │                                                       │
│       ├─→ weeklyLimitExceeded = true                          │
│       ├─→ message = "Limit exceeded..."  (RED)                │
│       ├─→ student = null                                      │
│       ├─→ isProcessing = false                                │
│       ├─→ scanLockRef = false                                 │
│       └─→ [SCAN BLOCKED - NO FURTHER ACTION]                  │
│                                                                │
│  ELSE IF LIMIT NOT EXCEEDED (count < 2):                      │
│       │                                                       │
│       ├─→ FETCH STUDENT DETAILS                               │
│       │                                                       │
│       ├─→ weeklyLimitExceeded = false                         │
│       ├─→ message = "✅ Student loaded"  (GREEN)              │
│       ├─→ student = { name, dept, balance, ... }              │
│       ├─→ scanning = false                                    │
│       ├─→ scanSuccess = true                                  │
│       │                                                       │
│       ├─→ SHOW STUDENT DETAILS                                │
│       ├─→ ENABLE PAYMENT BUTTON                               │
│       │                                                       │
│       ├─→ isProcessing = false                                │
│       ├─→ scanLockRef = false                                 │
│       └─→ [AWAIT USER CONFIRMATION]                           │
│                                                                │
└──────────────────────────────────────────────────────────────┘
```

---

## Error Message Flow

```
┌──────────────────────────────────────────────────────────────┐
│              ERROR MESSAGE DISPLAY HIERARCHY                   │
├──────────────────────────────────────────────────────────────┤
│                                                                │
│  Scan Event                                                    │
│     │                                                         │
│     ├─→ [Network Error]                                       │
│     │      Message: "Network error. Please try again."        │
│     │      Color: GRAY (neutral)                              │
│     │                                                         │
│     ├─→ [Server Error (5xx)]                                  │
│     │      Message: "Error checking weekly limit..."          │
│     │      Color: GRAY (neutral)                              │
│     │                                                         │
│     ├─→ [Limit Exceeded (403)]                                │
│     │      Message: "Limit exceeded – weekly scan limit       │
│     │              reached. Please try again next week."      │
│     │      Color: RED (error)                                 │
│     │      Font: BOLD                                         │
│     │      State: weeklyLimitExceeded = true                  │
│     │      Effect: Disable payment button                     │
│     │              Hide student details                       │
│     │                                                         │
│     └─→ [Limit Not Exceeded (200)]                            │
│          Message: "✅ Student loaded"                         │
│          Color: GREEN (success)                               │
│          Font: NORMAL                                         │
│          State: weeklyLimitExceeded = false                   │
│          Effect: Enable payment button                        │
│                 Show student details                          │
│                                                                │
│  Message Display Priority:                                    │
│  ────────────────────────────────────────────────────────────  │
│  1. Error Message (if limit exceeded) - RED, BOLD             │
│  2. Network Error Message - GRAY                              │
│  3. Success Message - GREEN                                   │
│  4. Processing Message - GRAY                                 │
│                                                                │
│  Only ONE message shown at a time                              │
│                                                                │
└──────────────────────────────────────────────────────────────┘
```

---

## Payment Button State Machine

```
┌──────────────────────────────────────────────────────────────┐
│           PAYMENT BUTTON ENABLED/DISABLED STATES               │
├──────────────────────────────────────────────────────────────┤
│                                                                │
│  BUTTON DISABLED (GRAYED OUT) WHEN:                            │
│  ───────────────────────────────────────────────────────────   │
│  ✗ isProcessing = true       (payment in progress)            │
│  ✗ paymentAmount = 0         (no amount entered)              │
│  ✗ paymentAmount <= 0        (invalid amount)                 │
│  ✗ weeklyLimitExceeded = true (LIMIT REACHED) ← NEW            │
│  ✗ student = null            (no student loaded)              │
│                                                                │
│  BUTTON ENABLED (BLUE) WHEN:                                   │
│  ───────────────────────────────────────────────────────────   │
│  ✓ isProcessing = false                                       │
│  ✓ paymentAmount > 0                                          │
│  ✓ weeklyLimitExceeded = false                                │
│  ✓ student != null                                            │
│                                                                │
│  State Diagram:                                                │
│  ─────────────────────────────────────────────────────────    │
│                                                                │
│                                                                │
│         ┌──────────────────┐                                   │
│         │  INITIAL STATE   │                                   │
│         │   (No Student)   │                                   │
│         └────────┬─────────┘                                   │
│                  │                                             │
│                  │ Scan within limit                           │
│                  ▼                                             │
│         ┌──────────────────┐                                   │
│         │ BUTTON ENABLED   │ ─────────────────────┐            │
│         │   (Blue, Ready)  │                       │            │
│         └────────┬─────────┘                       │            │
│                  │                                 │            │
│      ┌───────────┴────────────┐                    │            │
│      │                        │                    │            │
│      │ Click Button           │ Limit Reached      │            │
│      │ (processing)           │ (3rd+ scan)        │            │
│      │                        │                    │            │
│      ▼                        ▼                    │            │
│ ┌──────────────┐      ┌────────────────┐          │            │
│ │   DISABLED   │      │  BUTTON DISABLED │─────────┘            │
│ │ (Processing) │      │ (Grayed, Blocked)│                     │
│ │   Button     │      │   Reason: Limit  │                     │
│ │  Greyed Out  │      │   Reached        │                     │
│ └──────┬───────┘      └────────────────┘                       │
│        │                                                       │
│ Payment Complete                                              │
│        │                                                       │
│        ▼                                                       │
│ ┌──────────────────────────┐                                  │
│ │ RESET TO INITIAL STATE   │                                  │
│ │ (Clear student, message) │                                  │
│ └──────────────────────────┘                                  │
│                                                                │
└──────────────────────────────────────────────────────────────┘
```

---

## Database Schema Relationship

```
┌────────────────────────────────────────────────────────────────┐
│                   DATABASE COLLECTIONS                          │
├────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌──────────────────────────┐  ┌────────────────────────────┐   │
│  │   StudentDetails         │  │ EducoinRedemption (NEW)    │   │
│  ├──────────────────────────┤  ├────────────────────────────┤   │
│  │ _id: ObjectId            │  │ _id: ObjectId              │   │
│  │ name: String             │  │ studentId: String ───┐     │   │
│  │ roll: String             │  │ service: String       │     │   │
│  │ dept: String             │  │ redeemedAt: Date      │     │   │
│  │ coins: Number            │  │                       │     │   │
│  │ email: String            │  │ (Stores weekly scan   │     │   │
│  │ ...other fields...       │  │  count via DB query)  │     │   │
│  └──────────────────────────┘  └─────────┬──────────────┘     │   │
│           ▲                              │                    │   │
│           │                              │                    │   │
│           │ Links to student           │ Counts by student   │   │
│           └──────────────┬──────────────┘                    │   │
│                          │                                    │   │
│                    StudentId (String)                         │   │
│                                                                  │
│  ┌────────────────────────────┐  ┌────────────────────────────┐   │
│  │  Transaction               │  │  Canteen                   │   │
│  ├────────────────────────────┤  ├────────────────────────────┤   │
│  │ _id: ObjectId              │  │ id: String                 │   │
│  │ studentId: ObjectId        │  │ name: String               │   │
│  │ studentRoll: String        │  │ walletBalance: Number      │   │
│  │ items: [...]               │  │ ...                        │   │
│  │ amount: Number             │  └────────────────────────────┘   │
│  │ timestamp: Date            │                                   │
│  │ status: String             │                                   │
│  └────────────────────────────┘                                   │
│           ▲                                                       │
│           │                                                       │
│    Created only if                                              │
│  limit not exceeded                                            │
│                                                                  │
│  QUERY FLOW FOR WEEKLY LIMIT:                                   │
│  ───────────────────────────────────────────────────────────    │
│                                                                  │
│  1. GET StudentId from QR code                                   │
│  2. QUERY EducoinRedemption collection:                         │
│     WHERE studentId = ? AND service = "canteen"                 │
│     AND redeemedAt >= MonthStart AND redeemedAt <= WeekEnd      │
│  3. COUNT matching documents                                    │
│  4. IF count >= 2: Block scan                                   │
│  5. IF count < 2: Create new EducoinRedemption record           │
│                   Then proceed to fetch StudentDetails          │
│                   Then allow payment if confirmed               │
│                   Then create Transaction record                │
│                                                                  │
└────────────────────────────────────────────────────────────────┘
```

These diagrams provide a comprehensive visual understanding of:

- System architecture and data flow
- Scan processing pipeline
- Week calculation logic
- Duplicate scan prevention
- State management
- Error message routing
- Payment button state machine
- Database relationships

Use these diagrams when:

- Onboarding new team members
- Debugging issues
- Planning enhancements
- Writing documentation
- Training support staff
