# Canteen Payment - Quick Fix Guide

## Problem

The "Confirm Payment" button appears disabled (grayed out) even after scanning a student.

## Root Cause

The button requires **items to be added to the cart first**. The button is disabled when:

- ❌ `total <= 0` (no items in cart)
- ❌ `isCharging` (payment processing)
- ❌ `tampered` (security issue)

## Solution

### Step 1: Add Items to Cart

1. Look at the **left panel** (Menu section)
2. Select items from the menu
3. For each item, click **"+"** button to add to cart
4. You should see a **total amount** displayed at the bottom

### Step 2: Confirm Payment

Once items are in cart (total > 0):

1. The "Confirm Payment" button will become **enabled** (blue)
2. Click the button
3. A confirmation dialog will appear
4. Click "OK" to confirm payment

## Step-by-Step Example

```
1. Menu section (Left Panel)
   ├─ Veg Manchurian    39 ED   [+] button
   ├─ Veg Sandwich      10 ED   [+] button  ← Click this
   ├─ Orange Juice       6 ED   [+] button
   └─ ...

2. Cart total appears:
   Total: 10 educoins

3. Scanner section (Middle)
   ├─ Scan ID button
   └─ [Student details appear here after scan]

4. Confirm Payment button becomes ENABLED
   └─ Click: "Confirm Payment (10 educoins)"

5. Payment processes ✓
```

## Common Reasons Button Stays Disabled

| Reason                    | Fix                                |
| ------------------------- | ---------------------------------- |
| No items added to cart    | Click "+" to add menu items        |
| Cart total is 0           | Add at least 1 item                |
| "Processing..." state     | Wait for payment to complete       |
| Security alert (Tampered) | Contact admin to resync blockchain |
| Student not loaded        | Scan student ID first              |

## Button States

| State                        | Reason              | What to Do           |
| ---------------------------- | ------------------- | -------------------- |
| 🔵 Blue & Clickable          | Ready to pay        | Click to confirm     |
| ⚫ Gray & Disabled           | No items added      | Add items to cart    |
| ⚪ Gray text "Processing..." | Payment in progress | Wait 2-3 seconds     |
| 🔴 Red alert message         | Error occurred      | Check message, retry |

## If Button Still Doesn't Work

1. **Check console** (F12 → Console tab) for errors
2. **Verify server is running**: `npm run dev`
3. **Check network** (F12 → Network tab)
4. **Reload page** (F5) and try again
5. **Check if weekly limit reached**: Message will show "Weekly transaction limit exceeded"

## New Weekly Transaction Enforcement

**Important**: As of latest update, there's a **2 transaction per week limit** (Monday-Saturday).

If you get message:

```
❌ Weekly transaction limit exceeded.
Maximum 2 transactions per week allowed.
```

This means you've already made 2 transactions this week. Try again next Monday when your count resets automatically.

---

**Still having issues?** Check the browser console (F12) for specific error messages, or see WEEKLY_TRANSACTION_ENFORCEMENT_QUICK_REFERENCE.md for troubleshooting.
