import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vite';

const APP_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_DIR = path.resolve(APP_DIR, '..');
// Generated static assets (git-ignored), served at the app root and copied into dist/ (works offline).
const PUBLIC_DIR = path.join(APP_DIR, '.public');

/**
 * Copy the OpenCV.js asset (default plugin URL `assets/document-scanner/opencv.js`) and the shared test fixtures
 * (`assets/fixtures/`) into the public dir.
 */
function copyAssets(): void {
  const opencvDir = path.join(PUBLIC_DIR, 'assets/document-scanner');
  const fixturesDir = path.join(PUBLIC_DIR, 'assets/fixtures');
  fs.mkdirSync(opencvDir, { recursive: true });
  fs.rmSync(fixturesDir, { recursive: true, force: true });
  fs.mkdirSync(fixturesDir, { recursive: true });
  fs.copyFileSync(path.join(REPO_DIR, 'wasm/opencv.js'), path.join(opencvDir, 'opencv.js'));
  fs.copyFileSync(
    path.join(REPO_DIR, 'test/fixtures/ground-truth.json'),
    path.join(fixturesDir, 'ground-truth.json'),
  );
  fs.cpSync(path.join(REPO_DIR, 'test/fixtures/images'), path.join(fixturesDir, 'images'), { recursive: true });
}

export default defineConfig(() => {
  copyAssets();
  return {
    root: './src',
    publicDir: PUBLIC_DIR,
    build: {
      outDir: '../dist',
      minify: false,
      emptyOutDir: true,
    },
  };
});
