const puppeteer = require('puppeteer-core');
const path = require('path');

(async () => {
  const browser = await puppeteer.launch({
    executablePath: '/snap/bin/chromium',
    headless: true,
    protocolTimeout: 240000,
    args: ['--use-angle=swiftshader', '--ignore-gpu-blocklist'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });

  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });

  await page.goto('http://localhost:5173/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction('window.__bayReady === true', { timeout: 120000 });

  const outDir = path.join(__dirname, '../shots');

  // 1. Default Krabi coastline view (collapsed dock visible)
  await page.screenshot({ path: path.join(outDir, 'krabi-default.png') });

  // 2. Expanded panel view of arch
  await page.click('#collapseBtn');
  await page.evaluate(() => {
    window.__bay.tour.forceStop();
  });
  await new Promise((r) => setTimeout(r, 300));
  await page.screenshot({ path: path.join(outDir, 'krabi-expanded.png') });
  await page.click('#collapseBtn');

  // Tour key moments via seek + disable drift interference by letting tour own camera
  const tourPoints = [
    ['tour-1-arch-approach', 0.192],
    ['tour-2-in-arch', 0.219],
    ['tour-3-bay-sweep', 0.40],
    ['tour-4-behind-hero', 0.53],
    ['tour-5-pier-pass', 0.83],
  ];
  for (const [name, u] of tourPoints) {
    await page.evaluate((uu) => window.__bay.tour.seek(uu), u);
    await new Promise((r) => setTimeout(r, 350));
    await page.screenshot({ path: path.join(outDir, `${name}.png`) });
  }

  // Test stop button restores OrbitControls and label toggles
  const labelDuring = await page.evaluate(() => document.getElementById('tourBtn').textContent);
  await page.click('#tourBtn'); // Stop tour
  await page.evaluate(() => {
    for (let i = 0; i < 30; i++) window.__bay.tour.update(0.05);
  });
  await new Promise((r) => setTimeout(r, 300));
  const after = await page.evaluate(() => ({
    label: document.getElementById('tourBtn').textContent,
    controlsEnabled: window.__bay.controls.enabled,
    active: window.__bay.tour.active,
  }));

  console.log(JSON.stringify({ labelDuring, after, errors }, null, 2));
  await browser.close();
})();
