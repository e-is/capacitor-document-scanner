// Test app of @sumaris-net/capacitor-document-scanner (UI in French, code in English).
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { Capacitor } from '@capacitor/core';
import { DocumentScanner, ScannerInstallState } from '@sumaris-net/capacitor-document-scanner';

const $ = (id) => document.getElementById(id);
const isNative = Capacitor.isNativePlatform();

const INSTALL_STATES = {
  [ScannerInstallState.UNKNOWN]: 'inconnu',
  [ScannerInstallState.PENDING]: 'en attente',
  [ScannerInstallState.DOWNLOADING]: 'téléchargement',
  [ScannerInstallState.CANCELED]: 'annulé',
  [ScannerInstallState.COMPLETED]: 'terminé',
  [ScannerInstallState.FAILED]: 'échec',
  [ScannerInstallState.INSTALLING]: 'installation',
  [ScannerInstallState.DOWNLOAD_PAUSED]: 'téléchargement en pause',
};

const REASONS = {
  'unsupported-platform': 'plateforme non prise en charge (web / Electron)',
  'play-services-missing': 'services Google Play absents ou trop anciens',
  'module-not-installed': 'module non installé (utilisez « Installer le scanner »)',
  'unsupported-device': 'appareil non pris en charge (mémoire insuffisante, ou pas de caméra : simulateur iOS)',
};

/** Current source image and corners (pixels of the oriented image). */
const state = {
  sourceUri: null, // URI given to the plugin
  sourceName: '',
  width: 0,
  height: 0,
  corners: null,
  warped: null, // ImageResult
  enhanced: null, // EnhancePageResult
  timings: [],
};

// ---------------------------------------------------------------- helpers

function log(message, error) {
  const line = `${new Date().toLocaleTimeString('fr-FR')}  ${message}${error ? ` : ${error.message ?? error}` : ''}`;
  $('log').textContent = `${line}\n${$('log').textContent}`;
  if (error) console.error(message, error);
}

function setStatus(el, text, kind) {
  el.textContent = text;
  el.className = `status${kind ? ` ${kind}` : ''}`;
}

/** URL usable by an <img> or fetch() for a URI returned by the plugin (file:// on Android, blob: on the web). */
function displayUrl(uri) {
  return isNative ? Capacitor.convertFileSrc(uri) : uri;
}

