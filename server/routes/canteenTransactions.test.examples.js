/**
 * Canteen Transaction Control System - Test Examples
 * 
 * This file demonstrates how to test and interact with the
 * weekly transaction limit system for canteen purchases.
 */

// ============================================================================
// EXAMPLE 1: Check if a student can make a transaction
// ============================================================================

async function checkCanteenLimit(studentId) {
  try {
    const response = await fetch('http://localhost:5000/api/canteen-transactions/check-limit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentId })
    });

    const data = await response.json();

    if (response.status === 403) {
      console.log('❌ LIMIT EXCEEDED');
      console.log(`   Student: ${studentId}`);
      console.log(`   Transactions this week: ${data.transactionCount}/2`);
      console.log(`   Message: ${data.message}`);
      return { allowed: false, ...data };
    } else if (response.ok) {
      console.log('✅ TRANSACTION ALLOWED');
      console.log(`   Student: ${studentId}`);
      console.log(`   Transactions this week: ${data.transactionCount}/2`);
      console.log(`   Remaining: ${data.remainingTransactions}`);
      console.log(`   Message: ${data.message}`);
      return { allowed: true, ...data };
    } else {
      console.error('Error:', data.message);
      return { error: data.message };
    }
  } catch (error) {
    console.error('Network error:', error.message);
    return { error: error.message };
  }
}

// Usage:
// await checkCanteenLimit('STU001');

// ============================================================================
// EXAMPLE 2: Get a student's weekly transaction history
// ============================================================================

async function getWeeklyTransactionHistory(studentId) {
  try {
    const response = await fetch(
      `http://localhost:5000/api/canteen-transactions/weekly/${studentId}`
    );

    const data = await response.json();

    if (response.ok) {
      console.log(`\n📊 Weekly Transaction History for ${studentId}`);
      console.log(`   Total transactions this week: ${data.count}/2`);
      
      if (data.transactions.length > 0) {
        console.log('\n   Transaction Details:');
        data.transactions.forEach((tx, index) => {
          const date = new Date(tx.timestamp).toLocaleString();
          console.log(`   ${index + 1}. ${date} - ${tx.amount} EduCoins`);
          if (tx.items && tx.items.length > 0) {
            tx.items.forEach(item => {
              console.log(`      • ${item.itemName} (x${item.quantity}) - ₹${item.price}`);
            });
          }
        });
      } else {
        console.log('   No transactions this week');
      }
      
      return data;
    } else {
      console.error('Error:', data.message);
      return { error: data.message };
    }
  } catch (error) {
    console.error('Network error:', error.message);
    return { error: error.message };
  }
}

// Usage:
// await getWeeklyTransactionHistory('STU001');

// ============================================================================
// EXAMPLE 3: Simulate a complete canteen transaction flow
// ============================================================================

async function simulateCanteenTransaction(studentId, amountToCharge) {
  console.log('\n🔄 SIMULATING CANTEEN TRANSACTION');
  console.log('═'.repeat(50));
  
  // Step 1: Check limit
  console.log('\n[STEP 1] Checking weekly transaction limit...');
  const limitCheck = await checkCanteenLimit(studentId);
  
  if (!limitCheck.allowed) {
    console.log('\n❌ TRANSACTION BLOCKED - Limit exceeded');
    return { success: false, reason: 'Limit exceeded' };
  }
  
  // Step 2: If allowed, would fetch student profile
  console.log('\n[STEP 2] Student profile would be loaded');
  console.log(`   Student ID: ${studentId}`);
  console.log(`   Payment Amount: ${amountToCharge} EduCoins`);
  
  // Step 3: Process payment
  console.log('\n[STEP 3] Processing payment...');
  console.log(`   ✓ Deducting ${amountToCharge} EduCoins from student`);
  console.log(`   ✓ Recording transaction in blockchain`);
  console.log(`   ✓ Crediting canteen wallet`);
  
  console.log('\n✅ TRANSACTION COMPLETED SUCCESSFULLY');
  console.log('═'.repeat(50));
  
  return { success: true, amount: amountToCharge };
}

