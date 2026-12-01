package com.hiperhealth.hphvision

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.DashPathEffect
import android.graphics.Paint
import android.graphics.Path
import android.graphics.pdf.PdfDocument
import android.os.Bundle
import android.os.CancellationSignal
import android.os.ParcelFileDescriptor
import android.print.PageRange
import android.print.PrintAttributes
import android.print.PrintDocumentAdapter
import android.print.PrintDocumentInfo
import android.print.PrintManager
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.uimanager.ViewManager
import java.io.IOException
import kotlin.math.roundToInt

private const val DOCUMENT_NAME = "HPH Vision cardboard template"
private const val POINTS_PER_MM = 72f / 25.4f

class TemplatePrintPackage : ReactPackage {
  override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> =
      listOf(TemplatePrinter(context))

  override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> =
      emptyList()
}

private class TemplatePrinter(context: ReactApplicationContext) :
    ReactContextBaseJavaModule(context) {
  override fun getName(): String = "HphTemplatePrinter"

  @ReactMethod
  fun print(pageSize: String, pages: ReadableArray, promise: Promise) {
    val activity = reactApplicationContext.currentActivity
    if (activity == null) {
      promise.reject("PRINT_UNAVAILABLE", "Open the app before printing a template.")
      return
    }

    val media = if (pageSize == "A4") PrintAttributes.MediaSize.ISO_A4
        else PrintAttributes.MediaSize.NA_LETTER
    activity.runOnUiThread {
      try {
        val manager = activity.getSystemService(Context.PRINT_SERVICE) as PrintManager
        manager.print(
            DOCUMENT_NAME,
            TemplatePrintAdapter(media, pages),
            PrintAttributes.Builder().setMediaSize(media).build(),
        )
        promise.resolve(null)
      } catch (error: RuntimeException) {
        promise.reject("PRINT_UNAVAILABLE", error)
      }
    }
  }
}

private class TemplatePrintAdapter(
    private val media: PrintAttributes.MediaSize,
    private val pages: ReadableArray,
) : PrintDocumentAdapter() {
  override fun onLayout(
      oldAttributes: PrintAttributes?,
      newAttributes: PrintAttributes,
      cancellation: CancellationSignal,
      callback: LayoutResultCallback,
      extras: Bundle?,
  ) {
    if (cancellation.isCanceled) {
      callback.onLayoutCancelled()
      return
    }

    val selected = newAttributes.mediaSize
    if (selected != null &&
        (selected.widthMils != media.widthMils || selected.heightMils != media.heightMils)) {
      callback.onLayoutFailed("Select the paper size chosen in Device setup to preserve the scale.")
      return
    }

    val info = PrintDocumentInfo.Builder("$DOCUMENT_NAME.pdf")
        .setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT)
        .setPageCount(pages.size())
        .build()
    callback.onLayoutFinished(info, newAttributes != oldAttributes)
  }

  override fun onWrite(
      ranges: Array<out PageRange>,
      destination: ParcelFileDescriptor,
      cancellation: CancellationSignal,
      callback: WriteResultCallback,
  ) {
    val pdf = PdfDocument()
    try {
      ParcelFileDescriptor.AutoCloseOutputStream(destination).use { output ->
        for (index in 0 until pages.size()) {
          if (cancellation.isCanceled) {
            callback.onWriteCancelled()
            return
          }
          if (ranges.none { index in it.start..it.end }) continue

          val template = requireNotNull(pages.getMap(index))
          val page = pdf.startPage(
              PdfDocument.PageInfo.Builder(
                  (template.mm("widthMm") * POINTS_PER_MM).roundToInt(),
                  (template.mm("heightMm") * POINTS_PER_MM).roundToInt(),
                  index + 1,
              ).create(),
          )
          try {
            renderPage(page.canvas, requireNotNull(template.getArray("elements")))
          } finally {
            pdf.finishPage(page)
          }
        }
        pdf.writeTo(output)
      }
      if (cancellation.isCanceled) callback.onWriteCancelled()
      else callback.onWriteFinished(ranges)
    } catch (error: IOException) {
      callback.onWriteFailed("Could not write the template PDF.")
    } finally {
      pdf.close()
    }
  }
}

private fun ReadableMap.mm(key: String): Float = getDouble(key).toFloat()

private fun renderPage(canvas: Canvas, elements: ReadableArray) {
  canvas.scale(POINTS_PER_MM, POINTS_PER_MM)
  val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    color = Color.BLACK
    strokeWidth = 0.25f
  }
  val dashed = DashPathEffect(floatArrayOf(2f, 1f), 0f)
  val dotted = DashPathEffect(floatArrayOf(0.5f, 1f), 0f)
  val guideRoles = setOf("guide", "slot", "glue")
  for (index in 0 until elements.size()) {
    val element = requireNotNull(elements.getMap(index))
    val role = element.getString("role")
    paint.style = Paint.Style.STROKE
    paint.color = if (role in guideRoles) Color.DKGRAY else Color.BLACK
    paint.pathEffect = when (role) {
      "fold" -> dashed
      in guideRoles -> dotted
      else -> null
    }
    when (element.getString("kind")) {
      "line" -> {
        val from = requireNotNull(element.getMap("from"))
        val to = requireNotNull(element.getMap("to"))
        canvas.drawLine(from.mm("xMm"), from.mm("yMm"), to.mm("xMm"), to.mm("yMm"), paint)
      }
      "rect", "rounded-rect" -> {
        val origin = requireNotNull(element.getMap("origin"))
        val left = origin.mm("xMm")
        val top = origin.mm("yMm")
        val radius = if (element.hasKey("cornerRadiusMm")) element.mm("cornerRadiusMm") else 0f
        canvas.drawRoundRect(
            left, top, left + element.mm("widthMm"), top + element.mm("heightMm"),
            radius, radius, paint,
        )
      }
      "general" -> {
        val points = requireNotNull(element.getArray("points"))
        val path = Path()
        for (pointIndex in 0 until points.size()) {
          val point = requireNotNull(points.getMap(pointIndex))
          val x = point.mm("xMm")
          val y = point.mm("yMm")
          if (pointIndex == 0) path.moveTo(x, y) else path.lineTo(x, y)
        }
        canvas.drawPath(path, paint)
      }
      "text" -> {
        val origin = requireNotNull(element.getMap("origin"))
        paint.style = Paint.Style.FILL
        paint.textSize = element.mm("sizeMm")
        canvas.drawText(element.getString("fallbackText").orEmpty(), origin.mm("xMm"), origin.mm("yMm"), paint)
      }
    }
  }
}
