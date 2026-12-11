package net.sumaris.capacitor.documentscanner;

import java.util.Locale;

/**
 * Device requirements of the Google ML Kit document scanner, as pure functions (the caller passes the values of
 * {@code android.os.Build} and {@code ActivityManager.MemoryInfo}), so that they can be unit tested on the JVM.
 */
public final class DeviceRequirements {

    /** ML Kit document scanner: "devices with at least 1.7 GB of total RAM" (decimal GB, to accept "2 GB" devices). */
    public static final long MIN_TOTAL_RAM_BYTES = 1_700_000_000L;

    private static final String[] EMULATOR_MARKERS = { "generic", "emulator", "ranchu", "goldfish", "sdk_gphone" };

    private DeviceRequirements() {}

    public static boolean hasEnoughRam(long totalMemBytes) {
        // 0 or less: unknown, do not block
        return totalMemBytes <= 0 || totalMemBytes >= MIN_TOTAL_RAM_BYTES;
    }

    /**
     * Heuristic: the ML Kit document scanner does not work on Android emulators.
     *
     * @param values {@code Build.FINGERPRINT}, {@code Build.HARDWARE}, {@code Build.PRODUCT}, ... (null allowed)
     */
    public static boolean isEmulator(String... values) {
        if (values == null) return false;
        for (String value : values) {
            if (value == null) continue;
            String v = value.toLowerCase(Locale.ROOT);
            for (String marker : EMULATOR_MARKERS) {
                if (v.contains(marker)) return true;
            }
        }
        return false;
    }
}