// Usage:
// await simulateCanteenTransaction('STU001', 50);

// ============================================================================
// EXAMPLE 4: Test week calculation
// ============================================================================

function showCurrentWeek() {
  const now = new Date();
  const day = now.getDay(); // 0=Sunday, 1=Monday, ..., 6=Saturday
  
  // Calculate Monday of current week
  const daysToMonday = day === 0 ? 6 : day - 1;
  const weekStart = new Date(now);
  weekStart.setDate(now.getDate() - daysToMonday);
  weekStart.setHours(0, 0, 0, 0);
  
  // Saturday of current week
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekStart.getDate() + 5);
  weekEnd.setHours(23, 59, 59, 999);
  
  console.log('\n📅 CURRENT WEEK CALCULATION');
  console.log('═'.repeat(50));
  console.log(`Today: ${now.toDateString()}`);
  console.log(`Week starts (Monday): ${weekStart.toDateString()} @ ${weekStart.toLocaleTimeString()}`);
  console.log(`Week ends (Saturday): ${weekEnd.toDateString()} @ ${weekEnd.toLocaleTimeString()}`);
  
  // Show all days in current week
  console.log('\nWeek days:');
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  for (let i = -daysToMonday; i <= 5; i++) {
    const date = new Date(now);
    date.setDate(now.getDate() + i);
    const dayName = days[date.getDay()];
    const included = date.getDay() !== 0 && date.getDay() !== 7 ? '✓' : '✗';
    console.log(`  ${included} ${dayName}: ${date.toDateString()}`);
  }
  console.log('═'.repeat(50));
}

// Usage:
// showCurrentWeek();

// ============================================================================
// EXAMPLE 5: Batch test multiple students
// ============================================================================

async function testMultipleStudents(studentIds) {
  console.log('\n🧪 BATCH TEST - Multiple Students');
  console.log('═'.repeat(50));
  
  const results = [];
  
  for (const studentId of studentIds) {
    console.log(`\n▶ Testing ${studentId}...`);
    const result = await checkCanteenLimit(studentId);
    results.push({ studentId, ...result });
  }
  
  console.log('\n📊 SUMMARY');
  console.log('─'.repeat(50));
  results.forEach(r => {
    const status = r.allowed ? '✅ ALLOWED' : '❌ BLOCKED';
    const count = r.transactionCount ? `${r.transactionCount}/2` : '—';
    console.log(`${r.studentId}: ${status} (${count})`);
  });
  console.log('═'.repeat(50));
  
  return results;
}

// Usage:
// await testMultipleStudents(['STU001', 'STU002', 'STU003', 'STU004']);

// ============================================================================
// EXAMPLE 6: Admin - Monitor weekly usage
// ============================================================================

async function monitorWeeklyUsage() {
  console.log('\n👨‍💼 ADMIN - WEEKLY USAGE MONITOR');
  console.log('═'.repeat(50));
  
  // Example of students who should be monitored
  const studentsToMonitor = ['STU001', 'STU002', 'STU003'];
  
  console.log(`\n📅 Week: Monday 12/29 - Saturday 1/4`);
  console.log('\nStudent Usage:');
  
  for (const studentId of studentsToMonitor) {
    const history = await getWeeklyTransactionHistory(studentId);
    
    if (history.count !== undefined) {
      const percentage = (history.count / 2) * 100;
      const bar = '█'.repeat(Math.round(percentage / 10)) + '░'.repeat(10 - Math.round(percentage / 10));
      const status = history.count >= 2 ? '🔴 LIMIT' : history.count === 1 ? '🟡 WARN' : '🟢 OK';
      
      console.log(`\n${studentId}: ${status}`);
      console.log(`  Usage: [${bar}] ${history.count}/2 (${percentage.toFixed(0)}%)`);
    }
  }
  
  console.log('\n═'.repeat(50));
}

// Usage:
// await monitorWeeklyUsage();

