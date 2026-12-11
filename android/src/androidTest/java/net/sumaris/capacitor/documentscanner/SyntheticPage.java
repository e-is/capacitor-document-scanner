package net.sumaris.capacitor.documentscanner;

import org.opencv.core.Core;
import org.opencv.core.CvType;
import org.opencv.core.Mat;
import org.opencv.core.MatOfPoint2f;
import org.opencv.core.Point;
import org.opencv.core.Scalar;
import org.opencv.core.Size;
import org.opencv.imgproc.Imgproc;

/**
 * A synthetic photo of a page: a flat page (off-white paper with dark ruled lines and one blue line) projected with
 * a perspective onto a dark textured background, with a lighting gradient.
 */
final class SyntheticPage {

    static final int PAGE_WIDTH = 1000;
    static final int PAGE_HEIGHT = 1414;
    static final int LINE_THICKNESS = 6;
    /** Vertical position of the ruled lines, as a fraction of the page height. */
    static final double[] LINES = { 0.12, 0.2, 0.28, 0.36, 0.44, 0.52, 0.6, 0.68, 0.76, 0.84 };
    /** Horizontal extent of the lines. */
    static final double LINE_LEFT = 0.08,
        LINE_RIGHT = 0.92;
    static final Scalar PAPER = new Scalar(232, 234, 236);
    static final Scalar INK = new Scalar(40, 40, 40);
    static final Scalar BLUE_INK = new Scalar(170, 70, 30);

    final Mat scene;
    /** Ground truth TL, TR, BR, BL in scene pixels. */
    final double[][] corners;

    private SyntheticPage(Mat scene, double[][] corners) {
        this.scene = scene;
        this.corners = corners;
    }

    static Mat flatPage() {
        Mat page = new Mat(PAGE_HEIGHT, PAGE_WIDTH, CvType.CV_8UC3, PAPER);
        for (int i = 0; i < LINES.length; i++) {
            int y = (int) Math.round(LINES[i] * PAGE_HEIGHT);
            Scalar color = i == 3 ? BLUE_INK : INK;
            Imgproc.line(
                page,
                new Point(LINE_LEFT * PAGE_WIDTH, y),
                new Point(LINE_RIGHT * PAGE_WIDTH, y),
                color,
                LINE_THICKNESS,
                Imgproc.LINE_AA
            );
        }
        Imgproc.putText(page, "SUMARiS 2026", new Point(120, 100), Imgproc.FONT_HERSHEY_SIMPLEX, 2.0, INK, 4, Imgproc.LINE_AA);
        // Text written on the lines (except the blue one), like a filled form
        for (int i = 0; i < LINES.length; i++) {
            if (i == 3) continue;
            int y = (int) Math.round(LINES[i] * PAGE_HEIGHT) - 10;
            String text = i % 2 == 0 ? "Espece 12 cm  Poids 0,45 kg  Lot A" : "Trait 3 - 47.25N 3.12W - sonde 85 m";
            Imgproc.putText(
                page,
                text,
                new Point(LINE_LEFT * PAGE_WIDTH + 10, y),
                Imgproc.FONT_HERSHEY_SIMPLEX,
                1.0,
                INK,
                2,
                Imgproc.LINE_AA
            );
        }
        // Paper grain
        Mat page16 = new Mat();
        page.convertTo(page16, CvType.CV_16SC3);
        Mat grain = new Mat(PAGE_HEIGHT, PAGE_WIDTH, CvType.CV_16SC3);
        Core.randn(grain, 0, 5);
        Core.add(page16, grain, page16);
        page16.convertTo(page, CvType.CV_8UC3);
        page16.release();
        grain.release();
        return page;
    }

