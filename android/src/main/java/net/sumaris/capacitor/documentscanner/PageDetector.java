package net.sumaris.capacitor.documentscanner;

import java.util.ArrayList;
import java.util.List;
import org.opencv.core.Mat;
import org.opencv.core.MatOfFloat;
import org.opencv.core.MatOfInt;
import org.opencv.core.MatOfPoint;
import org.opencv.core.MatOfPoint2f;
import org.opencv.core.Point;
import org.opencv.core.RotatedRect;
import org.opencv.core.Size;
import org.opencv.imgproc.Imgproc;

/** {@code detectPage}: outline of a paper page in a photo (docs/algorithm.md, section 1). */
public final class PageDetector {

    public static final int DETECT_LONG_SIDE = 1000;
    public static final double MIN_AREA_RATIO = 0.20;
    public static final double APPROX_EPSILON = 0.02;
    public static final int MAX_CONTOURS = 10;
    /** A candidate this large is the image border, not a page. */
    public static final double MAX_AREA_RATIO = 0.98;
    /** A candidate with a side along an image side (within this ratio of the long side) is cut by the border. */
    public static final double BORDER_MARGIN = 0.01;

    public static final class Result {

        public boolean found;
        /** TL, TR, BR, BL in source pixels. */
        public double[][] corners;
        public int width;
        public int height;
        public double areaRatio;
    }

    private static final class Candidate {

        final double[][] points;
        final double area;

        Candidate(double[][] points, double area) {
            this.points = points;
            this.area = area;
        }
    }

    private PageDetector() {}

    /** Detect the page in a BGR image (EXIF orientation already applied). The input Mat is not modified. */
    public static Result detect(Mat bgr) {
        ImageLoader.initOpenCv();
        int width = bgr.cols(),
            height = bgr.rows();

        // 1. Resize (no upscale)
        double s = PageGeometry.scaleToLongSide(width, height, DETECT_LONG_SIDE, false);
        Mat small = new Mat();
        if (s < 1) {
            int[] size = PageGeometry.scaledSize(width, height, s);
            Imgproc.resize(bgr, small, new Size(size[0], size[1]), 0, 0, Imgproc.INTER_AREA);
        } else {
            bgr.copyTo(small);
        }
        int detectWidth = small.cols(),
            detectHeight = small.rows();
        double imageArea = (double) detectWidth * detectHeight;

        // 2. Gray + blur
        Mat gray = new Mat();
        Imgproc.cvtColor(small, gray, Imgproc.COLOR_BGR2GRAY);
        small.release();
        Imgproc.GaussianBlur(gray, gray, new Size(5, 5), 0);

        // 3.A Canny with automatic thresholds, dilated
        double[] t = PageGeometry.cannyThresholds(PageGeometry.percentile(histogram(gray), 0.5));
        Mat edges = new Mat();
        Imgproc.Canny(gray, edges, t[0], t[1]);
        Mat k3 = Imgproc.getStructuringElement(Imgproc.MORPH_RECT, new Size(3, 3));
        Imgproc.dilate(edges, edges, k3, new Point(-1, -1), 1);
        k3.release();

        // 3.B Bright paper mask
        Mat mask = new Mat();
        Imgproc.threshold(gray, mask, 0, 255, Imgproc.THRESH_BINARY + Imgproc.THRESH_OTSU);
        Mat k9 = Imgproc.getStructuringElement(Imgproc.MORPH_RECT, new Size(9, 9));
        Imgproc.morphologyEx(mask, mask, Imgproc.MORPH_CLOSE, k9);
        k9.release();
        gray.release();

        // 4. Candidates of both maps
        List<Candidate> strong = new ArrayList<>();
        List<Candidate> weak = new ArrayList<>();
        collectCandidates(edges, imageArea, strong, weak);
        collectCandidates(mask, imageArea, strong, weak);
        edges.release();
        mask.release();

        // 5. Largest candidate (4-vertex first), excluding the image border
        Candidate best = largest(strong, detectWidth, detectHeight);
        if (best == null) best = largest(weak, detectWidth, detectHeight);

        Result result = new Result();
        result.width = width;
        result.height = height;
        if (best == null) {
            result.found = false;
            result.corners = PageGeometry.imageCorners(width, height);
            result.areaRatio = 0;
        } else {
            // 6. Order, 7. scale back and clamp, 8. area ratio
            result.found = true;
            result.corners = PageGeometry.unscaleAndClamp(PageGeometry.orderCorners(best.points), s, width, height);
            result.areaRatio = best.area / imageArea;
        }
        return result;
    }

