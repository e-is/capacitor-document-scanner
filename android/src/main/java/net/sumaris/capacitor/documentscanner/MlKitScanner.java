/*
 * Derived from capawesome-team/capacitor-mlkit, packages/document-scanner 8.2.2
 * (android/src/main/java/io/capawesome/capacitorjs/plugins/mlkit/documentscanner/DocumentScanner.java).
 * Copyright Robin Genz and the Capawesome contributors. Licensed under the Apache License, Version 2.0.
 * Modified by the SUMARiS team: renamed, availability checks (Play services, RAM, emulator), install completion,
 * option defaults of this plugin.
 */
package net.sumaris.capacitor.documentscanner;

import android.app.ActivityManager;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.Nullable;
import com.getcapacitor.PluginCall;
import com.google.android.gms.common.ConnectionResult;
import com.google.android.gms.common.GoogleApiAvailability;
import com.google.android.gms.common.moduleinstall.InstallStatusListener;
import com.google.android.gms.common.moduleinstall.ModuleInstall;
import com.google.android.gms.common.moduleinstall.ModuleInstallClient;
import com.google.android.gms.common.moduleinstall.ModuleInstallRequest;
import com.google.android.gms.common.moduleinstall.ModuleInstallStatusUpdate;
import com.google.mlkit.vision.documentscanner.GmsDocumentScanner;
import com.google.mlkit.vision.documentscanner.GmsDocumentScannerOptions;
import com.google.mlkit.vision.documentscanner.GmsDocumentScanning;

/** Google ML Kit document scanner: availability, module install, scan intent. */
public class MlKitScanner {

    public static final String REASON_PLAY_SERVICES_MISSING = "play-services-missing";
    public static final String REASON_UNSUPPORTED_DEVICE = "unsupported-device";
    public static final String REASON_MODULE_NOT_INSTALLED = "module-not-installed";

    /** Result of {@link #checkAvailability}: {@code reason} is null when available. */
    public interface AvailabilityCallback {
        void result(@Nullable String reason);

        void error(Exception exception);
    }

    /** Result of {@link #installModule}. */
    public interface InstallCallback {
        void success();

        void error(Exception exception);
    }

    private final DocumentScannerPlugin plugin;

    @Nullable
    private InstallStatusListener moduleInstallProgressListener;

    @Nullable
    private InstallCallback pendingInstallCallback;

    public MlKitScanner(DocumentScannerPlugin plugin) {
        this.plugin = plugin;
    }

    public void startScan(PluginCall call, String callbackMethodName) {
        boolean galleryImportAllowed = call.getBoolean("galleryImportAllowed", false);
        int pageLimit = call.getInt("pageLimit", 10);
        String resultFormatsOption = call.getString("resultFormats", "JPEG");
        String scannerModeOption = call.getString("scannerMode", "FULL");

        int gmsScannerMode;
        switch (scannerModeOption.toUpperCase()) {
            case "BASE":
                gmsScannerMode = GmsDocumentScannerOptions.SCANNER_MODE_BASE;
                break;
            case "BASE_WITH_FILTER":
                gmsScannerMode = GmsDocumentScannerOptions.SCANNER_MODE_BASE_WITH_FILTER;
                break;
            case "FULL":
            default:
                gmsScannerMode = GmsDocumentScannerOptions.SCANNER_MODE_FULL;
                break;
        }

        GmsDocumentScannerOptions.Builder optionsBuilder = new GmsDocumentScannerOptions.Builder()
            .setGalleryImportAllowed(galleryImportAllowed)
            .setPageLimit(pageLimit)
            .setScannerMode(gmsScannerMode);

        switch (resultFormatsOption.toUpperCase()) {
            case "PDF":
                optionsBuilder.setResultFormats(GmsDocumentScannerOptions.RESULT_FORMAT_PDF);
                break;
            case "JPEG_PDF":
                optionsBuilder.setResultFormats(GmsDocumentScannerOptions.RESULT_FORMAT_JPEG, GmsDocumentScannerOptions.RESULT_FORMAT_PDF);
                break;
            case "JPEG":
            default:
                optionsBuilder.setResultFormats(GmsDocumentScannerOptions.RESULT_FORMAT_JPEG);
                break;
        }

        GmsDocumentScanner scanner = GmsDocumentScanning.getClient(optionsBuilder.build());

        scanner
            .getStartScanIntent(plugin.getActivity())
            .addOnSuccessListener((intentSender) -> {
                // Capacitor only launches Intents, but the activity result registry starts an Intent
                // with this action via startIntentSenderForResult. Going through startActivityForResult
                // lets Capacitor restore the call if the app is destroyed while the scanner is open
                // (result delivered by the appRestoredResult event of @capacitor/app).
                Intent intent = new ActivityResultContracts.StartIntentSenderForResult().createIntent(
                    plugin.getContext(),
                    new IntentSenderRequest.Builder(intentSender).build()
                );
                plugin.startActivityForResult(call, intent, callbackMethodName);
            })
            .addOnFailureListener((e) -> call.reject("Failed to start the document scanner: " + e.getMessage(), e));
    }

