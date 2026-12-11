package net.sumaris.capacitor.documentscanner;

import org.opencv.core.Core;
import org.opencv.core.Mat;
import org.opencv.core.MatOfPoint2f;
import org.opencv.core.Point;
import org.opencv.core.Size;
import org.opencv.imgproc.Imgproc;

/** {@code warpPage}: crop and straighten a page from its 4 corners (docs/algorithm.md, section 2). */
public final class PageWarper {

    public static final int DEFAULT_MAX_SIZE = 3508;
    public static final int DEFAULT_QUALITY = 92;

    private PageWarper() {}

    /**
     * @param bgr source image (EXIF orientation applied), not modified
     * @param corners TL, TR, BR, BL in source pixels
     * @return the warped page (BGR, to be released)
     */
    public static Mat warp(Mat bgr, double[][] corners, boolean a4, int maxSize) {
        ImageLoader.initOpenCv();
        if (corners == null || corners.length != 4) throw new IllegalArgumentException("4 corners expected");
        int[] size = PageGeometry.warpSize(corners, a4, maxSize);
        int w = size[0],
            h = size[1];
        MatOfPoint2f src = new MatOfPoint2f(
            new Point(corners[0][0], corners[0][1]),
            new Point(corners[1][0], corners[1][1]),
            new Point(corners[2][0], corners[2][1]),
            new Point(corners[3][0], corners[3][1])
        );
        MatOfPoint2f dst = new MatOfPoint2f(new Point(0, 0), new Point(w - 1, 0), new Point(w - 1, h - 1), new Point(0, h - 1));
        Mat m = Imgproc.getPerspectiveTransform(src, dst);
        Mat out = new Mat();
        Imgproc.warpPerspective(bgr, out, m, new Size(w, h), Imgproc.INTER_CUBIC, Core.BORDER_REPLICATE);
        src.release();
        dst.release();
        m.release();
        return out;
    }
}
