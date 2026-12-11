// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "SumarisNetCapacitorDocumentScanner",
    platforms: [.iOS(.v16)],
    products: [
        .library(
            name: "SumarisNetCapacitorDocumentScanner",
            targets: ["DocumentScannerPlugin"])
    ],
    dependencies: [
        .package(name: "capacitor-ios", path: "example-app/ios/App/CapApp-SPM/symlinks/capacitor-ios")
    ],
    targets: [
        .target(
            name: "DocumentScannerPlugin",
            dependencies: [
                .product(name: "Capacitor", package: "capacitor-ios")
            ],
            path: "ios/Sources/DocumentScannerPlugin"),
        .testTarget(
            name: "DocumentScannerPluginTests",
            dependencies: ["DocumentScannerPlugin"],
            path: "ios/Tests/DocumentScannerPluginTests")
    ]
)