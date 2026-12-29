const puppeteer = require('puppeteer-core');
(async () => {
  const browser = await puppeteer.launch({
    executablePath: '/snap/bin/chromium',
    headless: true,
    args: ['--use-angle=swiftshader', '--ignore-gpu-blocklist']
  });
  const page = await browser.newPage();
  await page.setContent('<canvas id="c"></canvas>');
  const info = await page.evaluate(() => {
    const gl = document.getElementById('c').getContext('webgl2');
    if (!gl) return 'no webgl2';
    return { version: gl.getParameter(gl.VERSION), renderer: gl.getParameter(gl.RENDERER) };
  });
  console.log(JSON.stringify(info));
  await browser.close();
})();
