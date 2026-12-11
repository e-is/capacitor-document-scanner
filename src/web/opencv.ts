/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * The OpenCV.js module (`cv`). OpenCV.js has no official typings: kept as `any` on purpose,
 * every use is in `algorithms.ts` and covered by the fixture tests.
 */
export type OpenCV = any;
/** An OpenCV.js `cv.Mat`. Must be released with `delete()`. */
export type Mat = any;

/**
 * Wait until the OpenCV.js runtime is initialized. Resolves with a wrapper `{ cv }`.
 *
 * Depending on the build, the loaded `cv` is:
 * - a `Promise` of the module (OpenCV >= 4.10 builds use `-s MODULARIZE=1`: our wasm/opencv.js);
 * - the module itself, a "thenable" whose `then()` calls back with the module (older Emscripten,
 *   e.g. @techstark/opencv-js);
 * - the module, ready (`cv.Mat` defined).
 * `cv.then(callback)` works for the first two. Never `await` the module nor resolve a promise with it:
 * a thenable resolving to itself makes the promise loop forever (busy CPU, never settles).
 */
export function whenOpenCVReady(cv: OpenCV): Promise<{ cv: OpenCV }> {
  return new Promise((resolve, reject) => {
    if (!cv) {
      reject(new Error('OpenCV.js not loaded'));
      return;
    }
    if (typeof cv.Mat === 'function') {
      resolve({ cv });
      return;
    }
    if (typeof cv.then === 'function') {
      cv.then((module: OpenCV) => resolve({ cv: module }), reject);
      return;
    }
    const previous = cv.onRuntimeInitialized;
    cv.onRuntimeInitialized = () => {
      if (typeof previous === 'function') previous();
      resolve({ cv });
    };
  });
}
