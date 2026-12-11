import Capacitor
import Foundation
import PDFKit
import UIKit
import VisionKit

/**
 * iOS: the document scanner of the system (VisionKit `VNDocumentCameraViewController`, iOS 13+), the iOS
 * equivalent of the Google ML Kit scanner of Android.
 *
 * Only `isScannerAvailable`, `installScanner` and `scanDocument` are native: the OpenCV fallback methods
 * (`detectPage`, `warpPage`, `enhancePage`) are not listed in `pluginMethods`, so Capacitor runs them with the web
 * implementation (OpenCV.js in WKWebView), registered for `ios` in `src/index.ts`.
 */
@objc(DocumentScannerPlugin)
public class DocumentScannerPlugin: CAPPlugin, CAPBridgedPlugin, VNDocumentCameraViewControllerDelegate {
    public let identifier = "DocumentScannerPlugin"
    public let jsName = "DocumentScanner"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isScannerAvailable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "installScanner", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "scanDocument", returnType: CAPPluginReturnPromise)
    ]

    static let defaultPageLimit = 10
    static let jpegQuality: CGFloat = 0.92
    static let outputFolder = "document-scanner"

    private var scanCall: CAPPluginCall?
    private var scanOptions = ScanOptions(pageLimit: DocumentScannerPlugin.defaultPageLimit, jpeg: true, pdf: false)

    struct ScanOptions {
        let pageLimit: Int
        let jpeg: Bool
        let pdf: Bool
    }

    @objc func isScannerAvailable(_ call: CAPPluginCall) {
        if VNDocumentCameraViewController.isSupported {
            call.resolve(["available": true])
        } else {
            // no camera (note: the iOS simulator reports the scanner as supported, without a camera)
            call.resolve(["available": false, "reason": "unsupported-device"])
        }
    }

    /** Nothing to download on iOS: the scanner is part of the system. */
    @objc func installScanner(_ call: CAPPluginCall) {
        call.resolve()
    }

    @objc func scanDocument(_ call: CAPPluginCall) {
        guard VNDocumentCameraViewController.isSupported else {
            call.reject("The document scanner is not supported on this device.", "UNAVAILABLE")
            return
        }
        if scanCall != nil {
            call.reject("A scan is already in progress.", "BUSY")
            return
        }
        let formats = call.getString("resultFormats") ?? "JPEG"
        scanOptions = ScanOptions(
            pageLimit: max(1, call.getInt("pageLimit") ?? DocumentScannerPlugin.defaultPageLimit),
            jpeg: formats == "JPEG" || formats == "JPEG_PDF",
            pdf: formats == "PDF" || formats == "JPEG_PDF"
        )
        // Not supported by VisionKit: galleryImportAllowed, scannerMode (VisionKit always offers crop and filters)
        scanCall = call

        DispatchQueue.main.async { [weak self] in
            guard let self = self, let viewController = self.bridge?.viewController else {
                self?.finishScan { call in call.reject("No view controller to present the scanner.") }
                return
            }
            let scanner = VNDocumentCameraViewController()
            scanner.delegate = self
            viewController.present(scanner, animated: true)
        }
    }

    // MARK: - VNDocumentCameraViewControllerDelegate

    public func documentCameraViewController(_ controller: VNDocumentCameraViewController,
                                             didFinishWith scan: VNDocumentCameraScan) {
        // Read the images before dismissing (the scan is valid during this call)
        let count = min(scan.pageCount, scanOptions.pageLimit)
        let images = (0..<count).map { scan.imageOfPage(at: $0) }
        let options = scanOptions
        controller.dismiss(animated: true)

        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            do {
                let result = try DocumentScannerPlugin.save(images: images, options: options)
                self?.finishScan { call in call.resolve(result) }
            } catch {
                self?.finishScan { call in call.reject("Cannot save the scanned pages: \(error.localizedDescription)", nil, error) }
            }
        }
    }

    public func documentCameraViewControllerDidCancel(_ controller: VNDocumentCameraViewController) {
        controller.dismiss(animated: true)
        finishScan { call in call.reject("Scan cancelled", "CANCELED") }
    }

    public func documentCameraViewController(_ controller: VNDocumentCameraViewController,
                                             didFailWithError error: Error) {
        controller.dismiss(animated: true)
        finishScan { call in call.reject("Scan failed: \(error.localizedDescription)", nil, error) }
    }

    // MARK: - Helpers

    /** Settle the pending `scanDocument` call once (on the main thread, which owns `scanCall`). */
    private func finishScan(_ complete: @escaping (CAPPluginCall) -> Void) {
        DispatchQueue.main.async {
            guard let call = self.scanCall else { return }
            self.scanCall = nil
            complete(call)
        }
    }

    /** Write the pages (JPEG) and/or a PDF in `Library/Caches/document-scanner/`; return `{ pages, pdf }`. */
    static func save(images: [UIImage], options: ScanOptions) throws -> [String: Any] {
        let folder = try outputDirectory()
        let prefix = "scan-\(Int(Date().timeIntervalSince1970 * 1000))"
        var result: [String: Any] = [:]

        if options.jpeg {
            var pages: [String] = []
            for (index, image) in images.enumerated() {
                guard let data = image.jpegData(compressionQuality: jpegQuality) else {
                    throw ScanError.encoding(index)
                }
                let url = folder.appendingPathComponent("\(prefix)-\(index + 1).jpg")
                try data.write(to: url, options: .atomic)
                pages.append(url.absoluteString)
            }
            result["pages"] = pages
        }

        if options.pdf {
            let document = PDFDocument()
            for (index, image) in images.enumerated() {
                guard let page = PDFPage(image: image) else { throw ScanError.encoding(index) }
                document.insert(page, at: document.pageCount)
            }
            let url = folder.appendingPathComponent("\(prefix).pdf")
            guard document.write(to: url) else { throw ScanError.pdf }
            result["pdf"] = ["uri": url.absoluteString, "pageCount": document.pageCount]
        }
        return result
    }

    static func outputDirectory() throws -> URL {
        let caches = try FileManager.default.url(for: .cachesDirectory, in: .userDomainMask,
                                                 appropriateFor: nil, create: true)
        let folder = caches.appendingPathComponent(outputFolder, isDirectory: true)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        return folder
    }

    enum ScanError: LocalizedError {
        case encoding(Int)
        case pdf

        var errorDescription: String? {
            switch self {
            case .encoding(let index): return "cannot encode page \(index + 1)"
            case .pdf: return "cannot write the PDF"
            }
        }
    }
}
