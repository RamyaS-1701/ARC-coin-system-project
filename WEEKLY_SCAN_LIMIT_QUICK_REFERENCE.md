# Weekly Scan Limit - Quick Reference Guide

## What Was Changed

### ✓ Backend (Server)

**File**: `server/routes/redeemEducoin.js`

- Updated week calculation: Monday (start) to Saturday (end)
- Changed error message to: "Limit exceeded – weekly scan limit reached. Please try again next week."
- Returns HTTP 403 when limit is reached

### ✓ Frontend - Scanner Component

**File**: `src/canteen/CanteenScanner.jsx`

- Added weekly limit check BEFORE loading student details
- Added scan lock to prevent duplicate scans
- Disabled payment button when limit exceeded
- Red error message styling for limit exceeded state

### ✓ Frontend - Canteen Page

**File**: `src/canteen/CanteenPage.jsx`

- Added weekly limit check BEFORE loading student details
- Added scan lock to prevent duplicate scans
- Disabled payment button when limit exceeded
- Red error message styling for limit exceeded state

## How It Works

### Scanning Flow

1. **Student scans ID**
2. **System checks weekly limit** (THIS IS NEW)
   - Counts scans in current Monday-Saturday week
   - If count >= 2: Block everything, show error
   - If count < 2: Continue to step 3
3. Load student details
4. Display payment confirmation
5. Process payment (if confirmed)

### Week Definition

- **Starts**: Monday 00:00:00
- **Ends**: Saturday 23:59:59
- **Reset**: Every Monday automatically
- **Duration**: 6 days

### Limit

- **Maximum**: 2 scans per week
- **Independent**: Each student has their own count
- **Persistent**: Survives page refresh, component re-render
- **Reset**: Only on Monday (start of new week)

## Testing the Implementation

### Quick Test

1. Open Canteen Scanner
2. Scan Student A twice (should succeed both times)
3. Scan Student A third time (should fail with message)
4. Scan Student B once (should succeed - independent count)

### Date Test

Test with these dates:

- **Thursday**: Scan 1, 2 (succeed), 3 (fail)
- **Friday**: Scan 1 (succeed) - same week
- **Saturday**: Scan 2 (succeed) - last day of week
- **Sunday**: Scan attempted - should fail (or consider Monday for reset logic)
- **Monday**: Scan 1 (succeed) - NEW WEEK STARTED

## Error Messages

### When Limit NOT Exceeded

- `"Processing..."` (while checking)
- `"✅ Student loaded"` (success)

### When Limit IS Exceeded

- Message: `"Limit exceeded – weekly scan limit reached. Please try again next week."`
- Color: Red text, bold font
- Button: Disabled
- Details: NOT loaded
- Transaction: NOT created

## Database

### Collection: `educoinredemptions`

Each scan creates a record:

```javascript
{
  studentId: "STU001",
  service: "canteen",
  redeemedAt: new Date("2025-01-13T10:30:00Z")
}
```

### Query to Check Scans

```javascript
// Find all canteen scans for a student this week
db.educoinredemptions.find({
  studentId: "STU001",
  service: "canteen",
  redeemedAt: {
    $gte: new Date("2025-01-13T00:00:00Z"), // Monday
    $lte: new Date("2025-01-18T23:59:59Z"), // Saturday
  },
});
```

## Files Modified

1. ✓ `server/routes/redeemEducoin.js` - Backend limit checking
2. ✓ `src/canteen/CanteenScanner.jsx` - Scanner component limit check
3. ✓ `src/canteen/CanteenPage.jsx` - Page-level scanner limit check

## Files NOT Modified

- ✗ `server/models/EducoinRedemption.js` - Already suitable
- ✗ `server/models/Student.js` - No changes needed
- ✗ `server/app.js` - Route already registered
- ✗ Other payment/wallet files - Not affected

## API Endpoint

### POST /api/redeem-educoin

**Request**:

```javascript
{
  studentId: "STU001",
  service: "canteen"
}
```

**Response (200 OK)**:

```javascript
{
  success: true,
  message: "Redemption successful."
}
```

**Response (403 Forbidden)**:

```javascript
{
  success: false,
  message: "Limit exceeded – weekly scan limit reached. Please try again next week."
}
```

**Response (400 Bad Request)**:

```javascript
{
  success: false,
  message: "Missing studentId or service"
}
```

## Deployment Checklist

- [ ] Backend route updated and tested
- [ ] CanteenScanner component deployed
- [ ] CanteenPage component deployed
- [ ] Database has EducoinRedemption collection
- [ ] Server is running on correct port
- [ ] Frontend API_BASE_URL is correct
- [ ] Test with at least 3 students
- [ ] Test crossing week boundary (Friday-Monday)
- [ ] Verify error message displays correctly

## Rollback

If issues occur:

1. Revert `server/routes/redeemEducoin.js` to old version
2. Revert `src/canteen/CanteenScanner.jsx` to old version
3. Revert `src/canteen/CanteenPage.jsx` to old version
4. Clear browser cache
5. Restart server: `npm run dev`

## Performance Impact

- **Database**: Single count query per scan (negligible)
- **Network**: One extra API call per scan (50ms typical)
- **Client**: Minimal state management overhead
- **Scaling**: Linear with student count

## Support

If weekly limit is not being enforced:

1. Check browser console for errors
2. Check server logs for 403 responses
3. Verify `/api/redeem-educoin` is being called
4. Check EducoinRedemption collection has records
5. Verify week calculation in server logs

## Next Steps

Optional enhancements:

1. Admin panel to view/reset student limits
2. Real-time remaining scans display
3. Configurable limit (not hardcoded to 2)
4. Per-student exemptions
5. Weekly scan report generation
