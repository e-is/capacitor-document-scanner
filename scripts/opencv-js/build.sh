#!/usr/bin/env bash
# Build a reduced OpenCV.js (core + imgproc, whitelist in opencv_js.config.py) to WebAssembly,
# as a single JS file with the wasm embedded, with the official platforms/js/build_js.py run inside the
# emscripten/emsdk container image. Output: wasm/opencv.js and wasm/opencv.js.sha256.
#
# Usage: scripts/opencv-js/build.sh
# Env:   OPENCV_VERSION (4.12.0), EMSDK_VERSION (3.1.64), WORK_DIR (scripts/opencv-js/.work),
#        CONTAINER_ENGINE (docker|podman, auto), BUILD_FLAGS (emscripten flags, see below)
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "${SCRIPT_DIR}/../.." && pwd)"
OPENCV_VERSION="${OPENCV_VERSION:-4.12.0}"
EMSDK_VERSION="${EMSDK_VERSION:-3.1.64}"
WORK_DIR="${WORK_DIR:-${SCRIPT_DIR}/.work}"
OUT_DIR="${REPO_DIR}/wasm"
IMAGE="docker.io/emscripten/emsdk:${EMSDK_VERSION}"

# Size-oriented emscripten flags, appended to the build_js.py defaults (-s WASM=1 -s SINGLE_FILE=1 ...).
# (-s FILESYSTEM=0 is not possible: modules/js links with -s FORCE_FILESYSTEM=1)
BUILD_FLAGS="${BUILD_FLAGS:--Oz -s ENVIRONMENT=web,worker,node}"
# Modules not needed by docs/algorithm.md (build_js.py turns them ON by default)
CMAKE_OPTIONS=(
  -DBUILD_opencv_dnn=OFF
  -DBUILD_opencv_features2d=OFF
  -DBUILD_opencv_flann=OFF
  -DBUILD_opencv_calib3d=OFF
  -DBUILD_opencv_photo=OFF
  -DBUILD_opencv_video=OFF
  -DBUILD_opencv_objdetect=OFF
  -DBUILD_EXAMPLES=OFF
  -DBUILD_TESTS=OFF
  -DBUILD_PERF_TESTS=OFF
)

if [ -z "${CONTAINER_ENGINE:-}" ]; then
  # (no `docker --version | grep -q`: with pipefail, grep -q closing the pipe early fails the test)
  DOCKER_VERSION="$(docker --version 2>&1 || true)"
  if command -v podman >/dev/null 2>&1 && { ! command -v docker >/dev/null 2>&1 || [[ "${DOCKER_VERSION,,}" == *podman* ]]; }; then
    CONTAINER_ENGINE=podman
  else
    CONTAINER_ENGINE=docker
  fi
fi
if [ "${CONTAINER_ENGINE}" = "podman" ]; then
  USER_ARGS=(--userns=keep-id)          # rootless podman: output files owned by the current user
else
  USER_ARGS=(-u "$(id -u):$(id -g)")
fi

mkdir -p "${WORK_DIR}" "${OUT_DIR}"
SRC_DIR="${WORK_DIR}/opencv-${OPENCV_VERSION}"
if [ ! -d "${SRC_DIR}" ]; then
  echo "Downloading OpenCV ${OPENCV_VERSION} sources..."
  curl -fsSL -o "${WORK_DIR}/opencv-${OPENCV_VERSION}.tar.gz" \
    "https://github.com/opencv/opencv/archive/refs/tags/${OPENCV_VERSION}.tar.gz"
  tar -xzf "${WORK_DIR}/opencv-${OPENCV_VERSION}.tar.gz" -C "${WORK_DIR}"
fi
cp "${SCRIPT_DIR}/opencv_js.config.py" "${SRC_DIR}/platforms/js/opencv_js.docscanner.config.py"

CMAKE_ARGS=()
for opt in "${CMAKE_OPTIONS[@]}"; do CMAKE_ARGS+=("--cmake_option=${opt}"); done

START=$(date +%s)
"${CONTAINER_ENGINE}" run --rm "${USER_ARGS[@]}" -v "${SRC_DIR}:/src:Z" -w /src "${IMAGE}" \
  emcmake python3 ./platforms/js/build_js.py build_js_docscanner \
    --build_wasm --clean_build_dir \
    --config=./platforms/js/opencv_js.docscanner.config.py \
    "--build_flags=${BUILD_FLAGS}" \
    "${CMAKE_ARGS[@]}"
END=$(date +%s)

cp "${SRC_DIR}/build_js_docscanner/bin/opencv.js" "${OUT_DIR}/opencv.js"
(cd "${OUT_DIR}" && sha256sum opencv.js > opencv.js.sha256)
echo "Built ${OUT_DIR}/opencv.js in $((END - START)) s: $(stat -c %s "${OUT_DIR}/opencv.js") bytes"
cat "${OUT_DIR}/opencv.js.sha256"