// ============================================================================
// EXAMPLE 7: Browser Console Integration
// ============================================================================

/*
To use these functions in the browser console of your canteen page:

1. Open browser DevTools (F12 or Ctrl+Shift+I)
2. Go to Console tab
3. Paste any of the function definitions above
4. Run: checkCanteenLimit('STU001')
5. Run: getWeeklyTransactionHistory('STU001')
6. Run: showCurrentWeek()

Example Console Commands:
─────────────────────────────────────────────────

// Check a specific student
await checkCanteenLimit('STU001');

// Show current week dates
showCurrentWeek();

// Test multiple students at once
await testMultipleStudents(['STU001', 'STU002', 'STU003']);

// Get detailed transaction history
await getWeeklyTransactionHistory('STU001');

// Monitor all weekly usage
await monitorWeeklyUsage();
*/

// ============================================================================
// EXAMPLE 8: cURL Commands for Command Line Testing
// ============================================================================

/*
Testing via cURL (Windows PowerShell):
──────────────────────────────────────

1. Check transaction limit:
   ─────────────────────────
   $body = @{ studentId = "STU001" } | ConvertTo-Json
   Invoke-WebRequest -Uri "http://localhost:5000/api/canteen-transactions/check-limit" `
     -Method POST `
     -Headers @{"Content-Type"="application/json"} `
     -Body $body

2. Get weekly transactions:
   ───────────────────────────
   Invoke-WebRequest -Uri "http://localhost:5000/api/canteen-transactions/weekly/STU001" `
     -Method GET

3. Check limit (alternative):
   ──────────────────────────
   curl -X POST http://localhost:5000/api/canteen-transactions/check-limit `
     -H "Content-Type: application/json" `
     -d '{"studentId": "STU001"}'

Expected Responses:
───────────────────
✅ Success (Allowed):
{
  "success": true,
  "allowed": true,
  "transactionCount": 1,
  "remainingTransactions": 1,
  "message": "Transaction allowed. You have made 1 of 2 transactions this week."
}

❌ Blocked (Limit Exceeded):
{
  "success": false,
  "allowed": false,
  "transactionCount": 2,
  "message": "Limit exceeded – weekly usage completed. Please try again next week."
}
*/

// ============================================================================
// EXAMPLE 9: Automated Test Suite (for testing framework)
// ============================================================================

/*
Jest/Mocha Test Suite Example:
──────────────────────────────

describe('Canteen Transaction Control System', () => {
  test('should allow transaction when count < 2', async () => {
    const result = await checkCanteenLimit('STU_UNDER_LIMIT');
    expect(result.allowed).toBe(true);
    expect(result.transactionCount).toBeLessThan(2);
  });

  test('should block transaction when count = 2', async () => {
    const result = await checkCanteenLimit('STU_AT_LIMIT');
    expect(result.allowed).toBe(false);
    expect(result.transactionCount).toBe(2);
  });

  test('should return correct week boundaries', () => {
    const week = getCurrentWeek();
    expect(week.start.getDay()).toBe(1); // Monday
    expect(week.end.getDay()).toBe(6);   // Saturday
  });

  test('should auto-reset on Monday', async () => {
    // Set system time to Sunday 23:59:59
    // Make transaction
    // Check limit (should be 1)
    
    // Set system time to Monday 00:00:01
    // Check limit (should be reset to 0)
    // Should allow new transaction
  });

  test('should only count completed transactions', async () => {
    // Create pending, failed, and completed transactions
    // Count should only include completed
  });
});
*/

console.log('✅ Canteen Transaction Control System - Test Examples Loaded');
console.log('Available functions:');
console.log('  - checkCanteenLimit(studentId)');
console.log('  - getWeeklyTransactionHistory(studentId)');
console.log('  - simulateCanteenTransaction(studentId, amount)');
console.log('  - showCurrentWeek()');
console.log('  - testMultipleStudents([...studentIds])');
console.log('  - monitorWeeklyUsage()');
console.log('\nRun any function in browser console with: await functionName()');
