const puppeteer = require('puppeteer-core');
const path = require('path');

// Usage: node scripts/shoot.cjs golden out.png [extraQuery] [width] [height]
const preset = process.argv[2] || 'golden';
const out = process.argv[3] || path.join(__dirname, `../shots/${preset}.png`);
const extraQuery = process.argv[4] || '';
const width = parseInt(process.argv[5] || '1280', 10);
const height = parseInt(process.argv[6] || '720', 10);

(async () => {
  const browser = await puppeteer.launch({
    executablePath: '/snap/bin/chromium',
    headless: true,
    protocolTimeout: 180000,
    args: ['--use-angle=swiftshader', '--ignore-gpu-blocklist', '--window-size=' + width + ',' + height],
  });
  const page = await browser.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: 1 });

  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') {
      const t = msg.text();
      errors.push(`[${msg.type()}] ${t}`);
    }
  });
  page.on('pageerror', (err) => errors.push('[pageerror] ' + err.message));

  const url = `http://localhost:5173/?preset=${preset}${extraQuery ? '&' + extraQuery : ''}`;
  console.log('Loading', url);
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });

  try {
    await page.waitForFunction('window.__bayReady === true', { timeout: 120000 });
  } catch (e) {
    console.log('Timeout waiting for bayReady');
  }

  // Let a couple more frames settle
  await new Promise((r) => setTimeout(r, 800));

  const fs = require('fs');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await page.screenshot({ path: out });
  console.log('Saved', out);

  if (errors.length) {
    console.log('CONSOLE ISSUES:\n' + errors.slice(0, 20).join('\n---\n'));
  } else {
    console.log('No console errors/warnings.');
  }

  await browser.close();
})();
