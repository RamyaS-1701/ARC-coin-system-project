const http = require('http');
const https = require('https');
const { URL } = require('url');

// Usage: node scripts/smoke-check-admin-app.cjs [baseUrl]
// Example: node scripts/smoke-check-admin-app.cjs http://localhost:5189

const base = process.argv[2] || process.env.DEV_URL || 'http://localhost:5173';
let target;
try {
  const u = new URL(base);
  // ensure no trailing slash
  u.pathname = '/admin/app';
  u.search = '';
  target = u.toString();
} catch (err) {
  console.error('Invalid URL:', base);
  process.exit(2);
}

console.log('Checking', target);

const lib = target.startsWith('https') ? https : http;

const req = lib.get(target, (res) => {
  const { statusCode, headers } = res;
  let body = '';
  res.setEncoding('utf8');
  res.on('data', (chunk) => (body += chunk));
  res.on('end', () => {
    const isHtml = /text\/html/.test(headers['content-type'] || '') || /<!doctype html/i.test(body) || /<div id="root"/i.test(body);

    if (statusCode === 200 && isHtml) {
      console.log('PASS: /admin/app returned HTML (status:', statusCode + ')');
      process.exit(0);
    }

    console.error('FAIL: Unexpected response');
    console.error('Status:', statusCode);
    console.error('Content-Type:', headers['content-type']);
    console.error('Body (first 400 chars):\n', body.slice(0, 400));
    process.exit(1);
  });
});

req.on('error', (err) => {
  console.error('ERR: Could not reach', target);
  console.error(err.message);
  process.exit(2);
});
