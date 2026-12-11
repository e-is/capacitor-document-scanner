/**
 * Runs the OpenCV operations in a Web Worker when possible, else on the main thread.
 * OpenCV.js is loaded lazily, once.
 */
import { getDocumentScannerWebConfig } from './config';
import type { OpenCV } from './cv';
import { whenOpenCVReady } from './cv';
import { runOperation } from './engine';
import type { OperationRequest, OperationResult } from './engine';
import { WORKER_SOURCE } from './worker-source';

interface Backend {
  run(request: OperationRequest): Promise<OperationResult>;
}

/** Absolute URL of opencv.js (a worker created from a blob: URL cannot resolve relative URLs). */
export function resolveOpencvUrl(url: string): string {
  const base = typeof document !== 'undefined' ? document.baseURI : self.location.href;
  return new URL(url, base).href;
}

class WorkerBackend implements Backend {
  private nextId = 1;
  private pending = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void }>();

  private constructor(private worker: Worker) {
    worker.onmessage = (event: MessageEvent) => {
      const { id, result, error } = event.data ?? {};
      const p = this.pending.get(id);
      if (!p) return;
      this.pending.delete(id);
      if (error !== undefined) p.reject(new Error(error));
      else p.resolve(result);
    };
    worker.onerror = (event: ErrorEvent) => {
      const error = new Error(event.message || 'Document scanner worker error');
      this.pending.forEach((p) => p.reject(error));
      this.pending.clear();
    };
  }

  static async create(opencvUrl: string): Promise<WorkerBackend> {
    // The worker tries the OpenCV.js URL itself first (allowed by a Content Security Policy that allows the script),
    // then a copy fetched by the main thread, as a blob: URL: for app schemes not served to workers (e.g.
    // capacitor:// in iOS WKWebView). A CSP may forbid one or the other, rarely both.
    const response = await fetch(opencvUrl);
    if (!response.ok) throw new Error(`Cannot load OpenCV.js from ${opencvUrl}: HTTP ${response.status}`);
    const opencvBlobUrl = URL.createObjectURL(await response.blob());
    try {
      return await WorkerBackend.start([opencvUrl, opencvBlobUrl]);
    } finally {
      URL.revokeObjectURL(opencvBlobUrl); // already evaluated by importScripts (or not needed)
    }
  }

  private static async start(opencvUrls: string[]): Promise<WorkerBackend> {
    const url = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'text/javascript' }));
    let worker: Worker;
    try {
      worker = new Worker(url);
    } finally {
      // The worker script is fetched when the worker starts: revoke a bit later
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    }
    const backend = new WorkerBackend(worker);
    try {
      await backend.call({ type: 'init', opencvUrls });
    } catch (e) {
      worker.terminate();
      throw e;
    }
    return backend;
  }

  private call(message: Record<string, unknown>): Promise<unknown> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ id, ...message });
    });
  }

  run(request: OperationRequest): Promise<OperationResult> {
    return this.call({ type: 'run', request }) as Promise<OperationResult>;
  }
}

class MainThreadBackend implements Backend {
  private constructor(private cv: OpenCV) {}

  static async create(opencvUrl: string): Promise<MainThreadBackend> {
    const w = window as unknown as { cv?: OpenCV };
    if (!w.cv) {
      await new Promise<void>((resolve, reject) => {
        const script = document.createElement('script');
        script.src = opencvUrl;
        script.async = true;
        script.onload = () => resolve();
        script.onerror = () => reject(new Error(`Cannot load OpenCV.js from ${opencvUrl}`));
        document.head.appendChild(script);
      });
    }
    const { cv } = await whenOpenCVReady(w.cv);
    return new MainThreadBackend(cv);
  }

  run(request: OperationRequest): Promise<OperationResult> {
    return runOperation(this.cv, request);
  }
}

let backend: Promise<Backend> | undefined;

async function createBackend(): Promise<Backend> {
  const { opencvUrl, useWorker } = getDocumentScannerWebConfig();
  const url = resolveOpencvUrl(opencvUrl);
  if (useWorker && WORKER_SOURCE && typeof Worker !== 'undefined') {
    try {
      return await WorkerBackend.create(url);
    } catch (e) {
      console.warn('[DocumentScanner] Web Worker unavailable, running OpenCV.js on the main thread', e);
    }
  }
  return MainThreadBackend.create(url);
}

export function getBackend(): Promise<Backend> {
  if (!backend) {
    backend = createBackend();
    backend.catch(() => (backend = undefined)); // retry on next call
  }
  return backend;
}

/** Which backend is used (for the test app and diagnostics). */
export async function getBackendKind(): Promise<'worker' | 'main-thread'> {
  return (await getBackend()) instanceof WorkerBackend ? 'worker' : 'main-thread';
}
