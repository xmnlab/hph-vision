package com.hiperhealth.hphvision

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.uimanager.ViewManager

class BuildInfoPackage : ReactPackage {
  override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> =
      listOf(BuildInfoModule(context))

  override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> =
      emptyList()
}

private class BuildInfoModule(context: ReactApplicationContext) :
    ReactContextBaseJavaModule(context) {
  override fun getName() = "HphBuildInfo"

  override fun getConstants(): Map<String, Any> = mapOf(
      "version" to BuildConfig.VERSION_NAME,
      "commit" to BuildConfig.BUILD_COMMIT,
  )
}
