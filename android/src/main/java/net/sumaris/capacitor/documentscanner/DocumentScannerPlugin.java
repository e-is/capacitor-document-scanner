/*
 * Derived from capawesome-team/capacitor-mlkit, packages/document-scanner 8.2.2
 * (android/src/main/java/io/capawesome/capacitorjs/plugins/mlkit/documentscanner/DocumentScannerPlugin.java).
 * Copyright Robin Genz and the Capawesome contributors. Licensed under the Apache License, Version 2.0.
 * Modified by the SUMARiS team: API of this plugin (isScannerAvailable, installScanner, pages, event names),
 * and the OpenCV fallback methods (detectPage, warpPage, enhancePage).
 */
package net.sumaris.capacitor.documentscanner;

import android.app.Activity;
import android.content.Intent;
import androidx.activity.result.ActivityResult;
import androidx.annotation.Nullable;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Logger;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.mlkit.vision.documentscanner.GmsDocumentScanningResult;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONObject;
import org.opencv.core.Mat;

@CapacitorPlugin(name = "DocumentScanner")
public class DocumentScannerPlugin extends Plugin {

    public static final String TAG = "DocumentScanner";
    public static final String SCANNER_INSTALL_PROGRESS_EVENT = "scannerInstallProgress";

    private MlKitScanner mlKit;
    /** OpenCV work runs off the main thread, one image at a time (memory). */
    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    @Override
    public void load() {
        super.load();
        mlKit = new MlKitScanner(this);
    }

    @Override
    protected void handleOnDestroy() {
        executor.shutdown();
        super.handleOnDestroy();
    }

    // ---------------------------------------------------------------- ML Kit

    @PluginMethod
    public void isScannerAvailable(PluginCall call) {
        try {
            mlKit.checkAvailability(
                new MlKitScanner.AvailabilityCallback() {
                    @Override
                    public void result(@Nullable String reason) {
                        JSObject ret = new JSObject();
                        ret.put("available", reason == null);
                        if (reason != null) ret.put("reason", reason);
                        call.resolve(ret);
                    }

                    @Override
                    public void error(Exception exception) {
                        Logger.error(TAG, exception.getMessage(), exception);
                        call.reject(exception.getMessage(), exception);
                    }
                }
            );
        } catch (Exception exception) {
            Logger.error(TAG, exception.getMessage(), exception);
            call.reject(exception.getMessage(), exception);
        }
    }

    @PluginMethod
    public void installScanner(PluginCall call) {
        try {
            mlKit.installModule(
                new MlKitScanner.InstallCallback() {
                    @Override
                    public void success() {
                        call.resolve();
                    }

                    @Override
                    public void error(Exception exception) {
                        Logger.error(TAG, exception.getMessage(), exception);
                        call.reject(exception.getMessage(), exception);
                    }
                }
            );
        } catch (Exception exception) {
            Logger.error(TAG, exception.getMessage(), exception);
            call.reject(exception.getMessage(), exception);
        }
    }

    @PluginMethod
    public void scanDocument(PluginCall call) {
        try {
            mlKit.startScan(call, "scanDocumentResult");
        } catch (Exception exception) {
            Logger.error(TAG, exception.getMessage(), exception);
            call.reject(exception.getMessage(), exception);
        }
    }

    @ActivityCallback
    public void scanDocumentResult(PluginCall call, ActivityResult result) {
        if (call == null) {
            Logger.debug(TAG, "scanDocumentResult was called with empty call parameter.");
            return;
        }
        if (result.getResultCode() == Activity.RESULT_CANCELED) {
            call.reject("Scan cancelled", "CANCELED");
            return;
        }
        if (result.getResultCode() != Activity.RESULT_OK) {
            call.reject("Scan failed. Result code: " + result.getResultCode());
            return;
        }
        Intent data = result.getData();
        if (data == null) {
            call.reject("Scan completed but no data was returned.");
            return;
        }
        GmsDocumentScanningResult gmsResult = GmsDocumentScanningResult.fromActivityResultIntent(data);
        if (gmsResult == null) {
            call.reject("Failed to retrieve scanning result.");
            return;
        }
        call.resolve(createScanResult(gmsResult));
    }

    private JSObject createScanResult(GmsDocumentScanningResult gmsResult) {
        JSObject ret = new JSObject();
        if (gmsResult.getPages() != null) {
            JSONArray pages = new JSONArray();
            for (GmsDocumentScanningResult.Page page : gmsResult.getPages()) {
                pages.put(page.getImageUri().toString());
            }
            ret.put("pages", pages);
        }
        if (gmsResult.getPdf() != null) {
            JSObject pdf = new JSObject();
            pdf.put("uri", gmsResult.getPdf().getUri().toString());
            pdf.put("pageCount", gmsResult.getPdf().getPageCount());
            ret.put("pdf", pdf);
        }
        return ret;
    }

