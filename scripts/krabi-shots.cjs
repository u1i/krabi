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

  const waitFrames = async (n = 3) => {
    await page.evaluate(
      (count) =>
        new Promise((resolve) => {
          let i = 0;
          const step = () => (++i >= count ? resolve() : requestAnimationFrame(step));
          requestAnimationFrame(step);
        }),
      n
    );
  };

  // 1. Default postcard view
  await waitFrames(2);
  await page.screenshot({ path: path.join(outDir, 'new-krabi-default.png') });

  // Helper to place camera directly (disable tour & transitions)
  const setCam = async (pos, target) => {
    await page.evaluate(
      ({ p, t }) => {
        const b = window.__bay;
        b.tour.forceStop();
        b.state.autoDrift = false;
        b.camera.position.set(...p);
        b.controls.target.set(...t);
        b.controls.update();
        b.camera.lookAt(b.controls.target);
      },
      { p: pos, t: target }
    );
    await waitFrames(3);
  };

  await setCam([-15, 22, -440], [-85, 92, -760]);
  await page.screenshot({ path: path.join(outDir, 'new-krabi-hero-close.png') });

  await setCam([30, 22, -330], [128, 58, -540]);
  await page.screenshot({ path: path.join(outDir, 'new-krabi-stack-close.png') });

  await setCam([-175, 68, -305], [-295, 5, -472]);
  await page.screenshot({ path: path.join(outDir, 'new-krabi-sandbar.png') });

  // Lagoon midday preset to check bright turquoise water & grey limestone
  await page.evaluate(() => {
    window.__bay.applyPreset('lagoon', true);
    window.__bay.snapCameraToPreset('lagoon');
  });
  await waitFrames(3);
  await page.screenshot({ path: path.join(outDir, 'new-krabi-lagoon.png') });

  console.log(JSON.stringify({ errors }, null, 2));
  await browser.close();
})();
