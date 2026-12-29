const puppeteer = require('puppeteer-core');

(async () => {
  const browser = await puppeteer.launch({
    executablePath: '/snap/bin/chromium',
    headless: true,
    protocolTimeout: 180000,
    args: ['--use-angle=swiftshader', '--ignore-gpu-blocklist'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 960, height: 540 });

  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.goto('http://localhost:5173/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction('window.__bayReady === true', { timeout: 120000 });

  // Click each preset button and wait a couple frames
  for (const preset of ['sunset', 'lagoon', 'night', 'golden']) {
    await page.click(`button[data-preset="${preset}"]`);
    await new Promise((r) => setTimeout(r, 500));
  }

  // Move sliders via input events
  await page.evaluate(() => {
    const set = (id, v) => {
      const el = document.getElementById(id);
      el.value = v;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    set('sunElev', 18);
    set('bio', 1.4);
    set('swell', 1.5);
    set('speed', 1.8);
  });

  const collapsedByDefault = await page.evaluate(() =>
    document.getElementById('panel').classList.contains('collapsed')
  );
  await page.click('#collapseBtn');
  const expandedAfterClick = await page.evaluate(() =>
    !document.getElementById('panel').classList.contains('collapsed')
  );
  await page.click('#orbitBtn');
  await page.click('#orbitBtn');
  await page.keyboard.press('v');
  await new Promise((r) => setTimeout(r, 400));
  await page.keyboard.press('h');
  const hudHidden = await page.evaluate(() => document.getElementById('hud').classList.contains('hidden'));
  await page.keyboard.press('h');
  const hudRestored = await page.evaluate(() => !document.getElementById('hud').classList.contains('hidden'));

  const finalState = await page.evaluate(() => ({ ...window.__bay.state }));
  console.log(JSON.stringify({ collapsedByDefault, expandedAfterClick, hudHidden, hudRestored, finalState, errors }, null, 2));
  await browser.close();
  if (errors.length || !hudHidden || !hudRestored || !collapsedByDefault || !expandedAfterClick) process.exit(1);
})();
