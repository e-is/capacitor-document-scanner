import Foundation
import UIKit
public protocol VNDocumentCameraViewControllerDelegate: AnyObject {
  func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFinishWith scan: VNDocumentCameraScan)
  func documentCameraViewControllerDidCancel(_ controller: VNDocumentCameraViewController)
  func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFailWithError error: Error)
}
open class VNDocumentCameraViewController: UIViewController {
  public class var isSupported: Bool { true }
  public weak var delegate: VNDocumentCameraViewControllerDelegate?
}
open class VNDocumentCameraScan { public var pageCount: Int { 0 }; public func imageOfPage(at index: Int) -> UIImage { UIImage() } }
