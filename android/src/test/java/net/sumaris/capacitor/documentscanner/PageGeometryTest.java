package net.sumaris.capacitor.documentscanner;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class PageGeometryTest {

    private static final double EPS = 1e-9;

    private static final double[][] ORDERED = {
        { 100, 50 },
        { 900, 80 },
        { 950, 1200 },
        { 60, 1150 }
    };

    private static void assertQuad(double[][] expected, double[][] actual) {
        assertEquals(4, actual.length);
        for (int i = 0; i < 4; i++) assertArrayEquals("corner " + i, expected[i], actual[i], EPS);
    }

    @Test
    public void odd() {
        assertEquals(27, PageGeometry.odd(26));
        assertEquals(27, PageGeometry.odd(27));
        assertEquals(1, PageGeometry.odd(0));
        // BG kernel of docs/algorithm.md
        assertEquals(27, PageGeometry.odd((int) Math.round(PageEnhancer.BG_LONG_SIDE * PageEnhancer.BG_KERNEL_RATIO)));
    }

    @Test
    public void orderCornersFromAnyOrder() {
        double[][][] permutations = {
            { ORDERED[2], ORDERED[0], ORDERED[3], ORDERED[1] },
            { ORDERED[3], ORDERED[2], ORDERED[1], ORDERED[0] },
            { ORDERED[1], ORDERED[3], ORDERED[0], ORDERED[2] },
            ORDERED
        };
        for (double[][] p : permutations) assertQuad(ORDERED, PageGeometry.orderCorners(p));
    }

    @Test
    public void orderCornersOfARotatedPage() {
        // Page rotated by ~10 degrees clockwise
        double[][] rotated = {
            { 300, 100 },
            { 1000, 220 },
            { 820, 1300 },
            { 120, 1180 }
        };
        double[][] shuffled = { rotated[1], rotated[3], rotated[2], rotated[0] };
        assertQuad(rotated, PageGeometry.orderCorners(shuffled));
    }

    @Test(expected = IllegalArgumentException.class)
    public void orderCornersNeedsFourPoints() {
        PageGeometry.orderCorners(new double[][] {
            { 0, 0 },
            { 1, 1 }
        });
    }

    @Test
    public void imageCornersAndClamp() {
        assertQuad(
            new double[][] {
                { 0, 0 },
                { 99, 0 },
                { 99, 49 },
                { 0, 49 }
            },
            PageGeometry.imageCorners(100, 50)
        );
        double[][] q = {
            { -2, 3 },
            { 60, -1 },
            { 60, 30 },
            { 1, 30 }
        };
        // scale 0.5: coordinates doubled, then clamped to [0, 99] x [0, 49]
        assertQuad(
            new double[][] {
                { 0, 6 },
                { 99, 0 },
                { 99, 49 },
                { 2, 49 }
            },
            PageGeometry.unscaleAndClamp(q, 0.5, 100, 50)
        );
    }

    @Test
    public void scaleToLongSide() {
        assertEquals(0.25, PageGeometry.scaleToLongSide(4000, 3000, 1000, false), EPS);
        assertEquals(0.25, PageGeometry.scaleToLongSide(3000, 4000, 1000, false), EPS);
        assertEquals(1, PageGeometry.scaleToLongSide(800, 600, 1000, false), EPS);
        assertEquals(1.25, PageGeometry.scaleToLongSide(800, 600, 1000, true), EPS);
        assertArrayEquals(new int[] { 1000, 750 }, PageGeometry.scaledSize(4000, 3000, 0.25));
    }

    @Test
    public void polygonArea() {
        assertEquals(
            200 * 100,
            PageGeometry.polygonArea(new double[][] {
                { 0, 0 },
                { 200, 0 },
                { 200, 100 },
                { 0, 100 }
            }),
            EPS
        );
        // Orientation does not matter
        assertEquals(
            200 * 100,
            PageGeometry.polygonArea(new double[][] {
                { 0, 0 },
                { 0, 100 },
                { 200, 100 },
                { 200, 0 }
            }),
            EPS
        );
    }

    @Test
    public void warpSizeAuto() {
        double[][] rect = {
            { 10, 20 },
            { 1010, 20 },
            { 1010, 1420 },
            { 10, 1420 }
        };
        assertArrayEquals(new int[] { 1000, 1400 }, PageGeometry.warpSize(rect, false, 3508));
        // Perspective: the longest of the opposite sides
        double[][] trapezoid = {
            { 100, 0 },
            { 900, 0 },
            { 1000, 1000 },
            { 0, 1000 }
        };
        int[] size = PageGeometry.warpSize(trapezoid, false, 3508);
        assertEquals(1000, size[0]);
        assertEquals((int) Math.round(Math.hypot(100, 1000)), size[1]);
    }

    @Test
    public void warpSizeNeverUpscalesAndCapsToMaxSize() {
        double[][] rect = {
            { 0, 0 },
            { 2000, 0 },
            { 2000, 4000 },
            { 0, 4000 }
        };
        assertArrayEquals(new int[] { 1754, 3508 }, PageGeometry.warpSize(rect, false, 3508));
        assertArrayEquals(new int[] { 2000, 4000 }, PageGeometry.warpSize(rect, false, 5000));
    }

    @Test
    public void warpSizeA4() {
        // Portrait: h >= w, height kept
        double[][] portrait = {
            { 0, 0 },
            { 1000, 0 },
            { 1000, 1500 },
            { 0, 1500 }
        };
        assertArrayEquals(new int[] { (int) Math.round(1500 / Math.sqrt(2)), 1500 }, PageGeometry.warpSize(portrait, true, 3508));
        // Landscape: width kept
        double[][] landscape = {
            { 0, 0 },
            { 1600, 0 },
            { 1600, 1000 },
            { 0, 1000 }
        };
        assertArrayEquals(new int[] { 1600, (int) Math.round(1600 / Math.sqrt(2)) }, PageGeometry.warpSize(landscape, true, 3508));
        // A4 then capped: 3508 x 2480 (A4 at 300 dpi)
        double[][] big = {
            { 0, 0 },
            { 3000, 0 },
            { 3000, 5000 },
            { 0, 5000 }
        };
        assertArrayEquals(new int[] { 2481, 3508 }, PageGeometry.warpSize(big, true, 3508));
    }

    @Test
    public void percentile() {
        long[] hist = new long[256];
        hist[10] = 1;
        hist[100] = 98;
        hist[200] = 1;
        assertEquals(100, PageGeometry.percentile(hist, 0.5));
        assertEquals(10, PageGeometry.percentile(hist, 0.005));
        assertEquals(200, PageGeometry.percentile(hist, 1));
        assertEquals(0, PageGeometry.percentile(new long[256], 0.5));
        // Uniform histogram: median at the middle
        long[] uniform = new long[256];
        java.util.Arrays.fill(uniform, 1);
        assertEquals(127, PageGeometry.percentile(uniform, 0.5));
    }

    @Test
    public void cannyThresholds() {
        assertArrayEquals(new double[] { 66, 133 }, PageGeometry.cannyThresholds(100), EPS);
        assertArrayEquals(new double[] { 0.66 * 220, 255 }, PageGeometry.cannyThresholds(220), EPS);
        assertArrayEquals(new double[] { 0, 0 }, PageGeometry.cannyThresholds(0), EPS);
    }

    @Test
    public void maxCornerDistance() {
        double[][] shifted = {
            { 103, 54 },
            { 900, 80 },
            { 950, 1200 },
            { 60, 1150 }
        };
        assertEquals(5, PageGeometry.maxCornerDistance(ORDERED, shifted), EPS);
    }

    @Test
    public void touchesBorder() {
        // 1000 x 750 image: margin = 10 px
        double[][] inside = {
            { 50, 40 },
            { 900, 60 },
            { 950, 700 },
            { 30, 690 }
        };
        assertFalse(PageGeometry.touchesBorder(inside, 1000, 750, 0.01));
        // One corner on the border only: not cut
        double[][] oneCorner = {
            { 0, 0 },
            { 900, 60 },
            { 950, 700 },
            { 30, 690 }
        };
        assertFalse(PageGeometry.touchesBorder(oneCorner, 1000, 750, 0.01));
        // Left side along x = 0..10
        double[][] left = {
            { 5, 40 },
            { 900, 60 },
            { 950, 700 },
            { 10, 690 }
        };
        assertTrue(PageGeometry.touchesBorder(left, 1000, 750, 0.01));
        // Bottom side along y >= 739
        double[][] bottom = {
            { 50, 40 },
            { 900, 60 },
            { 950, 745 },
            { 30, 739 }
        };
        assertTrue(PageGeometry.touchesBorder(bottom, 1000, 750, 0.01));
        // Right side along x >= 989
        double[][] right = {
            { 50, 40 },
            { 989, 60 },
            { 999, 700 },
            { 30, 690 }
        };
        assertTrue(PageGeometry.touchesBorder(right, 1000, 750, 0.01));
        // Top side, points in another order (the side is TL -> TR)
        double[][] top = {
            { 30, 690 },
            { 50, 3 },
            { 900, 8 },
            { 950, 700 }
        };
        assertTrue(PageGeometry.touchesBorder(top, 1000, 750, 0.01));
    }
}
