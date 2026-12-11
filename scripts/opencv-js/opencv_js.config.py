# OpenCV.js whitelist of the document scanner (see docs/algorithm.md).
# Only `core` and `imgproc` are wrapped. `Mat`, `MatVector`, `Size`, `Point`, `Scalar`, `RotatedRect`
# (and `RotatedRect.points`) come from modules/js/src/core_bindings.cpp and are always available.
# Format: same as opencv/platforms/js/opencv_js.config.py (`makeWhiteList` is provided by embindgen.py).

core = {
    '': [
        # docs/algorithm.md: enhancePage (divide, black point, unsharp), quality checks
        'addWeighted', 'divide', 'split', 'merge', 'mean', 'meanStdDev', 'countNonZero', 'inRange',
        'subtract', 'multiply', 'convertScaleAbs', 'LUT', 'minMaxLoc', 'max', 'min',
        # image orientation (EXIF) when it is not applied by the decoder
        'flip', 'rotate', 'transpose',
        'setLogLevel', 'getLogLevel',
    ],
}

imgproc = {
    '': [
        # 0. loading
        'cvtColor', 'resize',
        # 1. detectPage
        'GaussianBlur', 'Canny', 'dilate', 'threshold', 'morphologyEx', 'getStructuringElement',
        'findContours', 'contourArea', 'arcLength', 'approxPolyDP', 'isContourConvex', 'minAreaRect',
        'calcHist',
        # 2. warpPage
        'getPerspectiveTransform', 'warpPerspective',
        # 3. enhancePage
        'Laplacian', 'medianBlur',
    ],
}

white_list = makeWhiteList([core, imgproc])
