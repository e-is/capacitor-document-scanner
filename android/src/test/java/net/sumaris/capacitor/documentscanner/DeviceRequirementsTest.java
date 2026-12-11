package net.sumaris.capacitor.documentscanner;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class DeviceRequirementsTest {

    @Test
    public void ram() {
        assertFalse(DeviceRequirements.hasEnoughRam(1_000_000_000L));
        assertFalse(DeviceRequirements.hasEnoughRam(1_699_999_999L));
        assertTrue(DeviceRequirements.hasEnoughRam(1_700_000_000L));
        // A "2 GB" device usually reports ~1.8-1.9 GB of total memory
        assertTrue(DeviceRequirements.hasEnoughRam(1_850_000_000L));
        // Unknown
        assertTrue(DeviceRequirements.hasEnoughRam(0));
    }

    @Test
    public void emulators() {
        // Google APIs / Play Store system images (fingerprint, hardware, product, model)
        assertTrue(
            DeviceRequirements.isEmulator(
                "google/sdk_gphone64_x86_64/emu64xa:16/BP22.250325.006/13344233:user/release-keys",
                "ranchu",
                "sdk_gphone64_x86_64",
                "sdk_gphone64_x86_64"
            )
        );
        assertTrue(DeviceRequirements.isEmulator("generic/sdk/generic:4.4/KK/123:eng/test-keys", "goldfish", "sdk", "sdk"));
        assertTrue(DeviceRequirements.isEmulator(null, "ranchu", null));
        assertTrue(DeviceRequirements.isEmulator("Android SDK built for x86", "Emulator"));
    }

    @Test
    public void realDevices() {
        assertFalse(
            DeviceRequirements.isEmulator(
                "google/shiba/shiba:15/AP4A.250105.002/12701944:user/release-keys",
                "shiba",
                "shiba",
                "Pixel 8"
            )
        );
        assertFalse(
            DeviceRequirements.isEmulator("samsung/a54xnsxx/a54x:14/UP1A.231005.007/A546BXXS7BXF1:user/release-keys", "s5e8835", "a54xnsxx", "SM-A546B")
        );
        assertFalse(DeviceRequirements.isEmulator((String[]) null));
        assertFalse(DeviceRequirements.isEmulator((String) null));
    }
}
