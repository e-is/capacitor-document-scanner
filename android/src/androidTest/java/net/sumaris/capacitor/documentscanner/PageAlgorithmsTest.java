package net.sumaris.capacitor.documentscanner;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import android.content.Context;
import android.net.Uri;
import android.util.Log;
import androidx.exifinterface.media.ExifInterface;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.File;
import java.io.FileOutputStream;
import org.junit.BeforeClass;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.opencv.core.Core;
import org.opencv.core.CvType;
import org.opencv.core.Mat;
import org.opencv.core.Point;
import org.opencv.core.Rect;
import org.opencv.core.Scalar;
import org.opencv.core.Size;
import org.opencv.imgproc.Imgproc;

/** detectPage / warpPage / enhancePage on synthetic images drawn with OpenCV (no fixture needed). */
@RunWith(AndroidJUnit4.class)
public class PageAlgorithmsTest {

    private static final String TAG = "PageAlgorithmsTest";

    /** Synthetic images: each corner within 1 % of the image diagonal (docs/algorithm.md, Parity checks). */
    private static final double SYNTHETIC_TOLERANCE = 0.01;

    private static final double[][][] LAYOUTS = {
        // Portrait photo, moderate perspective
        {
            { 250, 200 },
            { 950, 260 },
            { 1020, 1400 },
            { 170, 1330 }
        },
        // Strong perspective (photo taken at an angle), page tilted
        {
            { 380, 180 },
            { 900, 230 },
            { 1100, 1450 },
            { 90, 1380 }
        },
        // Page rotated by ~8 degrees, smaller in the frame
        {
            { 420, 330 },
            { 960, 410 },
            { 820, 1290 },
            { 280, 1210 }
        }
    };

    @BeforeClass
    public static void init() {
        ImageLoader.initOpenCv();
    }

    private static Context context() {
        return InstrumentationRegistry.getInstrumentation().getTargetContext();
    }

    @Test
    public void detectsSyntheticPages() {
        for (int i = 0; i < LAYOUTS.length; i++) {
            SyntheticPage page = SyntheticPage.create(1200, 1600, LAYOUTS[i], 42 + i);
            try {
                PageDetector.Result r = PageDetector.detect(page.scene);
                double diagonal = Math.hypot(1200, 1600);
                double error = PageGeometry.maxCornerDistance(page.corners, r.corners);
                Log.i(TAG, "layout " + i + ": found=" + r.found + " areaRatio=" + r.areaRatio + " maxError=" + error + " px");
                assertTrue("layout " + i + " found", r.found);
                assertEquals(1200, r.width);
                assertEquals(1600, r.height);
                assertTrue("layout " + i + " corner error " + error, error <= SYNTHETIC_TOLERANCE * diagonal);
                double expectedRatio = PageGeometry.polygonArea(page.corners) / (1200.0 * 1600.0);
                assertEquals("layout " + i + " areaRatio", expectedRatio, r.areaRatio, 0.03);
            } finally {
                page.release();
            }
        }
    }

    @Test
    public void detectsLargeImagesInSourcePixels() {
        // 3000 x 4000 photo (downscaled to 1000 px for the detection): corners are returned in source pixels
        double[][] corners = new double[4][];
        for (int k = 0; k < 4; k++) corners[k] = new double[] { LAYOUTS[0][k][0] * 2.5, LAYOUTS[0][k][1] * 2.5 };
        SyntheticPage page = SyntheticPage.create(3000, 4000, corners, 7);
        try {
            PageDetector.Result r = PageDetector.detect(page.scene);
            double error = PageGeometry.maxCornerDistance(page.corners, r.corners);
            Log.i(TAG, "large: maxError=" + error + " px");
            assertTrue(r.found);
            assertEquals(3000, r.width);
            assertEquals(4000, r.height);
            assertTrue("corner error " + error, error <= SYNTHETIC_TOLERANCE * Math.hypot(3000, 4000));
        } finally {
            page.release();
        }
    }

    @Test
    public void noPageFound() {
        Mat image = new Mat(900, 1200, CvType.CV_8UC3);
        Core.setRNGSeed(3);
        Core.randn(image, 60, 20);
        // A small bright card: less than MIN_AREA_RATIO of the image
        Imgproc.rectangle(image, new Point(100, 100), new Point(400, 300), new Scalar(230, 230, 230), -1);
        try {
            PageDetector.Result r = PageDetector.detect(image);
            assertFalse(r.found);
            assertEquals(0, r.areaRatio, 0);
            double[][] expected = PageGeometry.imageCorners(1200, 900);
            assertEquals(0, PageGeometry.maxCornerDistance(expected, r.corners), 0);
        } finally {
            image.release();
        }
    }

