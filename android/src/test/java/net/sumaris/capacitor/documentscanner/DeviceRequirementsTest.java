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
}
