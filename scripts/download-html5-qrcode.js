const https = require('https');
const fs = require('fs');
const path = require('path');

const url = 'https://unpkg.com/html5-qrcode@2.3.7/minified/html5-qrcode.min.js';
const outDir = path.join(__dirname, '..', 'public', 'libs');
const outFile = path.join(outDir, 'html5-qrcode.min.js');

fs.mkdirSync(outDir, { recursive: true });
console.log('Downloading', url);

https.get(url, (res) => {
  if (res.statusCode !== 200) {
    console.error('Failed to download, status code', res.statusCode);
    process.exit(1);
  }
  const file = fs.createWriteStream(outFile);
  res.pipe(file);
  file.on('finish', () => {
    file.close();
    console.log('Saved to', outFile);
  });
}).on('error', (err) => {
  console.error('Download error', err);
  process.exit(1);
});
