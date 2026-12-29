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

  const settle = async (n = 3) => {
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

  await page.evaluate(() => {
    window.__bay.state.autoDrift = false;
  });

  // Default postcard view with rowing boats
  await settle(3);
  await page.screenshot({ path: path.join(outDir, 'boats-postcard.png') });

  // Close-up tracking boat 0 from ~24m off its starboard side
  const snapBoat = async (boatIdx, preset, name) => {
    await page.evaluate(
      ({ idx, pre }) => {
        const b = window.__bay;
        if (pre) b.applyPreset(pre, false);
        b.tour.forceStop();
        b.state.autoDrift = false;
        b.state.autoDrift = false;
      },
      { idx: boatIdx, pre: preset }
    );
    // Read boat position & set camera in page each of several frames so boat stays framed
    const posInfo = await page.evaluate((idx) => {
      const b = window.__bay;
      return { u: null };
    }, boatIdx);
    void posInfo;
    // Find boat group via scene traversal (traditional boats have hull with vertexColors & 10.8m size)
    const coords = await page.evaluate((idx) => {
      const b = window.__bay;
      // Expose via uniform positions (uBoats) or find boat group: use scene children group with 6 boat children
      let boatsGroup = null;
      b.scene.traverse((o) => {
        if (o.type === 'Group' && o.children.length === 6 && o.children.every((c) => c.type === 'Group' && c.children.length > 5)) {
          boatsGroup = o;
        }
      });
      const boat = boatsGroup.children[idx];
      const p = boat.position;
      b.camera.position.set(p.x + 20, p.y + 9, p.z + 18);
      b.controls.target.set(p.x, p.y + 1.2, p.z);
      b.controls.update();
      b.camera.lookAt(b.controls.target);
      return [p.x, p.y, p.z];
    }, boatIdx);
    await settle(4);
    // Re-aim camera right before screenshot in case boat advanced between frames
    await page.evaluate(
      (c) => {
        const b = window.__bay;
        b.camera.position.set(c[0] + 20, c[1] + 8.5, c[2] + 18);
        b.controls.target.set(c[0], c[1] + 1.1, c[2]);
        b.controls.update();
        b.camera.lookAt(b.controls.target);
      },
      coords
    );
    await page.screenshot({ path: path.join(outDir, name) });
  };

  await snapBoat(0, null, 'boats-closeup-rowing.png');
  await snapBoat(2, 'lagoon', 'boats-closeup-canopy.png');

  // Night view with boats and glowing oar dips / wakes
  await page.evaluate(() => {
    const b = window.__bay;
    b.applyPreset('night', false);
    b.camera.position.set(0, 5.5, 10);
    b.controls.target.set(0, -2, -120);
    b.controls.update();
    b.camera.lookAt(b.controls.target);
  });
  await settle(5);
  await page.screenshot({ path: path.join(outDir, 'boats-night.png') });

  console.log(JSON.stringify({ errors }, null, 2));
  await browser.close();
})();
