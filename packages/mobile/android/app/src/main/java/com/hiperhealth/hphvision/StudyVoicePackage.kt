package com.hiperhealth.hphvision

import android.content.Intent
import android.media.AudioAttributes
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager
import java.util.Locale

class StudyVoicePackage : ReactPackage {
  override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> =
      listOf(StudyVoiceModule(context))

  override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> =
      emptyList()
}

private class StudyVoiceModule(private val context: ReactApplicationContext) :
    ReactContextBaseJavaModule(context), LifecycleEventListener {
  private data class Turn(val id: String, val text: String?, val promise: Promise)

  private val main = Handler(Looper.getMainLooper())
  private var nextId = 0
  private var turn: Turn? = null
  private var timeout: Runnable? = null
  private var tts: TextToSpeech? = null
  private var voiceReady = false
  private var recognizer: SpeechRecognizer? = null
  private var invalidated = false

  init {
    context.addLifecycleEventListener(this)
  }

  override fun getName() = "StudyVoice"

  @ReactMethod
  fun supportsInput(promise: Promise) {
    main.post { promise.resolve(inputAvailable()) }
  }

  @ReactMethod
  fun speak(text: String, promise: Promise) {
    startTurn(text, promise)
  }

  @ReactMethod
  fun listen(promise: Promise) {
    startTurn(null, promise)
  }

  private fun startTurn(text: String?, promise: Promise) {
    main.post {
      finish("cancelled")
      if (invalidated) {
        promise.resolve(response("cancelled"))
        return@post
      }
      val requested = Turn((++nextId).toString(), text, promise)
      turn = requested
      if (text == null) {
        startListening(requested)
      } else {
        setTimeout(requested, 30_000, "outputUnavailable")
        if (voiceReady) {
          play(requested)
        } else if (tts == null) {
          initializeVoice()
        }
      }
    }
  }

  @ReactMethod
  fun cancel() {
    main.post { finish("cancelled") }
  }

  override fun onHostResume() = Unit

  override fun onHostPause() {
    finish("cancelled")
  }

  override fun onHostDestroy() {
    finish("cancelled")
  }

  override fun invalidate() {
    context.removeLifecycleEventListener(this)
    main.post {
      invalidated = true
      finish("cancelled")
      tts?.shutdown()
      tts = null
    }
    super.invalidate()
  }

  private fun inputAvailable(): Boolean =
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
          SpeechRecognizer.isOnDeviceRecognitionAvailable(context)

  private fun initializeVoice() {
    tts = TextToSpeech(context) { status ->
      main.post {
        val engine = tts ?: return@post
        val voice = if (status == TextToSpeech.SUCCESS) {
          engine.voices.orEmpty()
              .filter {
                it.locale.language == Locale.ENGLISH.language &&
                    !it.isNetworkConnectionRequired &&
                    TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED !in it.features.orEmpty()
              }
              .maxWithOrNull(compareBy({ it.locale.country == Locale.US.country }, { it.quality }))
        } else {
          null
        }
        if (voice == null || engine.setVoice(voice) != TextToSpeech.SUCCESS) {
          finish("outputUnavailable")
          engine.shutdown()
          tts = null
          return@post
        }
        voiceReady = true
        engine.setAudioAttributes(
            AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ASSISTANCE_ACCESSIBILITY)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                .build(),
        )
        engine.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
          override fun onStart(utteranceId: String) = Unit
          override fun onError(utteranceId: String) {
            main.post {
              if (turn?.id == utteranceId) finish("outputUnavailable")
            }
          }

          override fun onDone(utteranceId: String) {
            main.post {
              if (turn?.id == utteranceId) finish("spoken")
            }
          }
        })
        turn?.takeIf { it.text != null }?.let(::play)
      }
    }
  }

  private fun play(current: Turn) {
    val text = current.text ?: return
    if (tts?.speak(text, TextToSpeech.QUEUE_FLUSH, null, current.id) != TextToSpeech.SUCCESS) {
      finish("outputUnavailable")
    }
  }

  private fun startListening(current: Turn) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || !inputAvailable()) {
      finish("inputUnavailable")
      return
    }

    try {
      val speech = SpeechRecognizer.createOnDeviceSpeechRecognizer(context)
      recognizer = speech
      speech.setRecognitionListener(object : RecognitionListener {
        override fun onReadyForSpeech(params: Bundle?) {
          if (turn === current) setTimeout(current, 12_000, "retry")
        }

        override fun onBeginningOfSpeech() = Unit
        override fun onRmsChanged(rmsdB: Float) = Unit
        override fun onBufferReceived(buffer: ByteArray?) = Unit
        override fun onEndOfSpeech() = Unit
        override fun onPartialResults(partialResults: Bundle?) = Unit
        override fun onEvent(eventType: Int, params: Bundle?) = Unit

        override fun onError(error: Int) {
          if (turn !== current) return
          val status = when (error) {
            SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT,
            SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> "retry"
            else -> "inputUnavailable"
          }
          finish(status)
        }

        override fun onResults(results: Bundle?) {
          if (turn !== current) return
          val answer = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()
          finish(if (answer == null) "retry" else "heard", answer)
        }
      })
      setTimeout(current, 8_000, "retry")
      speech.startListening(
          Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
              .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
              .putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.US.toLanguageTag())
              .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false),
      )
    } catch (_: RuntimeException) {
      finish("inputUnavailable")
    }
  }

  private fun setTimeout(current: Turn, millis: Long, status: String) {
    timeout?.let { main.removeCallbacks(it) }
    timeout = Runnable { if (turn === current) finish(status) }.also { main.postDelayed(it, millis) }
  }

  private fun response(status: String, answer: String? = null) = Arguments.createMap().apply {
    putString("status", status)
    if (answer != null) putString("answer", answer)
  }

  private fun finish(status: String, answer: String? = null) {
    val current = turn ?: return
    turn = null
    timeout?.let { main.removeCallbacks(it) }
    timeout = null
    recognizer?.destroy()
    recognizer = null
    if (current.text != null && (status == "cancelled" || status == "outputUnavailable")) {
      tts?.stop()
    }
    current.promise.resolve(response(status, answer))
  }
}
