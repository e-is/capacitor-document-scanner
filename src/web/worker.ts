/**
 * Web Worker entry point. Bundled as a classic (non-module) IIFE script by scripts/build-worker.mjs and embedded
 * as a string in the plugin (src/web/worker-source.ts), so the app has nothing but opencv.js to serve.
 *
 * Protocol (main thread -> worker):
 *   { id, type: 'init', opencvUrl }                   load OpenCV.js (importScripts), reply { id, result: true }
 *   { id, type: 'run', request: OperationRequest }    reply { id, result } or { id, error }
 */
import type { OpenCV } from './cv';
import { whenOpenCVReady } from './cv';
import type { OperationRequest } from './engine';
import { runOperation } from './engine';

interface WorkerScope {
  cv?: OpenCV;
  importScripts(...urls: string[]): void;
  postMessage(message: unknown): void;
  onmessage: ((event: MessageEvent) => void) | null;
}

const scope = self as unknown as WorkerScope;
let ready: Promise<{ cv: OpenCV }> | undefined;

function load(opencvUrl: string): Promise<{ cv: OpenCV }> {
  if (!ready) {
    ready = Promise.resolve().then(() => {
      checkWorkerSupport();
      // OpenCV.js UMD wrapper: in a worker, it sets `self.cv`
      scope.importScripts(opencvUrl);
      return whenOpenCVReady(scope.cv);
    });
  }
  return ready;
}

/**
 * Images are decoded and encoded with createImageBitmap + OffscreenCanvas 2D, missing in workers of older browsers
 * (e.g. Safari / iOS before 16.4): fail the init, so that the client falls back to the main thread.
 */
function checkWorkerSupport(): void {
  const ok =
    typeof createImageBitmap === 'function' &&
    typeof OffscreenCanvas !== 'undefined' &&
    !!new OffscreenCanvas(1, 1).getContext('2d');
  if (!ok) throw new Error('createImageBitmap or OffscreenCanvas 2D is not available in workers');
}

scope.onmessage = async (event: MessageEvent) => {
  const { id, type } = event.data ?? {};
  try {
    if (type === 'init') {
      await load(event.data.opencvUrl);
      scope.postMessage({ id, result: true });
    } else if (type === 'run') {
      if (!ready) throw new Error('OpenCV.js not initialized');
      const { cv } = await ready;
      const result = await runOperation(cv, event.data.request as OperationRequest);
      scope.postMessage({ id, result });
    } else {
      throw new Error(`Unknown message type ${type}`);
    }
  } catch (e) {
    scope.postMessage({ id, error: e instanceof Error ? e.message : String(e) });
  }
};