    @Test
    public void warpAndEnhanceSyntheticPage() {
        // 2400 x 3200 photo (8 Mpx): the page is about 1700 x 2400 px
        double[][] corners = new double[4][];
        for (int k = 0; k < 4; k++) corners[k] = new double[] { LAYOUTS[0][k][0] * 2, LAYOUTS[0][k][1] * 2 };
        SyntheticPage page = SyntheticPage.create(2400, 3200, corners, 42);
        Mat warped = null,
            enhanced = null;
        try {
            PageDetector.Result r = PageDetector.detect(page.scene);
            assertTrue(r.found);

            warped = PageWarper.warp(page.scene, r.corners, false, PageWarper.DEFAULT_MAX_SIZE);
            int[] expected = PageGeometry.warpSize(r.corners, false, PageWarper.DEFAULT_MAX_SIZE);
            assertEquals(expected[0], warped.cols(), 1);
            assertEquals(expected[1], warped.rows(), 1);

            PageEnhancer.Quality q = PageEnhancer.quality(warped, PageEnhancer.DEFAULT_BLUR_THRESHOLD, PageEnhancer.DEFAULT_MIN_LONG_SIDE);
            Log.i(
                TAG,
                "warped " + warped.cols() + "x" + warped.rows() + " quality: sharpness=" + q.sharpness + " glareRatio=" + q.glareRatio
            );
            assertFalse("blurry", q.blurry);
            assertFalse("glare", q.glare);
            int longSide = Math.max(warped.cols(), warped.rows());
            assertEquals("tooSmall (long side " + longSide + ")", longSide < PageEnhancer.DEFAULT_MIN_LONG_SIDE, q.tooSmall);

            enhanced = PageEnhancer.enhance(warped);
            assertEquals(warped.size(), enhanced.size());
            int w = enhanced.cols(),
                h = enhanced.rows();
            int x0 = (int) (0.15 * w),
                x1 = (int) (0.85 * w);
            // Paper between the ruled lines
            double minPaper = 255;
            for (int i = 0; i + 1 < SyntheticPage.LINES.length; i++) {
                int y = (int) Math.round(((SyntheticPage.LINES[i] + SyntheticPage.LINES[i + 1]) / 2) * h);
                minPaper = Math.min(minPaper, SyntheticPage.meanGray(enhanced, x0, y - 10, x1, y + 10));
            }
            // Ink of the ruled lines
            double maxInk = 0;
            for (double line : SyntheticPage.LINES) {
                maxInk = Math.max(maxInk, SyntheticPage.darkestRow(enhanced, (int) Math.round(line * h), 15, x0, x1));
            }
            Log.i(TAG, "enhanced: minPaper=" + minPaper + " maxInk=" + maxInk);
            assertTrue("paper " + minPaper, minPaper >= 235);
            assertTrue("ink " + maxInk, maxInk < 120);

            // The blue line keeps its hue (never binarized): B channel clearly above R
            int yBlue = (int) Math.round(SyntheticPage.LINES[3] * h);
            double[] blue = darkestPixelMean(enhanced, yBlue, 15, x0, x1);
            Log.i(TAG, "blue line BGR=" + blue[0] + "," + blue[1] + "," + blue[2]);
            assertTrue("blue kept", blue[0] > blue[2] + 40);
        } finally {
            page.release();
            if (warped != null) warped.release();
            if (enhanced != null) enhanced.release();
        }
    }

    /** BGR mean of the darkest row around yCenter. */
    private static double[] darkestPixelMean(Mat bgr, int yCenter, int window, int x0, int x1) {
        int bestY = yCenter;
        double min = 256;
        for (int y = yCenter - window; y <= yCenter + window; y++) {
            double v = SyntheticPage.meanGray(bgr, x0, y, x1, y + 1);
            if (v < min) {
                min = v;
                bestY = y;
            }
        }
        Mat row = bgr.submat(bestY, bestY + 1, x0, x1);
        double[] mean = Core.mean(row).val;
        row.release();
        return mean;
    }

    @Test
    public void warpA4AndMaxSize() {
        Mat image = new Mat(1600, 1200, CvType.CV_8UC3, new Scalar(200, 200, 200));
        double[][] corners = {
            { 100, 100 },
            { 1100, 100 },
            { 1100, 1500 },
            { 100, 1500 }
        };
        Mat a4 = PageWarper.warp(image, corners, true, 3508);
        Mat capped = PageWarper.warp(image, corners, false, 700);
        try {
            assertEquals(1400, a4.rows());
            assertEquals(Math.round(1400 / Math.sqrt(2)), a4.cols());
            assertEquals(700, capped.rows());
            assertEquals(500, capped.cols());
        } finally {
            image.release();
            a4.release();
            capped.release();
        }
    }

