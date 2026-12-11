package net.sumaris.capacitor.documentscanner;

/**
 * Device requirements of the Google ML Kit document scanner, as pure functions (the caller passes the values of
 * {@code ActivityManager.MemoryInfo}), so that they can be unit tested on the JVM.
 */
public final class DeviceRequirements {

    /** ML Kit document scanner: "devices with at least 1.7 GB of total RAM" (decimal GB, to accept "2 GB" devices). */
    public static final long MIN_TOTAL_RAM_BYTES = 1_700_000_000L;

    private DeviceRequirements() {}

    public static boolean hasEnoughRam(long totalMemBytes) {
        // 0 or less: unknown, do not block
        return totalMemBytes <= 0 || totalMemBytes >= MIN_TOTAL_RAM_BYTES;
    }
}
