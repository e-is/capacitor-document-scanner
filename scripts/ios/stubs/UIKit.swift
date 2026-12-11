import Foundation
open class UIImage { public init() {}; public func jpegData(compressionQuality: CGFloat) -> Data? { Data() } }
open class UIViewController {
  public init() {}
  open func present(_ vc: UIViewController, animated: Bool, completion: (() -> Void)? = nil) {}
  open func dismiss(animated: Bool, completion: (() -> Void)? = nil) {}
}
