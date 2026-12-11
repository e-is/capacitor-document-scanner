import Foundation
import UIKit
public let CAPPluginReturnPromise = "promise"
public struct CAPPluginMethod { public init(name: String, returnType: String) {} }
public protocol CAPBridgedPlugin { var identifier: String { get }; var jsName: String { get }; var pluginMethods: [CAPPluginMethod] { get } }
public protocol CAPBridgeProtocol: AnyObject { var viewController: UIViewController? { get } }
open class CAPPlugin: NSObject { public weak var bridge: CAPBridgeProtocol? }
open class CAPPluginCall {
  public func getString(_ key: String) -> String? { nil }
  public func getInt(_ key: String) -> Int? { nil }
  public func resolve() {}
  public func resolve(_ data: [String: Any]) {}
  public func reject(_ message: String, _ code: String? = nil, _ error: Error? = nil, _ data: [String: Any]? = nil) {}
}
