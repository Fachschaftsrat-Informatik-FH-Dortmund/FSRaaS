import ExpoModulesCore
import PDFKit
import UIKit

// Rendert die erste Seite eines Ticket-PDFs als PNG in das Cache-Verzeichnis
// der App (Capability `semester-ticket`, Requirement „Import eines
// Semesterticket-Bilds"; Change `semesterticket`, design.md Entscheidung 2).
// Nur PDFKit aus dem Betriebssystem. Die aufrufende Seite löscht die erzeugte
// Datei, sobald sie verschlüsselt abgelegt ist.

struct RenderedPage: Record {
  @Field var uri: String = ""
  @Field var widthPx: Int = 0
  @Field var heightPx: Int = 0
  @Field var pageWidthPt: Double = 0
  @Field var pageHeightPt: Double = 0
}

final class PdfUnreadableException: Exception {
  override var code: String { "ERR_TICKET_PDF_UNREADABLE" }
  override var reason: String { "The PDF could not be rendered" }
}

private let minWidthPx = 200
private let maxWidthPx = 4000
private let maxHeightPx = 6000

public class TicketPdfModule: Module {
  public func definition() -> ModuleDefinition {
    Name("TicketPdf")

    AsyncFunction("renderFirstPage") { (fileUri: URL, targetWidthPx: Int) throws -> RenderedPage in
      guard let document = PDFDocument(url: fileUri),
            !document.isLocked,
            document.pageCount > 0,
            let page = document.page(at: 0) else {
        throw PdfUnreadableException()
      }

      // Seitenmaß in PDF-Punkten wie bei Android (PdfRenderer misst die CropBox).
      let bounds = page.bounds(for: .cropBox)
      guard bounds.width > 0, bounds.height > 0 else { throw PdfUnreadableException() }

      var width = Double(min(max(targetWidthPx, minWidthPx), maxWidthPx))
      var height = (width * Double(bounds.height) / Double(bounds.width)).rounded()
      if height > Double(maxHeightPx) {
        height = Double(maxHeightPx)
        width = max(1, (height * Double(bounds.width) / Double(bounds.height)).rounded())
      }
      let size = CGSize(width: width, height: height)
      let scale = CGFloat(width) / bounds.width

      let format = UIGraphicsImageRendererFormat()
      format.scale = 1
      format.opaque = true
      let image = UIGraphicsImageRenderer(size: size, format: format).image { context in
        UIColor.white.setFill()
        context.fill(CGRect(origin: .zero, size: size))
        let cg = context.cgContext
        cg.translateBy(x: 0, y: size.height)
        cg.scaleBy(x: scale, y: -scale)
        cg.translateBy(x: -bounds.origin.x, y: -bounds.origin.y)
        page.draw(with: .cropBox, to: cg)
      }

      guard let data = image.pngData() else { throw PdfUnreadableException() }
      let caches = try FileManager.default.url(
        for: .cachesDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
      let out = caches.appendingPathComponent("ticket-render-\(UUID().uuidString).png")
      try data.write(to: out, options: [.atomic, .completeFileProtection])

      var result = RenderedPage()
      result.uri = out.absoluteString
      result.widthPx = Int(width)
      result.heightPx = Int(height)
      result.pageWidthPt = Double(bounds.width)
      result.pageHeightPt = Double(bounds.height)
      return result
    }
  }
}
