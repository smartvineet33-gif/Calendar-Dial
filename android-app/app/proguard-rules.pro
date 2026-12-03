# Keep WebView JavaScript Bridge methods
-keepclassmembers class com.cadencedial.app.MainActivity$DialerBridge {
    @android.webkit.JavascriptInterface <methods>;
}