    /**
     * @param sceneWidth scene width
     * @param sceneHeight scene height
     * @param corners where the page corners go in the scene (TL, TR, BR, BL)
     */
    static SyntheticPage create(int sceneWidth, int sceneHeight, double[][] corners, long seed) {
        // Dark textured background: gray noise + darker/lighter blobs (all well below the paper brightness)
        Mat scene = new Mat(sceneHeight, sceneWidth, CvType.CV_8UC3);
        Core.setRNGSeed((int) seed);
        Core.randn(scene, 70, 25);
        Imgproc.GaussianBlur(scene, scene, new Size(0, 0), 2);
        java.util.Random random = new java.util.Random(seed);
        for (int i = 0; i < 40; i++) {
            Point center = new Point(random.nextInt(sceneWidth), random.nextInt(sceneHeight));
            int radius = 10 + random.nextInt(60);
            int v = 30 + random.nextInt(70);
            Imgproc.circle(scene, center, radius, new Scalar(v, v + 5, v + 10), -1, Imgproc.LINE_AA);
        }

        // Perspective projection of the flat page
        Mat page = flatPage();
        MatOfPoint2f src = new MatOfPoint2f(
            new Point(0, 0),
            new Point(PAGE_WIDTH - 1, 0),
            new Point(PAGE_WIDTH - 1, PAGE_HEIGHT - 1),
            new Point(0, PAGE_HEIGHT - 1)
        );
        MatOfPoint2f dst = new MatOfPoint2f(
            new Point(corners[0][0], corners[0][1]),
            new Point(corners[1][0], corners[1][1]),
            new Point(corners[2][0], corners[2][1]),
            new Point(corners[3][0], corners[3][1])
        );
        Mat h = Imgproc.getPerspectiveTransform(src, dst);
        Mat projected = new Mat();
        Imgproc.warpPerspective(page, projected, h, new Size(sceneWidth, sceneHeight), Imgproc.INTER_LINEAR);
        Mat mask = new Mat();
        Mat white = new Mat(PAGE_HEIGHT, PAGE_WIDTH, CvType.CV_8UC1, new Scalar(255));
        Imgproc.warpPerspective(white, mask, h, new Size(sceneWidth, sceneHeight), Imgproc.INTER_NEAREST);
        projected.copyTo(scene, mask);

        // Lighting gradient: 75 % (left) to 100 % (right)
        Mat gradient = new Mat(sceneHeight, sceneWidth, CvType.CV_32FC3);
        float[] row = new float[sceneWidth * 3];
        for (int x = 0; x < sceneWidth; x++) {
            float g = 0.75f + (0.25f * x) / (sceneWidth - 1);
            row[3 * x] = g;
            row[3 * x + 1] = g;
            row[3 * x + 2] = g;
        }
        for (int y = 0; y < sceneHeight; y++) gradient.put(y, 0, row);
        Mat sceneF = new Mat();
        scene.convertTo(sceneF, CvType.CV_32FC3);
        Core.multiply(sceneF, gradient, sceneF);
        sceneF.convertTo(scene, CvType.CV_8UC3);
        // Camera softness
        Imgproc.GaussianBlur(scene, scene, new Size(3, 3), 0);

        for (Mat m : new Mat[] { page, src, dst, h, projected, mask, white, gradient, sceneF }) m.release();
        return new SyntheticPage(scene, corners);
    }

    void release() {
        scene.release();
    }

    /** Mean gray value of a region of a BGR image. */
    static double meanGray(Mat bgr, int x0, int y0, int x1, int y1) {
        Mat gray = new Mat();
        Mat roi = bgr.submat(y0, y1, x0, x1);
        Imgproc.cvtColor(roi, gray, Imgproc.COLOR_BGR2GRAY);
        double mean = Core.mean(gray).val[0];
        gray.release();
        roi.release();
        return mean;
    }

    /** Darkest row mean, in rows [yCenter − window, yCenter + window], columns [x0, x1). */
    static double darkestRow(Mat bgr, int yCenter, int window, int x0, int x1) {
        double min = 255;
        for (int y = Math.max(0, yCenter - window); y <= Math.min(bgr.rows() - 1, yCenter + window); y++) {
            min = Math.min(min, meanGray(bgr, x0, y, x1, y + 1));
        }
        return min;
    }
}
