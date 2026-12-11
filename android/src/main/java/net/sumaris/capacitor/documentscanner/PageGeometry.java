package net.sumaris.capacitor.documentscanner;

/**
 * Pure geometry and statistics of the OpenCV fallback (docs/algorithm.md), without any Android or OpenCV dependency,
 * so that it can be unit tested on the JVM.
 *
 * <p>Points are {@code double[]{x, y}}; quads are {@code double[4][2]} ordered top-left, top-right, bottom-right,
 * bottom-left.
 */
public final class PageGeometry {

    /** Aspect ratio of the ISO 216 (A4) paper sizes. */
    public static final double A4_RATIO = Math.sqrt(2);

    private PageGeometry() {}

    /** {@code n} if odd, else {@code n + 1}. */
    public static int odd(int n) {
        return n % 2 == 1 ? n : n + 1;
    }

    /**
     * Scale factor to resize an image so that its longest side becomes {@code longSide}.
     *
     * @param allowUpscale when {@code false}, never returns more than 1
     */
    public static double scaleToLongSide(int width, int height, int longSide, boolean allowUpscale) {
        int max = Math.max(width, height);
        if (max <= 0) return 1;
        double s = (double) longSide / max;
        return !allowUpscale && s > 1 ? 1 : s;
    }

    /** Size ({@code {width, height}}) of an image resized by {@code scale}, rounded, at least 1 px. */
    public static int[] scaledSize(int width, int height, double scale) {
        return new int[] { Math.max(1, (int) Math.round(width * scale)), Math.max(1, (int) Math.round(height * scale)) };
    }

    /**
     * Order 4 points: top-left = min(x + y), bottom-right = max(x + y), top-right = min(y − x),
     * bottom-left = max(y − x) (docs/algorithm.md, detectPage step 6).
     */
    public static double[][] orderCorners(double[][] points) {
        if (points == null || points.length != 4) throw new IllegalArgumentException("4 points expected");
        double[] tl = null,
            tr = null,
            br = null,
            bl = null;
        double minSum = Double.POSITIVE_INFINITY,
            maxSum = Double.NEGATIVE_INFINITY;
        double minDiff = Double.POSITIVE_INFINITY,
            maxDiff = Double.NEGATIVE_INFINITY;
        for (double[] p : points) {
            double sum = p[0] + p[1];
            double diff = p[1] - p[0];
            if (sum < minSum) {
                minSum = sum;
                tl = p;
            }
            if (sum > maxSum) {
                maxSum = sum;
                br = p;
            }
            if (diff < minDiff) {
                minDiff = diff;
                tr = p;
            }
            if (diff > maxDiff) {
                maxDiff = diff;
                bl = p;
            }
        }
        return new double[][] { copy(tl), copy(tr), copy(br), copy(bl) };
    }

    /** The corners of a {@code width × height} image: (0,0), (w−1,0), (w−1,h−1), (0,h−1). */
    public static double[][] imageCorners(int width, int height) {
        double r = Math.max(0, width - 1),
            b = Math.max(0, height - 1);
        return new double[][] {
            { 0, 0 },
            { r, 0 },
            { r, b },
            { 0, b }
        };
    }

    /** Divide the coordinates by {@code scale}, then clamp them to [0, width − 1] × [0, height − 1]. */
    public static double[][] unscaleAndClamp(double[][] quad, double scale, int width, int height) {
        double[][] out = new double[quad.length][];
        for (int i = 0; i < quad.length; i++) {
            double x = quad[i][0] / scale,
                y = quad[i][1] / scale;
            out[i] = new double[] { clamp(x, 0, width - 1), clamp(y, 0, height - 1) };
        }
        return out;
    }

    public static double clamp(double v, double min, double max) {
        return Math.max(min, Math.min(max, v));
    }

    public static double distance(double[] a, double[] b) {
        return Math.hypot(a[0] - b[0], a[1] - b[1]);
    }

    /** Area of a simple polygon (shoelace formula, absolute value). */
    public static double polygonArea(double[][] points) {
        double sum = 0;
        for (int i = 0; i < points.length; i++) {
            double[] p = points[i],
                q = points[(i + 1) % points.length];
            sum += p[0] * q[1] - q[0] * p[1];
        }
        return Math.abs(sum) / 2;
    }

    /**
     * Output size of {@code warpPage} (docs/algorithm.md, warpPage steps 1 to 3).
     *
     * @param corners TL, TR, BR, BL in source pixels
     * @param a4 force the A4 aspect ratio (√2), portrait if h ≥ w, else landscape
     * @param maxSize maximum length of the longest side (never upscaled)
     * @return {@code {width, height}}, at least 1 px each
     */
    public static int[] warpSize(double[][] corners, boolean a4, int maxSize) {
        double[] tl = corners[0],
            tr = corners[1],
            br = corners[2],
            bl = corners[3];
        double w = Math.max(distance(tr, tl), distance(br, bl));
        double h = Math.max(distance(bl, tl), distance(br, tr));
        if (a4) {
            if (h >= w) w = h / A4_RATIO;
            else h = w / A4_RATIO;
        }
        double longest = Math.max(w, h);
        if (maxSize > 0 && longest > maxSize) {
            double s = maxSize / longest;
            w *= s;
            h *= s;
        }
        return new int[] { Math.max(1, (int) Math.round(w)), Math.max(1, (int) Math.round(h)) };
    }

    /**
     * Value at the given fraction of a histogram: the smallest bin {@code v} whose cumulative count is ≥
     * {@code fraction × total}. Used for the median (0.5) and the black point (0.005).
     */
    public static int percentile(long[] histogram, double fraction) {
        long total = 0;
        for (long c : histogram) total += c;
        if (total == 0) return 0;
        double target = Math.max(1, fraction * total);
        long cumulative = 0;
        for (int v = 0; v < histogram.length; v++) {
            cumulative += histogram[v];
            if (cumulative >= target) return v;
        }
        return histogram.length - 1;
    }

    /** Automatic Canny thresholds from the median {@code m}: {@code {max(0, 0.66 m), min(255, 1.33 m)}}. */
    public static double[] cannyThresholds(int median) {
        return new double[] { Math.max(0, 0.66 * median), Math.min(255, 1.33 * median) };
    }

    /**
     * {@code true} if one side of the polygon (consecutive points) has both endpoints within
     * {@code marginRatio × long side} of the same image side: the shape is cut by the image border
     * (docs/algorithm.md, detectPage step 5.2).
     */
    public static boolean touchesBorder(double[][] points, int width, int height, double marginRatio) {
        double m = marginRatio * Math.max(width, height);
        for (int i = 0; i < points.length; i++) {
            double[] a = points[i],
                b = points[(i + 1) % points.length];
            if (a[0] <= m && b[0] <= m) return true;
            if (a[0] >= width - 1 - m && b[0] >= width - 1 - m) return true;
            if (a[1] <= m && b[1] <= m) return true;
            if (a[1] >= height - 1 - m && b[1] >= height - 1 - m) return true;
        }
        return false;
    }

    /** Largest distance between corresponding corners of two quads. */
    public static double maxCornerDistance(double[][] a, double[][] b) {
        double max = 0;
        for (int i = 0; i < 4; i++) max = Math.max(max, distance(a[i], b[i]));
        return max;
    }

    private static double[] copy(double[] p) {
        return new double[] { p[0], p[1] };
    }
}
