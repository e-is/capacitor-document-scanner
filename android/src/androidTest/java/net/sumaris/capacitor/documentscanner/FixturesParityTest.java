package net.sumaris.capacitor.documentscanner;

import static org.junit.Assert.assertTrue;
import static org.junit.Assume.assumeTrue;

import android.content.res.AssetManager;
import android.util.Log;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.BeforeClass;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.opencv.core.Mat;
import org.opencv.imgproc.Imgproc;

/**
 * Shared fixtures of the Android and web implementations ({@code test/fixtures/}, packaged as androidTest assets):
 * runs every entry of {@code ground-truth.json} with the tolerances of docs/algorithm.md ("Parity checks").
 * Skipped when the fixtures are not there.
 *
 * <p>{@code ground-truth.json}: {@code { "<file>": { "corners": [[x,y] x4 TL,TR,BR,BL] | null, "found": bool,
 * "flags": {"blurry", "glare", "tooSmall"} (optional), "synthetic": bool } }}, images in {@code images/}.
 * The flags are checked on the page warped with the ground truth corners (what {@code enhancePage} receives), or on
 * the whole image when there is no page.
 */
@RunWith(AndroidJUnit4.class)
public class FixturesParityTest {

    private static final String TAG = "FixturesParityTest";
    private static final String GROUND_TRUTH = "ground-truth.json";
    private static final double TOLERANCE = 0.02;
    private static final double SYNTHETIC_TOLERANCE = 0.01;

    @BeforeClass
    public static void init() {
        ImageLoader.initOpenCv();
    }

    private static AssetManager assets() {
        // Assets of the test APK (androidTest source set), not of the library
        return InstrumentationRegistry.getInstrumentation().getContext().getAssets();
    }

    private static byte[] read(String name) throws IOException {
        try (InputStream in = assets().open(name); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[64 * 1024];
            int n;
            while ((n = in.read(buffer)) != -1) out.write(buffer, 0, n);
            return out.toByteArray();
        }
    }

    private static byte[] readImage(String file) throws IOException {
        try {
            return read(file.startsWith("images/") ? file : "images/" + file);
        } catch (IOException e) {
            return read(file);
        }
    }

    private static JSONObject groundTruth() {
        try {
            return new JSONObject(new String(read(GROUND_TRUTH), StandardCharsets.UTF_8));
        } catch (Exception e) {
            return null;
        }
    }

    @Test
    public void groundTruth_allFixtures() throws Exception {
        JSONObject truth = groundTruth();
        assumeTrue("No test/fixtures/" + GROUND_TRUTH + ": skipped", truth != null);

        List<String> failures = new ArrayList<>();
        int count = 0;
        for (Iterator<String> it = truth.keys(); it.hasNext(); ) {
            String file = it.next();
            JSONObject entry = truth.getJSONObject(file);
            count++;
            try {
                checkFixture(file, entry, failures);
            } catch (Exception e) {
                failures.add(file + ": " + e);
            }
        }
        Log.i(TAG, count + " fixtures, " + failures.size() + " failures");
        for (String f : failures) Log.e(TAG, f);
        assertTrue(failures.size() + " fixture failure(s):\n" + String.join("\n", failures), failures.isEmpty());
    }

    private static void checkFixture(String file, JSONObject entry, List<String> failures) throws Exception {
        Mat image = ImageLoader.decode(readImage(file));
        Mat page = null;
        try {
            int w = image.cols(), h = image.rows();
            boolean synthetic = entry.optBoolean("synthetic", false);
            boolean expectedFound = entry.optBoolean("found", true);
            double[][] expected = parseCorners(entry.optJSONArray("corners"));

            // detectPage
            PageDetector.Result r = PageDetector.detect(image);
            String detail = String.format(
                Locale.ROOT,
                "%s: found=%s areaRatio=%.3f",
                file,
                r.found,
                r.areaRatio
            );
            if (r.found != expectedFound) {
                failures.add(file + ": detectPage found=" + r.found + ", expected " + expectedFound);
            } else if (expectedFound && expected != null) {
                double diagonal = Math.hypot(w, h);
                double tolerance = (synthetic ? SYNTHETIC_TOLERANCE : TOLERANCE) * diagonal;
                double error = PageGeometry.maxCornerDistance(expected, r.corners);
                detail += String.format(Locale.ROOT, " maxError=%.1fpx (tolerance %.1f)", error, tolerance);
                if (error > tolerance) {
                    failures.add(String.format(Locale.ROOT, "%s: detectPage corner error %.1f px > %.1f px", file, error, tolerance));
                }
            }

            // warpPage (ground truth corners)
            if (expected != null) {
                int[] size = PageGeometry.warpSize(expected, false, PageWarper.DEFAULT_MAX_SIZE);
                page = PageWarper.warp(image, expected, false, PageWarper.DEFAULT_MAX_SIZE);
                if (Math.abs(page.cols() - size[0]) > 1 || Math.abs(page.rows() - size[1]) > 1) {
                    failures.add(file + ": warpPage size " + page.cols() + "x" + page.rows() + ", expected " + size[0] + "x" + size[1]);
                }
            }

            // enhancePage: flags, and white paper / dark ink on the synthetic pages
            Mat target = page != null ? page : image;
            JSONObject flags = entry.optJSONObject("flags");
            if (flags != null) {
                PageEnhancer.Quality q = PageEnhancer.quality(target, PageEnhancer.DEFAULT_BLUR_THRESHOLD, PageEnhancer.DEFAULT_MIN_LONG_SIDE);
                detail += String.format(Locale.ROOT, " sharpness=%.1f glareRatio=%.4f", q.sharpness, q.glareRatio);
                checkFlag(failures, file, "blurry", flags, q.blurry);
                checkFlag(failures, file, "glare", flags, q.glare);
                checkFlag(failures, file, "tooSmall", flags, q.tooSmall);
            }
            if (synthetic && page != null) {
                Mat enhanced = PageEnhancer.enhance(page);
                Mat gray = new Mat();
                Imgproc.cvtColor(enhanced, gray, Imgproc.COLOR_BGR2GRAY);
                long[] hist = PageDetector.histogram(gray);
                int paper = PageGeometry.percentile(hist, 0.5);
                int ink = PageGeometry.percentile(hist, 0.001);
                detail += " paper=" + paper + " ink=" + ink;
                if (paper < 235) failures.add(file + ": enhancePage paper gray " + paper + " < 235");
                if (ink >= 120) failures.add(file + ": enhancePage ink gray " + ink + " >= 120");
                gray.release();
                enhanced.release();
            }
            Log.i(TAG, detail);
        } finally {
            image.release();
            if (page != null) page.release();
        }
    }

    private static void checkFlag(List<String> failures, String file, String name, JSONObject flags, boolean actual) {
        if (!flags.has(name)) return;
        boolean expected = flags.optBoolean(name);
        if (expected != actual) failures.add(file + ": enhancePage " + name + "=" + actual + ", expected " + expected);
    }

    private static double[][] parseCorners(JSONArray array) throws Exception {
        if (array == null || array.length() != 4) return null;
        double[][] corners = new double[4][];
        for (int i = 0; i < 4; i++) {
            JSONArray p = array.getJSONArray(i);
            corners[i] = new double[] { p.getDouble(0), p.getDouble(1) };
        }
        return corners;
    }
}
