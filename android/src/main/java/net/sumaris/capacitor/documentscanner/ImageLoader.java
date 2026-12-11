package net.sumaris.capacitor.documentscanner;

import android.content.Context;
import android.net.Uri;
import androidx.exifinterface.media.ExifInterface;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.UUID;
import org.opencv.android.OpenCVLoader;
import org.opencv.core.Core;
import org.opencv.core.Mat;
import org.opencv.core.MatOfByte;
import org.opencv.core.MatOfInt;
import org.opencv.imgcodecs.Imgcodecs;

/**
 * Image input/output of the OpenCV fallback (docs/algorithm.md, step 0): decode a JPEG/PNG from a {@code file://} or
 * {@code content://} URI or an absolute path, apply the EXIF orientation, convert to BGR; write JPEG files into the
 * app cache directory.
 */
public final class ImageLoader {

    /** Sub-directory of {@code Context.getCacheDir()} where the plugin writes its images. */
    public static final String CACHE_DIR = "document-scanner";

    private static boolean openCvLoaded;

    private ImageLoader() {}

    /** Load the OpenCV native library (once). */
    public static synchronized void initOpenCv() {
        if (!openCvLoaded) openCvLoaded = OpenCVLoader.initLocal();
        if (!openCvLoaded) throw new IllegalStateException("Cannot load OpenCV");
    }

    /** Read all the bytes of an image given by URI ({@code file://}, {@code content://}) or absolute path. */
    public static byte[] readBytes(Context context, String uriOrPath) throws IOException {
        if (uriOrPath == null || uriOrPath.isEmpty()) throw new IllegalArgumentException("Missing image uri");
        InputStream in;
        if (uriOrPath.startsWith("/")) {
            in = new FileInputStream(uriOrPath);
        } else {
            Uri uri = Uri.parse(uriOrPath);
            String scheme = uri.getScheme();
            if ("file".equals(scheme)) {
                in = new FileInputStream(uri.getPath());
            } else if ("content".equals(scheme) || "android.resource".equals(scheme)) {
                in = context.getContentResolver().openInputStream(uri);
                if (in == null) throw new IOException("Cannot open " + uriOrPath);
            } else {
                throw new IllegalArgumentException("Unsupported image uri: " + uriOrPath);
            }
        }
        try (InputStream input = in; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[64 * 1024];
            int n;
            while ((n = input.read(buffer)) != -1) out.write(buffer, 0, n);
            return out.toByteArray();
        }
    }

    /** Decode an image, apply its EXIF orientation, and return a {@code CV_8UC3} BGR Mat (to be released). */
    public static Mat decode(byte[] bytes) {
        initOpenCv();
        MatOfByte buf = new MatOfByte(bytes);
        // EXIF orientation is applied below with ExifInterface (same as the spec), not by OpenCV
        Mat mat = Imgcodecs.imdecode(buf, Imgcodecs.IMREAD_COLOR | Imgcodecs.IMREAD_IGNORE_ORIENTATION);
        buf.release();
        if (mat == null || mat.empty()) throw new IllegalArgumentException("Cannot decode the image (JPEG or PNG expected)");
        applyOrientation(mat, readOrientation(bytes));
        return mat;
    }

    /** Load an image by URI or path: see {@link #readBytes} and {@link #decode}. */
    public static Mat load(Context context, String uriOrPath) throws IOException {
        return decode(readBytes(context, uriOrPath));
    }

    static int readOrientation(byte[] bytes) {
        try {
            ExifInterface exif = new ExifInterface(new ByteArrayInputStream(bytes));
            return exif.getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL);
        } catch (Exception e) {
            // PNG without EXIF, corrupted metadata...
            return ExifInterface.ORIENTATION_NORMAL;
        }
    }

    /** Rotate/flip the Mat in place according to an EXIF orientation (1 to 8). */
    static void applyOrientation(Mat mat, int orientation) {
        switch (orientation) {
            case ExifInterface.ORIENTATION_FLIP_HORIZONTAL: // 2
                Core.flip(mat, mat, 1);
                break;
            case ExifInterface.ORIENTATION_ROTATE_180: // 3
                Core.rotate(mat, mat, Core.ROTATE_180);
                break;
            case ExifInterface.ORIENTATION_FLIP_VERTICAL: // 4
                Core.flip(mat, mat, 0);
                break;
            case ExifInterface.ORIENTATION_TRANSPOSE: // 5
                transpose(mat);
                break;
            case ExifInterface.ORIENTATION_ROTATE_90: // 6
                Core.rotate(mat, mat, Core.ROTATE_90_CLOCKWISE);
                break;
            case ExifInterface.ORIENTATION_TRANSVERSE: // 7
                transpose(mat);
                Core.flip(mat, mat, -1);
                break;
            case ExifInterface.ORIENTATION_ROTATE_270: // 8
                Core.rotate(mat, mat, Core.ROTATE_90_COUNTERCLOCKWISE);
                break;
            default:
                break;
        }
    }

    private static void transpose(Mat mat) {
        Mat t = new Mat();
        Core.transpose(mat, t);
        t.copyTo(mat);
        t.release();
    }

    /** Encode a BGR Mat as JPEG. */
    public static byte[] encodeJpeg(Mat bgr, int quality) {
        MatOfByte buf = new MatOfByte();
        MatOfInt params = new MatOfInt(Imgcodecs.IMWRITE_JPEG_QUALITY, Math.max(0, Math.min(100, quality)));
        try {
            if (!Imgcodecs.imencode(".jpg", bgr, buf, params)) throw new IllegalStateException("Cannot encode JPEG");
            return buf.toArray();
        } finally {
            buf.release();
            params.release();
        }
    }

    /**
     * Write a BGR Mat as JPEG into {@code getCacheDir()/document-scanner/}.
     *
     * @return the {@code file://} URI of the new file
     */
    public static String writeJpeg(Context context, Mat bgr, int quality, String prefix) throws IOException {
        File dir = new File(context.getCacheDir(), CACHE_DIR);
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("Cannot create " + dir);
        File file = new File(dir, prefix + "-" + UUID.randomUUID() + ".jpg");
        byte[] jpeg = encodeJpeg(bgr, quality);
        try (FileOutputStream out = new FileOutputStream(file)) {
            out.write(jpeg);
        }
        return Uri.fromFile(file).toString();
    }
}
