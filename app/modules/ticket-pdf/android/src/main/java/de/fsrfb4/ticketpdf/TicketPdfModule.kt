package de.fsrfb4.ticketpdf

import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.ParcelFileDescriptor
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import java.io.File
import java.io.FileOutputStream
import java.util.UUID
import kotlin.math.roundToInt

// Rendert die erste Seite eines Ticket-PDFs als PNG in das Cache-Verzeichnis
// der App (Capability `semester-ticket`, Requirement „Import eines
// Semesterticket-Bilds"; Change `semesterticket`, design.md Entscheidung 2).
// Nur Plattform-API (android.graphics.pdf.PdfRenderer), keine Fremdbibliothek —
// F-Droid-tauglich (NFR-N-170/210). Die aufrufende Seite löscht die erzeugte
// Datei, sobald sie verschlüsselt abgelegt ist.

class RenderedPage : Record {
  @Field var uri: String = ""
  @Field var widthPx: Int = 0
  @Field var heightPx: Int = 0
  @Field var pageWidthPt: Double = 0.0
  @Field var pageHeightPt: Double = 0.0
}

internal class PdfUnreadableException(cause: Throwable?) :
  CodedException("ERR_TICKET_PDF_UNREADABLE", "The PDF could not be rendered", cause)

private const val MIN_WIDTH_PX = 200
private const val MAX_WIDTH_PX = 4000
private const val MAX_HEIGHT_PX = 6000

class TicketPdfModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("TicketPdf")

    AsyncFunction("renderFirstPage") { fileUri: String, targetWidthPx: Int ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      val path = Uri.parse(fileUri).path ?: throw PdfUnreadableException(null)

      try {
        ParcelFileDescriptor.open(File(path), ParcelFileDescriptor.MODE_READ_ONLY).use { fd ->
          PdfRenderer(fd).use { renderer ->
            if (renderer.pageCount < 1) throw PdfUnreadableException(null)
            renderer.openPage(0).use { page ->
              val widthPt = page.width.toDouble()
              val heightPt = page.height.toDouble()
              if (widthPt <= 0 || heightPt <= 0) throw PdfUnreadableException(null)

              var width = targetWidthPx.coerceIn(MIN_WIDTH_PX, MAX_WIDTH_PX)
              var height = (width * heightPt / widthPt).roundToInt()
              if (height > MAX_HEIGHT_PX) {
                height = MAX_HEIGHT_PX
                width = (height * widthPt / heightPt).roundToInt().coerceAtLeast(1)
              }

              val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
              try {
                bitmap.eraseColor(Color.WHITE)
                page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                val out = File(context.cacheDir, "ticket-render-${UUID.randomUUID()}.png")
                FileOutputStream(out).use { stream ->
                  if (!bitmap.compress(Bitmap.CompressFormat.PNG, 100, stream)) {
                    out.delete()
                    throw PdfUnreadableException(null)
                  }
                }
                RenderedPage().apply {
                  uri = Uri.fromFile(out).toString()
                  widthPx = width
                  heightPx = height
                  pageWidthPt = widthPt
                  pageHeightPt = heightPt
                }
              } finally {
                bitmap.recycle()
              }
            }
          }
        }
      } catch (e: CodedException) {
        throw e
      } catch (e: Exception) {
        // Beschädigte, verschlüsselte oder unlesbare PDF: als eigener Code an
        // JS, dort mit Formathinweis gemeldet (SEC-F-060: nicht verschluckt).
        throw PdfUnreadableException(e)
      }
    }
  }
}
