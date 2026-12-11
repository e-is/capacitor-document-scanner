#!/usr/bin/env node
/**
 * Browser test of the real web implementation (dist/, built by `npm run build`): Chromium (Playwright) loads
 * test/browser/index.html, then runs detectPage / warpPage / enhancePage through the Capacitor plugin on every
 * fixture, with the Web Worker and on the main thread. Checks the EXIF orientation handling of the browser decoder
 * (createImageBitmap) on the fixture stored with an EXIF orientation.
 *
 * Usage: npm run test:browser   (Playwright browsers must be installed; set CHROMIUM_PATH to use another binary)
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { chromium, webkit } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const GT = JSON.parse(fs.readFileSync(path.join(ROOT, 'test/fixtures/ground-truth.json'), 'utf8'));
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.json': 'application/json',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  let file = path.join(ROOT, decodeURIComponent(url.pathname));
  // dist/esm (tsc) uses extensionless relative imports, resolved by bundlers: emulate it
  if ((!fs.existsSync(file) || fs.statSync(file).isDirectory()) && fs.existsSync(`${file}.js`)) file = `${file}.js`;
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404).end();
    return;
  }
  const headers = { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream' };
  // CSP=<policy>: check the plugin under an app Content Security Policy ('{origin}' = this server)
  if (process.env.CSP && file.endsWith('.html'))
    headers['Content-Security-Policy'] = process.env.CSP.replaceAll('{origin}', base);
  res.writeHead(200, headers);
  fs.createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;

// BROWSER=webkit: Safari's engine (iOS runs the web implementation in WKWebView)
const browserName = process.env.BROWSER ?? 'chromium';
const browser =
  browserName === 'webkit'
    ? await webkit.launch(process.env.WEBKIT_PATH ? { executablePath: process.env.WEBKIT_PATH } : {})
    : await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
console.log(`Browser: ${browserName} ${browser.version()}`);
let failures = 0;
const check = (ok, message) => {
  if (!ok) failures++;
  console.log(`${ok ? '  ok  ' : '  FAIL'} ${message}`);
};

try {
  for (const worker of [true, false]) {
    const page = await browser.newPage();
    page.on('pageerror', (e) => check(false, `page error: ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && console.log('  console:', m.text()));
    await page.goto(`${base}/test/browser/index.html?worker=${worker ? 1 : 0}`);
    await page.waitForFunction(() => window.harnessReady === true);
    console.log(`\n# ${worker ? 'Web Worker' : 'main thread'}`);
    const availability = await page.evaluate(() => window.DocumentScanner.isScannerAvailable());
    check(availability.available === false && availability.reason === 'unsupported-platform', 'isScannerAvailable');
    const scanError = await page.evaluate(() =>
      window.DocumentScanner.scanDocument().then(
        () => 'resolved',
        (e) => e.code,
      ),
    );
    check(scanError === 'UNAVAILABLE', `scanDocument rejects with UNAVAILABLE (${scanError})`);

    for (const [file, gt] of Object.entries(GT)) {
      const t0 = Date.now();
      const r = await page.evaluate(
        async ({ uri, gt }) => {
          const S = window.DocumentScanner;
          const detect = await S.detectPage({ uri });
          const out = { detect };
          if (gt.corners) {
            const corners = gt.corners.map(([x, y]) => ({ x, y }));
            const warp = await S.warpPage({ uri, corners, paperFormat: gt.warp?.paperFormat ?? 'auto' });
            const enhance = await S.enhancePage({ uri: warp.uri });
            // the outputs are JPEG blob: URLs
            const blob = await (await fetch(enhance.uri)).blob();
            out.warp = { width: warp.width, height: warp.height, blobUrl: warp.uri.startsWith('blob:') };
            out.enhance = { width: enhance.width, height: enhance.height, quality: enhance.quality, type: blob.type };
            URL.revokeObjectURL(warp.uri);
            URL.revokeObjectURL(enhance.uri);
          }
          return out;
        },
        { uri: `/test/fixtures/images/${file}`, gt },
      );
      const ms = Date.now() - t0;
      const d = r.detect;
      let ok = d.found === gt.found;
      let detail = `found=${d.found}`;
      if (ok && gt.corners) {
        const diag = Math.hypot(d.width, d.height);
        const err = Math.max(...d.corners.map((p, i) => Math.hypot(p.x - gt.corners[i][0], p.y - gt.corners[i][1])));
        ok = err <= (gt.synthetic ? 0.01 : 0.02) * diag;
        detail += ` max corner error ${err.toFixed(1)} px (${((100 * err) / diag).toFixed(2)} % of diagonal)`;
      }
      check(ok, `${file}: detectPage ${d.width}x${d.height} ${detail}`);
      if (r.warp) {
        const exp = gt.warp;
        check(
          r.warp.blobUrl &&
            (!exp || (Math.abs(r.warp.width - exp.width) <= 1 && Math.abs(r.warp.height - exp.height) <= 1)),
          `${file}: warpPage ${r.warp.width}x${r.warp.height}`,
        );
        const q = r.enhance.quality;
        let flagsOk = r.enhance.type === 'image/jpeg';
        for (const flag of ['blurry', 'glare', 'tooSmall']) {
          if (gt.flags?.[flag] !== undefined && q[flag] !== gt.flags[flag]) flagsOk = false;
        }
        check(
          flagsOk,
          `${file}: enhancePage sharpness ${q.sharpness.toFixed(0)} glare ${q.glareRatio.toFixed(3)} tooSmall ${q.tooSmall} (${ms} ms)`,
        );
      }
    }
    const kind = await page.evaluate(() => window.getBackendKind());
    check(kind === (worker ? 'worker' : 'main-thread'), `backend: ${kind}`);
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
console.log(failures ? `\n${failures} failure(s)` : '\nAll browser checks passed');
process.exit(failures ? 1 : 0);
