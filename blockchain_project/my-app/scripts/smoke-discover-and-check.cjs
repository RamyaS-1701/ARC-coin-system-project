const http = require('http');
const https = require('https');
const { URL } = require('url');

function checkUrl(target, timeout = 1500) {
  return new Promise((resolve) => {
    const lib = target.startsWith('https') ? https : http;
    const req = lib.get(target, (res) => {
      const { statusCode, headers } = res;
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => {
        const isHtml = /text\/html/.test(headers['content-type'] || '') || /<!doctype html/i.test(body) || /<div id="root"/i.test(body);
        resolve({ ok: statusCode === 200 && isHtml, statusCode, headers, body });
      });
    });
    req.on('error', () => resolve({ ok: false }));
    req.setTimeout(timeout, () => {
      req.destroy();
      resolve({ ok: false });
    });
  });
}

(async function main() {
  const start = 5173;
  const end = 5200;
  console.log(`Scanning ports ${start}-${end} for /admin/app...`);
  for (let port = start; port <= end; port++) {
    const target = `http://localhost:${port}/admin/app`;
    // eslint-disable-next-line no-await-in-loop
    const res = await checkUrl(target, 700);
    if (res.ok) {
      console.log(`FOUND: ${target} (status ${res.statusCode})`);
      console.log('PASS: /admin/app returned HTML');
      process.exit(0);
    }
  }
  console.error('Could not find a running dev server serving /admin/app on localhost (ports scanned).');
  console.error('You may need to run `npm run dev` and pass its URL to the smoke-check script.');
  process.exit(1);
})();