    /**
     * Play services, then device (RAM, emulator), then ML Kit module. The callback receives {@code null} when the
     * scanner can be used now.
     */
    public void checkAvailability(AvailabilityCallback callback) {
        Context context = plugin.getContext();
        int status = GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(context);
        if (status != ConnectionResult.SUCCESS) {
            callback.result(REASON_PLAY_SERVICES_MISSING);
            return;
        }
        if (!isDeviceSupported(context)) {
            callback.result(REASON_UNSUPPORTED_DEVICE);
            return;
        }
        GmsDocumentScanner scanner = GmsDocumentScanning.getClient(new GmsDocumentScannerOptions.Builder().build());
        ModuleInstallClient moduleInstallClient = ModuleInstall.getClient(context);
        moduleInstallClient
            .areModulesAvailable(scanner)
            .addOnSuccessListener((response) -> callback.result(response.areModulesAvailable() ? null : REASON_MODULE_NOT_INSTALLED))
            .addOnFailureListener(callback::error);
    }

    public static boolean isDeviceSupported(Context context) {
        if (isEmulator()) return false;
        ActivityManager activityManager = (ActivityManager) context.getSystemService(Context.ACTIVITY_SERVICE);
        if (activityManager == null) return true;
        ActivityManager.MemoryInfo memoryInfo = new ActivityManager.MemoryInfo();
        activityManager.getMemoryInfo(memoryInfo);
        return DeviceRequirements.hasEnoughRam(memoryInfo.totalMem);
    }

    public static boolean isEmulator() {
        return DeviceRequirements.isEmulator(Build.FINGERPRINT, Build.HARDWARE, Build.PRODUCT, Build.MODEL);
    }

    /** Download the scanner module; the callback is called when the install is completed (or failed/cancelled). */
    public void installModule(InstallCallback callback) {
        if (pendingInstallCallback != null) {
            callback.error(new IllegalStateException("The scanner module is already being installed"));
            return;
        }
        GmsDocumentScanner scanner = GmsDocumentScanning.getClient(new GmsDocumentScannerOptions.Builder().build());
        pendingInstallCallback = callback;
        moduleInstallProgressListener = new ModuleInstallProgressListener(this);
        ModuleInstallRequest moduleInstallRequest = ModuleInstallRequest.newBuilder()
            .addApi(scanner)
            .setListener(moduleInstallProgressListener)
            .build();
        ModuleInstallClient moduleInstallClient = ModuleInstall.getClient(plugin.getContext());
        moduleInstallClient
            .installModules(moduleInstallRequest)
            .addOnSuccessListener((moduleInstallResponse) -> {
                if (moduleInstallResponse.areModulesAlreadyInstalled()) {
                    unregisterListener();
                    plugin.notifyInstallProgress(ModuleInstallStatusUpdate.InstallState.STATE_COMPLETED, 100);
                    finishInstall(null);
                }
                // Otherwise: the progress listener resolves the call when the install reaches a terminal state
            })
            .addOnFailureListener((e) -> {
                unregisterListener();
                finishInstall(e);
            });
    }

    public void handleModuleInstallProgress(@ModuleInstallStatusUpdate.InstallState int state, @Nullable Integer progress) {
        int value = progress != null ? progress : 0;
        if (state == ModuleInstallStatusUpdate.InstallState.STATE_COMPLETED) value = 100;
        plugin.notifyInstallProgress(state, value);
        if (ModuleInstallProgressListener.isTerminateState(state)) {
            unregisterListener();
            if (state == ModuleInstallStatusUpdate.InstallState.STATE_COMPLETED) {
                finishInstall(null);
            } else if (state == ModuleInstallStatusUpdate.InstallState.STATE_CANCELED) {
                finishInstall(new Exception("The scanner module install was cancelled"));
            } else {
                finishInstall(new Exception("The scanner module install failed"));
            }
        }
    }

    private void unregisterListener() {
        if (moduleInstallProgressListener != null) {
            ModuleInstall.getClient(plugin.getContext()).unregisterListener(moduleInstallProgressListener);
            moduleInstallProgressListener = null;
        }
    }

    private void finishInstall(@Nullable Exception error) {
        InstallCallback callback = pendingInstallCallback;
        pendingInstallCallback = null;
        if (callback == null) return;
        if (error == null) callback.success();
        else callback.error(error);
    }
}
