package com.hiperhealth.hphvision

import android.graphics.Bitmap
import android.graphics.Matrix
import android.hardware.camera2.CameraCharacteristics
import android.os.Build
import android.os.Process
import android.os.SystemClock
import android.util.Size
import android.view.Surface
import android.view.View
import androidx.camera.camera2.interop.Camera2CameraInfo
import androidx.camera.camera2.interop.ExperimentalCamera2Interop
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleOwner
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.ViewManager
import com.facebook.react.uimanager.annotations.ReactProp
import com.facebook.react.uimanager.events.RCTEventEmitter
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.tasks.components.containers.NormalizedLandmark
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.vision.core.RunningMode
import com.google.mediapipe.tasks.vision.facelandmarker.FaceLandmarker
import java.util.concurrent.Executors
import kotlin.math.hypot

class IrisCameraPackage : ReactPackage {
  companion object {
    val isSupported: Boolean
      get() = Build.VERSION.SDK_INT >= Build.VERSION_CODES.N &&
          if (Process.is64Bit()) {
            "arm64-v8a" in Build.SUPPORTED_ABIS
          } else {
            Build.SUPPORTED_ABIS.any { it == "armeabi-v7a" || it == "x86" }
          }
  }
  override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> = emptyList()

  override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> =
      listOf(IrisCameraManager())
}

private class IrisCameraManager : SimpleViewManager<IrisCameraView>() {
  override fun getName(): String = "HphIrisCamera"

  override fun createViewInstance(context: ThemedReactContext) = IrisCameraView(context)

  @ReactProp(name = "eye")
  fun setEye(view: IrisCameraView, eye: String?) {
    view.leftEye = eye == "left"
  }

  override fun getExportedCustomDirectEventTypeConstants(): MutableMap<String, Any> =
      mutableMapOf("topIrisReading" to mapOf("registrationName" to "onIrisReading"))
}

private class IrisCameraView(private val reactContext: ThemedReactContext) : View(reactContext) {
  @Volatile var leftEye = false
  private var stream: IrisCameraStream? = null

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    val lifecycle = reactContext.currentActivity as? LifecycleOwner
    if (lifecycle == null) {
      emit("cameraUnavailable")
      return
    }

    val rotation = display?.rotation ?: Surface.ROTATION_0
    stream = IrisCameraStream(reactContext, lifecycle, rotation, { leftEye }, ::emit).also { it.open() }
  }

  override fun onDetachedFromWindow() {
    stream?.close()
    stream = null
    super.onDetachedFromWindow()
  }

  @Suppress("DEPRECATION")
  private fun emit(status: String, distanceCm: Double? = null) {
    if (!isAttachedToWindow) return
    val metrics = resources.displayMetrics
    val body = Arguments.createMap().apply {
      putString("status", status)
      if (distanceCm != null) putDouble("distanceCm", distanceCm)
      putDouble("pixelsPerMm", metrics.ydpi.toDouble() / 25.4)
    }
    reactContext.getJSModule(RCTEventEmitter::class.java).receiveEvent(id, "topIrisReading", body)
  }
}