    @Test
    public void qualityFlags() {
        // Glare: a large saturated area
        Mat glare = SyntheticPage.flatPage();
        Imgproc.rectangle(glare, new Point(200, 300), new Point(600, 700), new Scalar(255, 255, 255), -1);
        PageEnhancer.Quality q = PageEnhancer.quality(glare, 60, 1000);
        assertTrue("glare " + q.glareRatio, q.glare);
        assertFalse(q.tooSmall);

        // Blurry: strong Gaussian blur
        Mat blurred = new Mat();
        Imgproc.GaussianBlur(SyntheticPage.flatPage(), blurred, new Size(0, 0), 8);
        q = PageEnhancer.quality(blurred, 60, 2400);
        assertTrue("blurry " + q.sharpness, q.blurry);
        assertFalse(q.glare);
        assertTrue(q.tooSmall);
        glare.release();
        blurred.release();
    }

    @Test
    public void exifOrientationAndCacheFiles() throws Exception {
        // 300 x 200 image, red mark at the top-left corner
        Mat image = new Mat(200, 300, CvType.CV_8UC3, new Scalar(200, 200, 200));
        Imgproc.rectangle(image, new Rect(0, 0, 40, 40), new Scalar(0, 0, 255), -1);
        File file = new File(context().getCacheDir(), "exif-test.jpg");
        try (FileOutputStream out = new FileOutputStream(file)) {
            out.write(ImageLoader.encodeJpeg(image, 95));
        }
        image.release();
        ExifInterface exif = new ExifInterface(file.getAbsolutePath());
        exif.setAttribute(ExifInterface.TAG_ORIENTATION, String.valueOf(ExifInterface.ORIENTATION_ROTATE_90));
        exif.saveAttributes();

        // Absolute path and file:// URI
        for (String uri : new String[] { file.getAbsolutePath(), Uri.fromFile(file).toString() }) {
            Mat loaded = ImageLoader.load(context(), uri);
            assertEquals(CvType.CV_8UC3, loaded.type());
            assertEquals("width after rotation", 200, loaded.cols());
            assertEquals("height after rotation", 300, loaded.rows());
            // Rotated 90° clockwise: the top-left mark is now at the top-right
            double[] topRight = loaded.get(10, 190);
            assertTrue("red at top-right " + topRight[2], topRight[2] > 200 && topRight[0] < 60);

            // Output in the cache directory, as file:// URI, readable again
            String written = ImageLoader.writeJpeg(context(), loaded, 90, "test");
            assertTrue(written, written.startsWith("file://"));
            assertTrue(written, written.contains("/cache/" + ImageLoader.CACHE_DIR + "/"));
            Mat again = ImageLoader.load(context(), written);
            assertEquals(loaded.size(), again.size());
            again.release();
            loaded.release();
            new File(Uri.parse(written).getPath()).delete();
        }
        file.delete();
    }

    @Test
    public void exifOrientationsAll() throws Exception {
        // Mark at the top-left; expected position of the mark (corner) after each orientation
        // 0 = top-left, 1 = top-right, 2 = bottom-right, 3 = bottom-left
        int[] expectedCorner = { 0, 0, 1, 2, 3, 0, 1, 2, 3 };
        for (int orientation = 1; orientation <= 8; orientation++) {
            Mat image = new Mat(200, 300, CvType.CV_8UC3, new Scalar(200, 200, 200));
            Imgproc.rectangle(image, new Rect(0, 0, 40, 40), new Scalar(0, 0, 255), -1);
            File file = new File(context().getCacheDir(), "exif-" + orientation + ".jpg");
            try (FileOutputStream out = new FileOutputStream(file)) {
                out.write(ImageLoader.encodeJpeg(image, 95));
            }
            image.release();
            ExifInterface exif = new ExifInterface(file.getAbsolutePath());
            exif.setAttribute(ExifInterface.TAG_ORIENTATION, String.valueOf(orientation));
            exif.saveAttributes();
            Mat loaded = ImageLoader.load(context(), file.getAbsolutePath());
            boolean swapped = orientation >= 5;
            assertEquals("orientation " + orientation, swapped ? 200 : 300, loaded.cols());
            int w = loaded.cols(),
                h = loaded.rows();
            int[][] probes = {
                { 10, 10 },
                { w - 10, 10 },
                { w - 10, h - 10 },
                { 10, h - 10 }
            };
            int[] p = probes[expectedCorner[orientation]];
            double[] px = loaded.get(p[1], p[0]);
            assertTrue(
                "orientation " + orientation + ": mark expected at corner " + expectedCorner[orientation],
                px[2] > 200 && px[0] < 60
            );
            loaded.release();
            file.delete();
        }
    }
}
