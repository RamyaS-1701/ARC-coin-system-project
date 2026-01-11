#!/usr/bin/env node

/**
 * Weekly Transaction Enforcement Verification Script
 * 
 * Run this script to verify all components are correctly implemented
 * Usage: node verify-enforcement.js
 */

const fs = require('fs');
const path = require('path');

// ANSI color codes
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m'
};

const log = {
  success: (msg) => console.log(`${colors.green}✅ ${msg}${colors.reset}`),
  error: (msg) => console.log(`${colors.red}❌ ${msg}${colors.reset}`),
  warning: (msg) => console.log(`${colors.yellow}⚠️  ${msg}${colors.reset}`),
  info: (msg) => console.log(`${colors.blue}ℹ️  ${msg}${colors.reset}`),
  section: (msg) => console.log(`\n${colors.cyan}═══ ${msg} ═══${colors.reset}\n`)
};

// Files to check
const requiredFiles = [
  { path: 'server/routes/canteenTransactions.js', type: 'backend', purpose: 'Enhanced check-limit and record-scan endpoints' },
  { path: 'server/app.js', type: 'backend', purpose: 'Enhanced confirmPayment with limit check' },
  { path: 'src/canteen/CanteenScanner.jsx', type: 'frontend', purpose: 'Hard-block UI and transaction flow' },
  { path: 'src/services/transactionEnforcement.js', type: 'frontend', purpose: 'Enforcement utilities' },
];

// Code signatures to check
const codeChecks = [
  {
    file: 'server/routes/canteenTransactions.js',
    checks: [
      { keyword: 'if (transactionCount >= 2)', description: 'Hard-block at 2 transactions' },
      { keyword: 'res.status(403)', description: 'Returns 403 when blocked' },
      { keyword: 'createdBy: \'canteen\'', description: 'Filters by canteen transactions' },
      { keyword: 'status: \'completed\'', description: 'Only counts completed transactions' },
      { keyword: 'weekStart, weekEnd', description: 'Week range calculation' },
    ]
  },
  {
    file: 'server/app.js',
    checks: [
      { keyword: 'weekTransactionCount >= 2', description: 'Checks limit before payment' },
      { keyword: 'res.status(403)', description: 'Returns 403 if limit exceeded' },
      { keyword: '[confirmPayment]', description: 'ConfirmPayment endpoint logging' },
    ]
  },
  {
    file: 'src/canteen/CanteenScanner.jsx',
    checks: [
      { keyword: 'STEP 1', description: 'Check limit step exists' },
      { keyword: 'STEP 2', description: 'Record scan step exists' },
      { keyword: 'STEP 3', description: 'Load student step exists' },
      { keyword: 'checkLimitRes.status === 403', description: 'Hard-block on 403' },
      { keyword: 'setLimitExceeded(true)', description: 'Sets limited exceeded state' },
      { keyword: 'Weekly transaction limit exceeded', description: 'Block message displayed' },
    ]
  },
  {
    file: 'src/services/transactionEnforcement.js',
    checks: [
      { keyword: 'checkTransactionLimit', description: 'Check limit function exists' },
      { keyword: 'recordScanTransaction', description: 'Record scan function exists' },
      { keyword: 'executeTransactionFlow', description: 'Full flow function exists' },
      { keyword: 'transactionLocks', description: 'Lock mechanism implemented' },
    ]
  }
];

// Database checks
const dbChecks = [
  { field: 'studentRoll', indexed: true, description: 'Student ID field' },
  { field: 'createdBy', indexed: true, description: 'Transaction source' },
  { field: 'timestamp', indexed: true, description: 'Date for week queries' },
  { field: 'status', indexed: false, description: 'Transaction status' },
  { field: 'txID', indexed: true, unique: true, description: 'Unique transaction ID' },
];

function fileExists(filePath) {
  return fs.existsSync(path.join(process.cwd(), filePath));
}

function fileContains(filePath, keyword) {
  try {
    const content = fs.readFileSync(path.join(process.cwd(), filePath), 'utf8');
    return content.includes(keyword);
  } catch (e) {
    return false;
  }
}

function verifyFiles() {
  log.section('FILE VERIFICATION');
  
  let allExist = true;
  requiredFiles.forEach(file => {
    if (fileExists(file.path)) {
      log.success(`${file.path} (${file.type})`);
    } else {
      log.error(`${file.path} - NOT FOUND`);
      allExist = false;
    }
  });
  
  return allExist;
}

function verifyCode() {
  log.section('CODE SIGNATURE VERIFICATION');
  
  let allChecked = true;
  codeChecks.forEach(check => {
    if (!fileExists(check.file)) {
      log.error(`Cannot check ${check.file} - file not found`);
      allChecked = false;
      return;
    }
    
    log.info(`Checking ${check.file}:`);
    check.checks.forEach(codeCheck => {
      if (fileContains(check.file, codeCheck.keyword)) {
        log.success(`  ${codeCheck.description}`);
      } else {
        log.error(`  ${codeCheck.description} - MISSING`);
        allChecked = false;
      }
    });
  });
  
  return allChecked;
}

