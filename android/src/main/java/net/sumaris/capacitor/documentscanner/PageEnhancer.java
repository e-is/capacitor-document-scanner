package net.sumaris.capacitor.documentscanner;

import org.opencv.core.Core;
import org.opencv.core.CvType;
import org.opencv.core.Mat;
import org.opencv.core.MatOfDouble;
import org.opencv.core.Scalar;
import org.opencv.core.Size;
import org.opencv.imgproc.Imgproc;

/**
 * {@code enhancePage}: white paper background (ink colours kept, never binarized), light sharpening, and quality
 * checks (docs/algorithm.md, section 3).
 */
public final class PageEnhancer {

    public static final int BG_LONG_SIDE = 1024;
    public static final double BG_KERNEL_RATIO = 1.0 / 40;
    public static final int BG_MEDIAN = 21;
    public static final double STRETCH_LOW = 0.005;
    public static final double UNSHARP_SIGMA = 1.0;
    public static final double UNSHARP_AMOUNT = 0.5;
    public static final int QUALITY_LONG_SIDE = 1500;
    public static final double DEFAULT_BLUR_THRESHOLD = 60;
    public static final int GLARE_LEVEL = 250;
    public static final double GLARE_RATIO = 0.01;
    public static final int DEFAULT_MIN_LONG_SIDE = 2400;

    public static final class Quality {

        public double sharpness;
        public boolean blurry;
        public double glareRatio;
        public boolean glare;
        public boolean tooSmall;
    }

    private PageEnhancer() {}

    /** Quality checks of the input image (steps 1 to 3). The input Mat is not modified. */
    public static Quality quality(Mat bgr, double blurThreshold, int minLongSide) {
        ImageLoader.initOpenCv();
        int width = bgr.cols(),
            height = bgr.rows();
        double s = PageGeometry.scaleToLongSide(width, height, QUALITY_LONG_SIDE, true);
        int[] size = PageGeometry.scaledSize(width, height, s);
        Mat resized = new Mat();
        Imgproc.resize(bgr, resized, new Size(size[0], size[1]), 0, 0, s < 1 ? Imgproc.INTER_AREA : Imgproc.INTER_LINEAR);

        // 1. Sharpness: variance of the Laplacian
        Mat gray = new Mat();
        Imgproc.cvtColor(resized, gray, Imgproc.COLOR_BGR2GRAY);
        Mat lap = new Mat();
        Imgproc.Laplacian(gray, lap, CvType.CV_64F, 1);
        MatOfDouble mean = new MatOfDouble();
        MatOfDouble stddev = new MatOfDouble();
        Core.meanStdDev(lap, mean, stddev);
        double sd = stddev.toArray()[0];
        gray.release();
        lap.release();
        mean.release();
        stddev.release();

        // 2. Glare: the 3 channels >= GLARE_LEVEL
        Mat saturated = new Mat();
        Core.inRange(resized, new Scalar(GLARE_LEVEL, GLARE_LEVEL, GLARE_LEVEL), new Scalar(255, 255, 255), saturated);
        double glareRatio = (double) Core.countNonZero(saturated) / ((double) resized.cols() * resized.rows());
        saturated.release();
        resized.release();

        Quality q = new Quality();
        q.sharpness = sd * sd;
        q.blurry = q.sharpness < blurThreshold;
        q.glareRatio = glareRatio;
        q.glare = glareRatio > GLARE_RATIO;
        // 3. Size
        q.tooSmall = Math.max(width, height) < minLongSide;
        return q;
    }

    /** Enhancement (steps 4 to 7). The input Mat is not modified; returns a new BGR Mat (to be released). */
    public static Mat enhance(Mat bgr) {
        ImageLoader.initOpenCv();
        int width = bgr.cols(),
            height = bgr.rows();

        // 4. Background estimation (per channel: the morphology and median filters work channel by channel)
        double s = PageGeometry.scaleToLongSide(width, height, BG_LONG_SIDE, true);
        int[] size = PageGeometry.scaledSize(width, height, s);
        Mat bg = new Mat();
        Imgproc.resize(bgr, bg, new Size(size[0], size[1]), 0, 0, Imgproc.INTER_AREA);
        int k = PageGeometry.odd((int) Math.round(BG_LONG_SIDE * BG_KERNEL_RATIO));
        Mat kernel = Imgproc.getStructuringElement(Imgproc.MORPH_ELLIPSE, new Size(k, k));
        Imgproc.morphologyEx(bg, bg, Imgproc.MORPH_CLOSE, kernel);
        kernel.release();
        Imgproc.medianBlur(bg, bg, BG_MEDIAN);
        Mat background = new Mat();
        Imgproc.resize(bg, background, new Size(width, height), 0, 0, Imgproc.INTER_LINEAR);
        bg.release();

        // 5. Divide: out = min(255, input * 255 / max(background, 1)) (8-bit saturated)
        Core.max(background, new Scalar(1, 1, 1), background);
        Mat out = new Mat();
        Core.divide(bgr, background, out, 255);
        background.release();

        // 6. Black point
        Mat gray = new Mat();
        Imgproc.cvtColor(out, gray, Imgproc.COLOR_BGR2GRAY);
        int lo = PageGeometry.percentile(PageDetector.histogram(gray), STRETCH_LOW);
        gray.release();
        if (lo > 0 && lo < 255) {
            double alpha = 255.0 / (255 - lo);
            out.convertTo(out, -1, alpha, -lo * alpha);
        }

        // 7. Unsharp mask
        Mat blur = new Mat();
        Imgproc.GaussianBlur(out, blur, new Size(0, 0), UNSHARP_SIGMA);
        Core.addWeighted(out, 1 + UNSHARP_AMOUNT, blur, -UNSHARP_AMOUNT, 0, out);
        blur.release();
        return out;
    }
}