@androidx.annotation.OptIn(ExperimentalCamera2Interop::class)
private class IrisCameraStream(
    private val context: ThemedReactContext,
    private val owner: LifecycleOwner,
    private val rotation: Int,
    private val leftEye: () -> Boolean,
    private val emit: (String, Double?) -> Unit,
) {
  private val executor = Executors.newSingleThreadExecutor()
  private val main = ContextCompat.getMainExecutor(context)
  @Volatile private var closed = false
  private var provider: ProcessCameraProvider? = null
  private var analysis: ImageAnalysis? = null
  private var landmarker: FaceLandmarker? = null
  private var lastFrameMs = 0L

  fun open() {
    val future = ProcessCameraProvider.getInstance(context)
    future.addListener({
      if (closed) return@addListener
      try {
        val cameraProvider = future.get()
        provider = cameraProvider
        val useCase = ImageAnalysis.Builder()
            .setTargetResolution(Size(1280, 720))
            .setTargetRotation(rotation)
            .setOutputImageFormat(ImageAnalysis.OUTPUT_IMAGE_FORMAT_RGBA_8888)
            .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
            .build()
        analysis = useCase
        val camera = cameraProvider.bindToLifecycle(owner, CameraSelector.DEFAULT_FRONT_CAMERA, useCase)
        val intrinsics = focalPixels(Camera2CameraInfo.from(camera.cameraInfo))
        if (intrinsics == null) {
          cameraProvider.unbind(useCase)
          emit("cameraUncalibrated", null)
          return@addListener
        }
        useCase.setAnalyzer(executor) { frame -> analyze(frame, intrinsics) }
      } catch (_: Exception) {
        analysis?.let { provider?.unbind(it) }
        emit("cameraUnavailable", null)
      }
    }, main)
  }

  private fun analyze(image: ImageProxy, intrinsics: Pair<Double, Double>) {
    var bitmap: Bitmap? = null
    var upright: Bitmap? = null
    try {
      val now = SystemClock.elapsedRealtime()
      if (closed || now - lastFrameMs < 120) return
      lastFrameMs = now
      val detector = landmarker ?: createLandmarker().also { landmarker = it }
      val source = copyRgbaFrame(image).also { bitmap = it }
      val angle = image.imageInfo.rotationDegrees
      val rotated = Bitmap.createBitmap(
          source, 0, 0, source.width, source.height,
          Matrix().apply { postRotate(angle.toFloat()) }, false,
      ).also { upright = it }
      val mpImage = BitmapImageBuilder(rotated).build()
      val faces = try {
        detector.detectForVideo(mpImage, now).faceLandmarks()
      } finally {
        mpImage.close()
      }
      val distance = faces.singleOrNull()?.let {
        irisDistance(it, image, rotated.width, rotated.height, intrinsics, leftEye())
      }
      main.execute {
        if (!closed) emit(if (distance == null) "align" else "tracking", distance)
      }
    } catch (_: Exception) {
      main.execute {
        if (!closed) {
          close()
          emit("cameraUnavailable", null)
        }
      }
    } finally {
      if (upright !== bitmap) upright?.recycle()
      bitmap?.recycle()
      image.close()
    }
  }

  private fun createLandmarker(): FaceLandmarker {
    val options = FaceLandmarker.FaceLandmarkerOptions.builder()
        .setBaseOptions(BaseOptions.builder().setModelAssetPath("face_landmarker.task").build())
        .setRunningMode(RunningMode.VIDEO)
        .setNumFaces(2)
        .build()
    return FaceLandmarker.createFromOptions(context, options)
  }

  fun close() {
    if (closed) return
    closed = true
    analysis?.let {
      it.clearAnalyzer()
      provider?.unbind(it)
    }
    executor.execute { landmarker?.close() }
    executor.shutdown()
  }

  private fun focalPixels(info: Camera2CameraInfo): Pair<Double, Double>? {
    val calibration = info.getCameraCharacteristic(CameraCharacteristics.LENS_INTRINSIC_CALIBRATION)
    if (calibration != null && calibration.size >= 2 && calibration[0] > 0 && calibration[1] > 0) {
      return calibration[0].toDouble() to calibration[1].toDouble()
    }

    val focalLength = info.getCameraCharacteristic(CameraCharacteristics.LENS_INFO_AVAILABLE_FOCAL_LENGTHS)
        ?.singleOrNull() ?: return null
    val sensorSize = info.getCameraCharacteristic(CameraCharacteristics.SENSOR_INFO_PHYSICAL_SIZE)
        ?: return null
    val pixels = info.getCameraCharacteristic(CameraCharacteristics.SENSOR_INFO_PIXEL_ARRAY_SIZE)
        ?: return null
    if (focalLength <= 0 || sensorSize.width <= 0 || sensorSize.height <= 0) return null
    return (focalLength * pixels.width / sensorSize.width).toDouble() to
        (focalLength * pixels.height / sensorSize.height).toDouble()
  }
}

private fun copyRgbaFrame(image: ImageProxy): Bitmap {
  val plane = image.planes[0]
  val rowBytes = image.width * 4
  val source = plane.buffer.duplicate()
  source.rewind()
  val bitmap = Bitmap.createBitmap(image.width, image.height, Bitmap.Config.ARGB_8888)
  if (plane.rowStride == rowBytes) {
    bitmap.copyPixelsFromBuffer(source)
  } else {
    val packed = java.nio.ByteBuffer.allocate(rowBytes * image.height)
    val row = ByteArray(rowBytes)
    repeat(image.height) { y ->
      source.position(y * plane.rowStride)
      source.get(row)
      packed.put(row)
    }
    packed.rewind()
    bitmap.copyPixelsFromBuffer(packed)
  }
  return bitmap
}

private fun irisDistance(
    landmarks: List<NormalizedLandmark>,
    image: ImageProxy,
    width: Int,
    height: Int,
    focal: Pair<Double, Double>,
    leftEye: Boolean,
): Double? {
  if (landmarks.size < 478) return null
  val (first, second, upperLid, lowerLid) =
      if (leftEye) listOf(474, 476, 386, 374) else listOf(469, 471, 159, 145)
  fun point(index: Int): Pair<Float, Float> =
      (landmarks[index].x() * width) to (landmarks[index].y() * height)
  val (x1, y1) = point(first)
  val (x2, y2) = point(second)
  val (topX, topY) = point(upperLid)
  val (bottomX, bottomY) = point(lowerLid)
  val irisPixels = hypot(x1 - x2, y1 - y2)
  if (irisPixels < 10 || hypot(topX - bottomX, topY - bottomY) < irisPixels * 0.5f) return null
  if (x1 !in 0f..width.toFloat() || x2 !in 0f..width.toFloat() ||
      y1 !in 0f..height.toFloat() || y2 !in 0f..height.toFloat()) return null

  val framePoints = when (image.imageInfo.rotationDegrees) {
    90 -> floatArrayOf(y1, image.height - x1, y2, image.height - x2)
    180 -> floatArrayOf(image.width - x1, image.height - y1, image.width - x2, image.height - y2)
    270 -> floatArrayOf(image.width - y1, x1, image.width - y2, x2)
    else -> floatArrayOf(x1, y1, x2, y2)
  }
  val bufferToSensor = Matrix()
  if (!image.imageInfo.sensorToBufferTransformMatrix.invert(bufferToSensor)) return null
  bufferToSensor.mapPoints(framePoints)
  val angle = hypot(
      (framePoints[0] - framePoints[2]) / focal.first,
      (framePoints[1] - framePoints[3]) / focal.second,
  )
  // Population-average horizontal iris diameter in centimeters.
  return (1.17 / angle).takeIf { it.isFinite() && it in 15.0..150.0 }
}