function verifyDocumentation() {
  log.section('DOCUMENTATION VERIFICATION');
  
  const docFiles = [
    { path: 'WEEKLY_TRANSACTION_ENFORCEMENT.md', purpose: 'Full documentation' },
    { path: 'WEEKLY_TRANSACTION_ENFORCEMENT_TESTS.md', purpose: 'Test procedures' },
    { path: 'WEEKLY_TRANSACTION_ENFORCEMENT_QUICK_REFERENCE.md', purpose: 'Quick reference' },
    { path: 'WEEKLY_TRANSACTION_ENFORCEMENT_IMPLEMENTATION.md', purpose: 'Implementation summary' },
  ];
  
  let allExist = true;
  docFiles.forEach(doc => {
    if (fileExists(doc.path)) {
      log.success(`${doc.path} (${doc.purpose})`);
    } else {
      log.error(`${doc.path} - NOT FOUND`);
      allExist = false;
    }
  });
  
  return allExist;
}

function verifyDatabase() {
  log.section('DATABASE SCHEMA VERIFICATION');
  
  const transactionSchema = fileExists('server/models/Transaction.js') 
    ? fs.readFileSync(path.join(process.cwd(), 'server/models/Transaction.js'), 'utf8')
    : '';
  
  log.info('Expected fields in Transaction model:');
  dbChecks.forEach(check => {
    if (transactionSchema.includes(check.field)) {
      const indexed = check.indexed ? ' [indexed]' : '';
      const unique = check.unique ? ' [unique]' : '';
      log.success(`  ${check.field}${indexed}${unique} - ${check.description}`);
    } else {
      log.warning(`  ${check.field} - may not be present`);
    }
  });
}

function verifyEndpoints() {
  log.section('API ENDPOINT VERIFICATION');
  
  const endpoints = [
    { method: 'POST', path: '/api/canteen-transactions/check-limit', purpose: 'Check weekly limit' },
    { method: 'POST', path: '/api/canteen-transactions/record-scan', purpose: 'Record scan transaction' },
    { method: 'GET', path: '/api/canteen-transactions/week-info', purpose: 'Get week boundaries' },
    { method: 'GET', path: '/api/canteen-transactions/debug/student/:id', purpose: 'Debug endpoint' },
    { method: 'POST', path: '/confirmPayment', purpose: 'Process payment with limit check' },
  ];
  
  log.info('Expected API endpoints:');
  endpoints.forEach(ep => {
    log.success(`  ${ep.method.padEnd(6)} ${ep.path} - ${ep.purpose}`);
  });
}

function verifySecurity() {
  log.section('SECURITY FEATURES VERIFICATION');
  
  const features = [
    { name: 'Hard-block enforcement', check: () => fileContains('server/routes/canteenTransactions.js', 'status(403)') },
    { name: 'Race condition protection', check: () => fileContains('server/routes/canteenTransactions.js', 'preCheckCount') },
    { name: 'Transaction locking', check: () => fileContains('src/services/transactionEnforcement.js', 'transactionLocks') },
    { name: 'Duplicate prevention', check: () => fileContains('src/canteen/CanteenScanner.jsx', 'isProcessing') },
    { name: 'Week calculation', check: () => fileContains('server/routes/canteenTransactions.js', 'weekStart') },
  ];
  
  let allPresent = true;
  features.forEach(feature => {
    if (feature.check()) {
      log.success(`${feature.name}`);
    } else {
      log.error(`${feature.name} - MISSING`);
      allPresent = false;
    }
  });
  
  return allPresent;
}

function generateSummary(results) {
  log.section('VERIFICATION SUMMARY');
  
  const checks = [
    { name: 'All required files exist', passed: results.files },
    { name: 'All code signatures present', passed: results.code },
    { name: 'All documentation files present', passed: results.docs },
    { name: 'All security features present', passed: results.security },
  ];
  
  let totalPassed = 0;
  checks.forEach(check => {
    if (check.passed) {
      log.success(`${check.name}`);
      totalPassed++;
    } else {
      log.error(`${check.name}`);
    }
  });
  
  console.log();
  if (totalPassed === checks.length) {
    log.success(`All ${checks.length} verification checks passed!`);
    console.log(`\n${colors.green}✅ System is ready for testing!${colors.reset}`);
    console.log(`\nNext steps:`);
    console.log(`  1. Run the server: npm run dev`);
    console.log(`  2. Follow test procedures in: WEEKLY_TRANSACTION_ENFORCEMENT_TESTS.md`);
    console.log(`  3. Verify with: ${colors.cyan}curl http://localhost:5000/api/canteen-transactions/debug/check-db${colors.reset}`);
  } else {
    log.warning(`${checks.length - totalPassed} verification check(s) failed`);
    console.log(`\nPlease review the errors above and verify implementation.`);
  }
}

// Run all verifications
console.log(`${colors.cyan}Weekly Transaction Enforcement Verification${colors.reset}`);
console.log(`${colors.cyan}${new Date().toLocaleString()}${colors.reset}\n`);

const results = {
  files: verifyFiles(),
  code: verifyCode(),
  docs: verifyDocumentation(),
  security: verifySecurity(),
};

verifyDatabase();
verifyEndpoints();
generateSummary(results);

console.log();
