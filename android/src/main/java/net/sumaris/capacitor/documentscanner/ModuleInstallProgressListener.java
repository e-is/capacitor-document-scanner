/*
 * Derived from capawesome-team/capacitor-mlkit, packages/document-scanner 8.2.2
 * (android/src/main/java/io/capawesome/capacitorjs/plugins/mlkit/documentscanner/ModuleInstallProgressListener.java).
 * Copyright Robin Genz and the Capawesome contributors. Licensed under the Apache License, Version 2.0.
 * Modified by the SUMARiS team: renamed package and implementation class.
 */
package net.sumaris.capacitor.documentscanner;

import static com.google.android.gms.common.moduleinstall.ModuleInstallStatusUpdate.InstallState.STATE_CANCELED;
import static com.google.android.gms.common.moduleinstall.ModuleInstallStatusUpdate.InstallState.STATE_COMPLETED;
import static com.google.android.gms.common.moduleinstall.ModuleInstallStatusUpdate.InstallState.STATE_FAILED;

import androidx.annotation.NonNull;
import com.google.android.gms.common.moduleinstall.InstallStatusListener;
import com.google.android.gms.common.moduleinstall.ModuleInstallStatusUpdate;

public class ModuleInstallProgressListener implements InstallStatusListener {

    @NonNull
    private final MlKitScanner implementation;

    public ModuleInstallProgressListener(@NonNull MlKitScanner implementation) {
        this.implementation = implementation;
    }

    public static boolean isTerminateState(@ModuleInstallStatusUpdate.InstallState int state) {
        return state == STATE_CANCELED || state == STATE_COMPLETED || state == STATE_FAILED;
    }

    @Override
    public void onInstallStatusUpdated(ModuleInstallStatusUpdate update) {
        ModuleInstallStatusUpdate.ProgressInfo progressInfo = update.getProgressInfo();
        @ModuleInstallStatusUpdate.InstallState
        int state = update.getInstallState();
        // Progress info is only set when modules are in the progress of downloading.
        Integer progress = null;
        if (progressInfo != null) {
            if (progressInfo.getTotalBytesToDownload() > 0) {
                progress = (int) ((100.0 * progressInfo.getBytesDownloaded()) / progressInfo.getTotalBytesToDownload());
            } else {
                // avoid division by zero if total bytes is 0, though unlikely for actual progress
                progress = 0;
            }
        }
        implementation.handleModuleInstallProgress(state, progress);
    }
}