function formatMs(ms) {
  return ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(2)} s`;
}

async function timed(step, fn, detail) {
  const t0 = performance.now();
  try {
    const result = await fn();
    const ms = performance.now() - t0;
    state.timings.push({ step, ms, detail: detail ? detail(result) : '' });
    renderTimings();
    log(`${step} : ${formatMs(ms)}`);
    return result;
  } catch (e) {
    log(`${step} en échec`, e);
    throw e;
  }
}

function renderTimings() {
  $('timings').replaceChildren(
    ...state.timings.map(({ step, ms, detail }) => {
      const tr = document.createElement('tr');
      for (const text of [step, formatMs(ms), detail]) {
        const td = document.createElement('td');
        td.textContent = text;
        tr.append(td);
      }
      return tr;
    }),
  );
}

function withBusy(button, fn) {
  return async () => {
    button.disabled = true;
    try {
      await fn();
    } catch {
      // already logged
    } finally {
      button.disabled = false;
    }
  };
}

// ---------------------------------------------------------------- availability and install

async function checkAvailability() {
  const res = await DocumentScanner.isScannerAvailable();
  if (res.available) setStatus($('availability'), 'Disponible', 'ok');
  else setStatus($('availability'), `Indisponible : ${REASONS[res.reason] ?? res.reason ?? 'raison inconnue'}`, 'err');
  log(`isScannerAvailable : ${JSON.stringify(res)}`);
}

async function installScanner() {
  $('install-progress').hidden = false;
  $('install-progress').value = 0;
  setStatus($('install-state'), 'Installation…');
  try {
    await DocumentScanner.installScanner();
    setStatus($('install-state'), 'Scanner installé', 'ok');
  } catch (e) {
    setStatus($('install-state'), `Échec : ${e.message ?? e}`, 'err');
    throw e;
  }
}

DocumentScanner.addListener('scannerInstallProgress', (event) => {
  $('install-progress').hidden = false;
  $('install-progress').value = event.progress;
  setStatus($('install-state'), `${INSTALL_STATES[event.state] ?? event.state} — ${event.progress} %`);
}).catch(() => {
  // addListener is not available on every platform
});

// ---------------------------------------------------------------- ML Kit scanner

async function scan() {
  setStatus($('scan-status'), 'Scan en cours…');
  const res = await timed('Scanner natif', () =>
    DocumentScanner.scanDocument({
      scannerMode: $('scan-mode').value,
      pageLimit: Number($('scan-page-limit').value) || undefined,
      galleryImportAllowed: $('scan-gallery').checked,
      resultFormats: 'JPEG',
    }),
  );
  const pages = res.pages ?? [];
  setStatus($('scan-status'), `${pages.length} page(s) scannée(s)`, 'ok');
  $('scan-pages').replaceChildren(
    ...pages.map((uri, i) => {
      const li = document.createElement('li');
      const img = document.createElement('img');
      img.src = displayUrl(uri);
      img.alt = `Page ${i + 1}`;
      const button = document.createElement('button');
      button.textContent = `Améliorer la page ${i + 1}`;
      button.addEventListener(
        'click',
        withBusy(button, () => enhanceScannedPage(uri, i)),
      );
      li.append(img, button);
      return li;
    }),
  );
}

async function enhanceScannedPage(uri, index) {
  state.timings = [];
  state.warped = { uri, width: 0, height: 0 };
  const res = await timed('Amélioration', () => DocumentScanner.enhancePage({ uri }), qualityDetail);
  state.enhanced = res;
  showResult(`Page scannée ${index + 1}`, uri);
}

// ---------------------------------------------------------------- OpenCV fallback: sources

async function loadSource(uri, name) {
  state.sourceUri = uri;
  state.sourceName = name;
  state.warped = null;
  state.enhanced = null;
  state.timings = [];
  renderTimings();
  $('section-result').hidden = true;
  const img = $('editor-image');
  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = () => reject(new Error(`image illisible : ${name}`));
    img.src = displayUrl(uri);
  });
  // Browsers apply the EXIF orientation by default (image-orientation: from-image), like the plugin
  state.width = img.naturalWidth;
  state.height = img.naturalHeight;
  setCorners(fullImageCorners());
  $('editor').hidden = false;
  setStatus($('source-info'), `${name} — ${state.width} × ${state.height}`);
  setStatus($('detect-info'), '');
  log(`Image chargée : ${name} (${state.width} × ${state.height})`);
}

async function takePhoto() {
  const photo = await Camera.getPhoto({
    source: CameraSource.Prompt, // camera or gallery
    resultType: CameraResultType.Uri,
    quality: 95,
    correctOrientation: false,
  });
  // photo.path: file:// URI readable by the native plugin
  await loadSource(photo.path ?? photo.webPath, 'Photo');
}

async function pickFile(file) {
  await loadSource(URL.createObjectURL(file), file.name);
}

async function loadFixtures() {
  try {
    const gt = await (await fetch('assets/fixtures/ground-truth.json')).json();
    const select = $('fixture-select');
    for (const name of Object.keys(gt).sort()) {
      const option = document.createElement('option');
      option.value = name;
      option.textContent = `${name}${gt[name].found ? '' : ' (sans page)'}`;
      select.append(option);
    }
  } catch (e) {
    log('Images de test indisponibles', e);
  }
}

async function loadFixture(name) {
  if (!name) return;
  // Web only: the native plugin reads file:// and content:// URIs, not the app's bundled web assets
  await loadSource(new URL(`assets/fixtures/images/${name}`, document.baseURI).href, name);
}

// ---------------------------------------------------------------- corner editor

function fullImageCorners() {
  const w = state.width - 1;
  const h = state.height - 1;
  return [
    { x: 0, y: 0 },
    { x: w, y: 0 },
    { x: w, y: h },
    { x: 0, y: h },
  ];
}

function setCorners(corners) {
  state.corners = corners.map((p) => ({ x: p.x, y: p.y }));
  renderCorners();
}

function renderCorners() {
  if (!state.corners) return;
  const img = $('editor-image');
  const sx = img.clientWidth / state.width;
  const sy = img.clientHeight / state.height;
  const handles = document.querySelectorAll('#editor .handle');
  state.corners.forEach((p, i) => {
    handles[i].style.left = `${p.x * sx}px`;
    handles[i].style.top = `${p.y * sy}px`;
  });
  const svg = $('editor-overlay');
  svg.setAttribute('viewBox', `0 0 ${img.clientWidth} ${img.clientHeight}`);
  $('editor-polygon').setAttribute('points', state.corners.map((p) => `${p.x * sx},${p.y * sy}`).join(' '));
}

function initHandles() {
  for (const handle of document.querySelectorAll('#editor .handle')) {
    const index = Number(handle.dataset.index);
    handle.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      handle.setPointerCapture(event.pointerId);
      handle.classList.add('dragging');
    });
    handle.addEventListener('pointermove', (event) => {
      if (!handle.hasPointerCapture(event.pointerId)) return;
      const rect = $('editor-image').getBoundingClientRect();
      const x = ((event.clientX - rect.left) / rect.width) * state.width;
      const y = ((event.clientY - rect.top) / rect.height) * state.height;
      state.corners[index] = {
        x: Math.min(state.width - 1, Math.max(0, x)),
        y: Math.min(state.height - 1, Math.max(0, y)),
      };
      renderCorners();
    });
    const end = (event) => {
      if (handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId);
      handle.classList.remove('dragging');
    };
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  }
  window.addEventListener('resize', renderCorners);
  new ResizeObserver(renderCorners).observe($('editor-image'));
}

// ---------------------------------------------------------------- OpenCV fallback: steps

function requireSource() {
  if (!state.sourceUri) {
    log('Choisissez d’abord une image');
    throw new Error('no source');
  }
}

async function detect() {
  requireSource();
  const res = await timed(
    'Détection',
    () => DocumentScanner.detectPage({ uri: state.sourceUri }),
    (r) => `trouvée : ${r.found ? 'oui' : 'non'}, surface ${(r.areaRatio * 100).toFixed(1)} %`,
  );
  setCorners(res.corners);
  setStatus(
    $('detect-info'),
    res.found
      ? `Page détectée (${(res.areaRatio * 100).toFixed(1)} % de l’image). Ajustez les coins si besoin.`
      : 'Aucune page détectée : placez les coins à la main.',
    res.found ? 'ok' : 'err',
  );
}

async function warp() {
  requireSource();
  const paperFormat = $('opt-a4').checked ? 'A4' : 'auto';
  state.warped = await timed(
    'Redressement',
    () => DocumentScanner.warpPage({ uri: state.sourceUri, corners: state.corners, paperFormat }),
    (r) => `${r.width} × ${r.height} (${paperFormat})`,
  );
  state.enhanced = null;
  showResult('Redressé', state.warped.uri);
}

async function enhance() {
  requireSource();
  if (!state.warped) await warp();
  state.enhanced = await timed('Amélioration', () => DocumentScanner.enhancePage({ uri: state.warped.uri }), qualityDetail);
  showResult('Redressé', state.warped.uri);
}

async function runAll() {
  requireSource();
  state.timings = [];
  await detect();
  await warp();
  await enhance();
}

function qualityDetail(r) {
  const q = r.quality;
  return `${r.width} × ${r.height}, netteté ${q.sharpness.toFixed(0)}, reflets ${(q.glareRatio * 100).toFixed(2)} %`;
}

// ---------------------------------------------------------------- result

function showResult(beforeLabel, beforeUri) {
  $('section-result').hidden = false;
  $('caption-before').textContent = beforeLabel;
  $('img-before').src = displayUrl(beforeUri);
  const enhanced = state.enhanced;
  $('img-after').src = enhanced ? displayUrl(enhanced.uri) : '';
  $('caption-after').textContent = enhanced ? `Amélioré — ${enhanced.width} × ${enhanced.height}` : 'Amélioré (pas encore)';
  $('btn-download').disabled = !enhanced && !state.warped;
  $('btn-share').disabled = $('btn-download').disabled;
  renderFlags();
  applyZoom();
}

function renderFlags() {
  const q = state.enhanced?.quality;
  if (!q) {
    $('flags').replaceChildren();
    return;
  }
  const flag = (bad, okText, badText) => {
    const span = document.createElement('span');
    span.className = `flag ${bad ? 'bad' : 'ok'}`;
    span.textContent = bad ? badText : okText;
    return span;
  };
  $('flags').replaceChildren(
    flag(q.blurry, `Nette (${q.sharpness.toFixed(0)})`, `Floue (${q.sharpness.toFixed(0)})`),
    flag(q.glare, 'Pas de reflet', `Reflets (${(q.glareRatio * 100).toFixed(1)} %)`),
    flag(q.tooSmall, 'Résolution suffisante', 'Résolution trop faible'),
  );
}

/** Zoom 100 % = whole image fitted in the viewport. */
function applyZoom() {
  const zoom = Number($('zoom').value) / 100;
  $('zoom-value').textContent = `${Math.round(zoom * 100)} %`;
  for (const id of ['img-before', 'img-after']) {
    const img = $(id);
    const set = () => {
      if (img.naturalWidth) img.style.width = `${img.naturalWidth * zoom * fitScale(img)}px`;
    };
    if (img.complete) set();
    else img.onload = set;
  }
}

function fitScale(img) {
  const viewport = img.parentElement;
  return Math.min(1, (viewport.clientWidth - 2) / img.naturalWidth, (viewport.clientHeight - 2) / img.naturalHeight);
}

function syncScroll(a, b) {
  let lock = false;
  a.addEventListener('scroll', () => {
    if (lock) return;
    lock = true;
    b.scrollLeft = a.scrollLeft;
    b.scrollTop = a.scrollTop;
    requestAnimationFrame(() => (lock = false));
  });
}

function currentOutput() {
  const result = state.enhanced ?? state.warped;
  const base = (state.sourceName || 'document').replace(/\.[^.]+$/, '');
  return { uri: result.uri, name: `${base}-${state.enhanced ? 'ameliore' : 'redresse'}.jpg` };
}

async function download() {
  const { uri, name } = currentOutput();
  const blob = await (await fetch(displayUrl(uri))).blob();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

async function share() {
  const { uri, name } = currentOutput();
  const blob = await (await fetch(displayUrl(uri))).blob();
  const file = new File([blob], name, { type: 'image/jpeg' });
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: name });
  } else {
    log('Partage non pris en charge ici : utilisez « Télécharger »');
  }
}

// ---------------------------------------------------------------- init

function init() {
  $('platform').textContent = Capacitor.getPlatform();
  $('btn-camera').hidden = !isNative;
  // Native: the plugin cannot read the bundled web assets, use the camera or the file picker (content://)
  $('fixture-select').closest('label').hidden = isNative;
  $('file-input').closest('label').hidden = isNative;
  $('btn-check').addEventListener('click', withBusy($('btn-check'), checkAvailability));
  $('btn-install').addEventListener('click', withBusy($('btn-install'), installScanner));
  $('btn-scan').addEventListener('click', withBusy($('btn-scan'), scan));
  $('btn-camera').addEventListener('click', withBusy($('btn-camera'), takePhoto));
  $('file-input').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) pickFile(file).catch((err) => log('Chargement impossible', err));
  });
  $('fixture-select').addEventListener('change', (e) =>
    loadFixture(e.target.value).catch((err) => log('Chargement impossible', err)),
  );
  $('btn-detect').addEventListener('click', withBusy($('btn-detect'), detect));
  $('btn-warp').addEventListener('click', withBusy($('btn-warp'), warp));
  $('btn-enhance').addEventListener('click', withBusy($('btn-enhance'), enhance));
  $('btn-all').addEventListener('click', withBusy($('btn-all'), runAll));
  $('btn-reset-corners').addEventListener('click', () => state.sourceUri && setCorners(fullImageCorners()));
  $('zoom').addEventListener('input', applyZoom);
  $('btn-download').addEventListener('click', withBusy($('btn-download'), download));
  $('btn-share').addEventListener('click', withBusy($('btn-share'), share));
  syncScroll($('viewport-before'), $('viewport-after'));
  syncScroll($('viewport-after'), $('viewport-before'));
  initHandles();
  loadFixtures();
  checkAvailability().catch((e) => log('isScannerAvailable en échec', e));
}

init();