    void notifyInstallProgress(int state, int progress) {
        try {
            JSObject event = new JSObject();
            event.put("state", state);
            event.put("progress", progress);
            notifyListeners(SCANNER_INSTALL_PROGRESS_EVENT, event);
        } catch (Exception exception) {
            Logger.error(TAG, exception.getMessage(), exception);
        }
    }

    // ---------------------------------------------------------------- OpenCV fallback

    private interface Task {
        JSObject run() throws Exception;
    }

    private void runInBackground(PluginCall call, Task task) {
        executor.execute(() -> {
            try {
                call.resolve(task.run());
            } catch (IllegalArgumentException e) {
                call.reject(e.getMessage(), "INVALID_ARGUMENT", e);
            } catch (Throwable e) {
                Logger.error(TAG, call.getMethodName() + " failed: " + e.getMessage(), e);
                call.reject(call.getMethodName() + " failed: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void detectPage(PluginCall call) {
        String uri = call.getString("uri");
        if (uri == null) {
            call.reject("Missing uri", "INVALID_ARGUMENT");
            return;
        }
        runInBackground(call, () -> {
            Mat image = ImageLoader.load(getContext(), uri);
            try {
                PageDetector.Result r = PageDetector.detect(image);
                JSObject ret = new JSObject();
                ret.put("found", r.found);
                ret.put("corners", toJson(r.corners));
                ret.put("width", r.width);
                ret.put("height", r.height);
                ret.put("areaRatio", r.areaRatio);
                return ret;
            } finally {
                image.release();
            }
        });
    }

    @PluginMethod
    public void warpPage(PluginCall call) {
        String uri = call.getString("uri");
        if (uri == null) {
            call.reject("Missing uri", "INVALID_ARGUMENT");
            return;
        }
        double[][] corners;
        try {
            corners = parseCorners(call.getArray("corners"));
        } catch (Exception e) {
            call.reject("corners: 4 points {x, y} expected (TL, TR, BR, BL)", "INVALID_ARGUMENT");
            return;
        }
        String paperFormat = call.getString("paperFormat", "auto");
        boolean a4 = "A4".equalsIgnoreCase(paperFormat);
        int maxSize = call.getInt("maxSize", PageWarper.DEFAULT_MAX_SIZE);
        int quality = call.getInt("quality", PageWarper.DEFAULT_QUALITY);
        runInBackground(call, () -> {
            Mat image = ImageLoader.load(getContext(), uri);
            Mat warped = null;
            try {
                warped = PageWarper.warp(image, corners, a4, maxSize);
                image.release();
                return imageResult(ImageLoader.writeJpeg(getContext(), warped, quality, "page"), warped);
            } finally {
                image.release();
                if (warped != null) warped.release();
            }
        });
    }

    @PluginMethod
    public void enhancePage(PluginCall call) {
        String uri = call.getString("uri");
        if (uri == null) {
            call.reject("Missing uri", "INVALID_ARGUMENT");
            return;
        }
        int quality = call.getInt("quality", PageWarper.DEFAULT_QUALITY);
        double blurThreshold = call.getDouble("blurThreshold", PageEnhancer.DEFAULT_BLUR_THRESHOLD);
        int minLongSide = call.getInt("minLongSide", PageEnhancer.DEFAULT_MIN_LONG_SIDE);
        runInBackground(call, () -> {
            Mat image = ImageLoader.load(getContext(), uri);
            Mat enhanced = null;
            try {
                PageEnhancer.Quality q = PageEnhancer.quality(image, blurThreshold, minLongSide);
                enhanced = PageEnhancer.enhance(image);
                image.release();
                JSObject ret = imageResult(ImageLoader.writeJpeg(getContext(), enhanced, quality, "enhanced"), enhanced);
                JSObject qualityJson = new JSObject();
                qualityJson.put("sharpness", q.sharpness);
                qualityJson.put("blurry", q.blurry);
                qualityJson.put("glareRatio", q.glareRatio);
                qualityJson.put("glare", q.glare);
                qualityJson.put("tooSmall", q.tooSmall);
                ret.put("quality", qualityJson);
                return ret;
            } finally {
                image.release();
                if (enhanced != null) enhanced.release();
            }
        });
    }

    private static JSObject imageResult(String uri, Mat image) {
        JSObject ret = new JSObject();
        ret.put("uri", uri);
        ret.put("width", image.cols());
        ret.put("height", image.rows());
        return ret;
    }

    private static JSONArray toJson(double[][] corners) throws Exception {
        JSONArray array = new JSONArray();
        for (double[] c : corners) {
            JSONObject p = new JSONObject();
            p.put("x", c[0]);
            p.put("y", c[1]);
            array.put(p);
        }
        return array;
    }

    static double[][] parseCorners(JSArray array) throws Exception {
        if (array == null || array.length() != 4) throw new IllegalArgumentException("4 corners expected");
        double[][] corners = new double[4][];
        for (int i = 0; i < 4; i++) {
            JSONObject p = array.getJSONObject(i);
            corners[i] = new double[] { p.getDouble("x"), p.getDouble("y") };
        }
        return corners;
    }
}