    private static void collectCandidates(Mat binary, double imageArea, List<Candidate> strong, List<Candidate> weak) {
        List<MatOfPoint> contours = new ArrayList<>();
        Mat hierarchy = new Mat();
        Imgproc.findContours(binary, contours, hierarchy, Imgproc.RETR_LIST, Imgproc.CHAIN_APPROX_SIMPLE);
        hierarchy.release();

        // Keep the MAX_CONTOURS largest
        List<double[]> areas = new ArrayList<>(); // {area, index}
        for (int i = 0; i < contours.size(); i++) areas.add(new double[] { Imgproc.contourArea(contours.get(i)), i });
        areas.sort((a, b) -> Double.compare(b[0], a[0]));
        double minArea = MIN_AREA_RATIO * imageArea;

        for (int r = 0; r < Math.min(MAX_CONTOURS, areas.size()); r++) {
            double contourArea = areas.get(r)[0];
            MatOfPoint contour = contours.get((int) areas.get(r)[1]);
            MatOfPoint2f contour2f = new MatOfPoint2f(contour.toArray());
            MatOfPoint2f approx = new MatOfPoint2f();
            Imgproc.approxPolyDP(contour2f, approx, APPROX_EPSILON * Imgproc.arcLength(contour2f, true), true);
            Point[] vertices = approx.toArray();
            boolean added = false;
            if (vertices.length == 4) {
                MatOfPoint approxInt = new MatOfPoint(vertices);
                double area = Imgproc.contourArea(approx);
                if (Imgproc.isContourConvex(approxInt) && area >= minArea) {
                    strong.add(new Candidate(toArray(vertices), area));
                    added = true;
                }
                approxInt.release();
            }
            if (!added && contourArea >= minArea) {
                RotatedRect rect = Imgproc.minAreaRect(contour2f);
                Point[] box = new Point[4];
                rect.points(box);
                weak.add(new Candidate(toArray(box), rect.size.area()));
            }
            contour2f.release();
            approx.release();
        }
        for (MatOfPoint c : contours) c.release();
    }

    /** Step 5: largest candidate below MAX_AREA_RATIO of the image, not cut by the image border. */
    private static Candidate largest(List<Candidate> candidates, int width, int height) {
        double imageArea = (double) width * height;
        Candidate best = null;
        for (Candidate c : candidates) {
            if (c.area >= MAX_AREA_RATIO * imageArea) continue;
            if (PageGeometry.touchesBorder(c.points, width, height, BORDER_MARGIN)) continue;
            if (best == null || c.area > best.area) best = c;
        }
        return best;
    }

    private static double[][] toArray(Point[] points) {
        double[][] out = new double[points.length][];
        for (int i = 0; i < points.length; i++) out[i] = new double[] { points[i].x, points[i].y };
        return out;
    }

    /** 256-bin histogram of a CV_8UC1 Mat. */
    static long[] histogram(Mat gray) {
        Mat hist = new Mat();
        List<Mat> images = new ArrayList<>();
        images.add(gray);
        MatOfInt channels = new MatOfInt(0);
        MatOfInt histSize = new MatOfInt(256);
        MatOfFloat ranges = new MatOfFloat(0f, 256f);
        Mat noMask = new Mat();
        Imgproc.calcHist(images, channels, noMask, hist, histSize, ranges);
        noMask.release();
        long[] out = new long[256];
        float[] values = new float[256];
        hist.get(0, 0, values);
        for (int i = 0; i < 256; i++) out[i] = Math.round(values[i]);
        hist.release();
        channels.release();
        histSize.release();
        ranges.release();
        return out;
    }
}
