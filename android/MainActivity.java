package io.github.wardawgmalvicious.shiftline;

import android.app.Activity;
import android.os.Bundle;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.window.OnBackInvokedDispatcher;

/** The whole app: one full-screen WebView showing the page build.js bundles. */
public class MainActivity extends Activity {
  // localStorage belongs to the page's origin, so changing this URL's scheme
  // or host loses every player's saves.
  private static final String PAGE = "file:///android_asset/index.html";

  private WebView web;

  @SuppressWarnings("deprecation") // setDecorFitsSystemWindows, needed below Android 15
  @Override
  protected void onCreate(Bundle state) {
    super.onCreate(state);
    web = new WebView(this);
    web.setBackgroundColor(getColor(R.color.ink));
    WebSettings settings = web.getSettings();
    settings.setJavaScriptEnabled(true);
    settings.setDomStorageEnabled(true);
    // Heed the page's viewport tag, whose viewport-fit=cover gives it the
    // camera cutout's size to pad by. A WebView ignores the tag by default.
    settings.setUseWideViewPort(true);
    // A WebView scales text by the phone's font size, which a browser tab does
    // not: keep the layout the page was drawn and tested at.
    settings.setTextZoom(100);
    // Android may kill the page's process for its memory, and closes the app
    // too unless this says it is handled: start again from the title. A crash
    // still closes the app, as a page that crashed on loading would do it again.
    web.setWebViewClient(new WebViewClient() {
      @Override
      public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
        if (detail.didCrash()) return false;
        recreate();
        return true;
      }
    });
    // A watched demo runs for most of a minute with no touch.
    web.setKeepScreenOn(true);
    setContentView(web);

    // Android 13 and 14 pad the page clear of the cutout without this; from 15
    // the page always gets the whole screen.
    getWindow().setDecorFitsSystemWindows(false);
    WindowInsetsController bars = getWindow().getInsetsController();
    bars.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
    bars.hide(WindowInsets.Type.systemBars());

    getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
        OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
    web.loadUrl(PAGE);
  }

  // The page takes Back as its Escape key. androidBack(), which build.js adds,
  // says false on the title screen, where Back leaves the app as it leaves any
  // other; a page that never loaded answers null and leaves too.
  private void back() {
    web.evaluateJavascript("window.androidBack && androidBack()", (handled) -> {
      if (!"true".equals(handled)) moveTaskToBack(true);
    });
  }

  // Hides the page, which pauses a run through its visibilitychange handler.
  // Its timers would still run, and one of them plays the music.
  @Override
  protected void onPause() {
    web.onPause();
    web.pauseTimers();
    super.onPause();
  }

  @Override
  protected void onResume() {
    super.onResume();
    web.resumeTimers();
    web.onResume();
  }

  @Override
  protected void onDestroy() {
    web.destroy();
    super.onDestroy();
  }
}
