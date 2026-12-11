#!/usr/bin/env bash
# Type-check the iOS plugin (Swift) on Linux, without Xcode: the Apple frameworks it uses (UIKit, VisionKit,
# PDFKit) and Capacitor are replaced by minimal stubs (scripts/ios/stubs/, signatures only), in the official
# Swift container. It catches syntax and type errors in our code, NOT the errors against the real SDKs:
# the real build is `npm run verify:ios` on macOS.
#
# Usage: scripts/ios/typecheck.sh            (needs podman or docker)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
ENGINE="$(command -v podman || command -v docker)"
IMAGE="${SWIFT_IMAGE:-docker.io/library/swift:6.1}"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
cp "$ROOT"/scripts/ios/stubs/*.swift "$WORK/"
# No Objective-C runtime on Linux: drop the @objc attributes (needed on iOS only)
for f in "$ROOT"/ios/Sources/DocumentScannerPlugin/*.swift; do
  sed -E 's/^@objc\([A-Za-z]+\)$//; s/@objc func/func/' "$f" > "$WORK/Plugin-$(basename "$f")"
done
"$ENGINE" run --rm -v "$WORK":/w:Z -v "$ROOT":/src:ro,Z "$IMAGE" bash -c '
  set -e; cd /w
  for m in UIKit VisionKit PDFKit Capacitor; do
    swiftc -emit-module -module-name $m -parse-as-library -I . $m.swift -o $m.swiftmodule
  done
  swiftc -typecheck -swift-version 5 -warnings-as-errors -I . -parse-as-library Plugin-*.swift
  swiftc -parse /src/Package.swift
  echo "iOS typecheck OK (stubs)"'
