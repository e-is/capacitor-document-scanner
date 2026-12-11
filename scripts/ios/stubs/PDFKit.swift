import Foundation
import UIKit
open class PDFPage { public init?(image: UIImage) {} }
open class PDFDocument { public init() {}; public var pageCount: Int { 0 }
  public func insert(_ page: PDFPage, at index: Int) {}; public func write(to url: URL) -> Bool { true } }
