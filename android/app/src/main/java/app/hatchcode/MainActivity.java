package app.hatchcode;

import android.Manifest;
import android.app.Activity;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.Insets;
import android.graphics.Rect;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.util.Base64;
import android.view.DisplayCutout;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedDispatcher;

import com.google.mlkit.vision.barcode.BarcodeScanner;
import com.google.mlkit.vision.barcode.BarcodeScannerOptions;
import com.google.mlkit.vision.barcode.BarcodeScanning;
import com.google.mlkit.vision.barcode.common.Barcode;
import com.google.mlkit.vision.common.InputImage;

import org.json.JSONObject;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/** Shows the game from the web folder, and lends it the camera and a barcode reader. */
public class MainActivity extends Activity {
    // Reserved by Google for local files. A real https origin is needed for the camera and for saving pets.
    private static final String HOST = "appassets.androidplatform.net";

    private static final String RELEASES = "https://github.com/J9B1/hatchcode/releases/download/";
    private static final String INSTALL_STATUS = "app.hatchcode.INSTALL_STATUS";

    private volatile String hole = "0,0,0,0";
    private FrameLayout frame;
    private WebView web;
    private PermissionRequest waiting;
    private BarcodeScanner scanner;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        scanner = BarcodeScanning.getClient(new BarcodeScannerOptions.Builder()
                .setBarcodeFormats(Barcode.FORMAT_EAN_13, Barcode.FORMAT_EAN_8, Barcode.FORMAT_UPC_A).build());

        web = new WebView(this);
        web.setBackgroundColor(Color.TRANSPARENT);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setMediaPlaybackRequiresUserGesture(false);
        web.getSettings().setTextZoom(100);
        web.addJavascriptInterface(this, "Android");
        web.setWebViewClient(new LocalFiles());
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest request) {
                if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                    allowCamera(request);
                } else {
                    waiting = request;
                    requestPermissions(new String[]{Manifest.permission.CAMERA}, 1);
                }
            }
        });

        frame = new FrameLayout(this);
        frame.addView(web);
        // Shrinks above the keyboard; the page itself keeps clear of the camera hole.
        frame.setOnApplyWindowInsetsListener((view, insets) -> {
            if (Build.VERSION.SDK_INT >= 28) findHole(insets.getDisplayCutout());
            if (Build.VERSION.SDK_INT >= 30) {
                Insets in = insets.getInsets(WindowInsets.Type.ime());
                view.setPadding(in.left, in.top, in.right, in.bottom);
                return new WindowInsets.Builder().setDisplayCutout(insets.getDisplayCutout())
                        .setInsets(WindowInsets.Type.displayCutout(), insets.getInsets(WindowInsets.Type.displayCutout())).build();
            }
            return insets;
        });
        IntentFilter status = new IntentFilter(INSTALL_STATUS);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(installStatus, status, Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(installStatus, status, "app.hatchcode.INTERNAL", null); // only this app can hold it
        setContentView(frame);
        look("#c9d1b4");
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        }
        web.loadUrl("https://" + HOST + "/index.html");
    }

    /** Remembers where the biggest camera cutout is, so the page can lay itself out around a cover screen's cameras. */
    private void findHole(DisplayCutout cutout) {
        Rect biggest = new Rect();
        if (cutout != null) {
            for (Rect one : cutout.getBoundingRects()) {
                if (one.width() * one.height() > biggest.width() * biggest.height()) biggest = one;
            }
        }
        hole = biggest.left + "," + biggest.top + "," + biggest.right + "," + biggest.bottom;
        web.evaluateJavascript("window.hole && hole()", null);
    }

    @JavascriptInterface
    public String hole() {
        return hole;
    }

    @JavascriptInterface
    public String version() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (PackageManager.NameNotFoundException impossible) {
            return "";
        }
    }

    /** Downloads a release and hands it to Android, which checks it has the same signature and asks the user. */
    @JavascriptInterface
    public void update(String url) {
        if (!url.startsWith(RELEASES)) return;
        new Thread(() -> {
            PackageInstaller installer = getPackageManager().getPackageInstaller();
            PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
            params.setAppPackageName(getPackageName());
            int id = -1;
            try {
                HttpURLConnection link = (HttpURLConnection) new URL(url).openConnection();
                link.setConnectTimeout(15000);
                link.setReadTimeout(15000);
                if (link.getResponseCode() != 200) throw new IOException("HTTP " + link.getResponseCode());
                long size = link.getContentLengthLong(), got = 0;
                id = installer.createSession(params);
                try (PackageInstaller.Session session = installer.openSession(id)) {
                    try (InputStream in = link.getInputStream(); OutputStream out = session.openWrite("update", 0, size)) {
                        byte[] part = new byte[65536];
                        int shown = 0;
                        for (int n; (n = in.read(part)) > 0; ) {
                            out.write(part, 0, n);
                            got += n;
                            int percent = size > 0 ? (int) (got * 99 / size) : 0;
                            if (percent >= shown + 5) report(shown = percent, "");
                        }
                        if (size > 0 && got != size) throw new IOException("Download cut short");
                        session.fsync(out);
                    }
                    int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
                    Intent done = new Intent(INSTALL_STATUS).setPackage(getPackageName());
                    session.commit(PendingIntent.getBroadcast(this, 0, done, flags).getIntentSender());
                }
                report(100, "");
            } catch (IOException | RuntimeException failed) {
                if (id != -1) {
                    try { installer.abandonSession(id); } catch (RuntimeException alreadyGone) { /* nothing to tidy */ }
                }
                report(0, "The download didn't finish. Check your connection and try again.");
            }
        }).start();
    }

    private void report(int percent, String problem) {
        runOnUiThread(() -> { if (!isDestroyed()) web.evaluateJavascript("updating(" + percent + "," + JSONObject.quote(problem) + ")", null); });
    }

    private final BroadcastReceiver installStatus = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
            if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                Intent confirm = intent.getParcelableExtra(Intent.EXTRA_INTENT);
                if (confirm != null) startActivity(confirm);
            } else if (status != PackageInstaller.STATUS_SUCCESS) {
                report(0, status == PackageInstaller.STATUS_FAILURE_ABORTED ? "Update cancelled." : "Android couldn't install the update.");
            }
        }
    };

    /** Back closes an open page or the camera first, then leaves the app. */
    private void back() {
        web.evaluateJavascript("back()", closedSomething -> {
            if (!"true".equals(closedSomething)) moveTaskToBack(true);
        });
    }

    @Override
    public void onBackPressed() { // Android 12 and older
        back();
    }

    private void allowCamera(PermissionRequest request) {
        request.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        if (waiting == null) return;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) allowCamera(waiting);
        else waiting.deny();
        waiting = null;
    }

    /** The page asks for one camera frame to be read; the answer goes back to window.decoded. */
    @JavascriptInterface
    public void decode(String dataUrl) {
        Bitmap picture = null;
        try {
            byte[] jpeg = Base64.decode(dataUrl.substring(dataUrl.indexOf(',') + 1), Base64.DEFAULT);
            picture = BitmapFactory.decodeByteArray(jpeg, 0, jpeg.length);
        } catch (IllegalArgumentException ignored) {
            // Not a picture: answered as "nothing found" below.
        }
        if (picture == null) {
            runOnUiThread(() -> answer(""));
            return;
        }
        scanner.process(InputImage.fromBitmap(picture, 0)).addOnCompleteListener(this, task -> {
            boolean found = task.isSuccessful() && !task.getResult().isEmpty();
            String text = found ? task.getResult().get(0).getRawValue() : "";
            answer(text == null ? "" : text);
        });
    }

    private void answer(String text) {
        web.evaluateJavascript("decoded(" + JSONObject.quote(text) + ")", null);
    }

    /** A crisp click for touches, a plain buzz for anything longer. */
    @JavascriptInterface
    public void buzz(int ms) {
        Vibrator motor = getSystemService(Vibrator.class);
        if (motor == null || ms <= 0) return;
        if (ms < 40 && Build.VERSION.SDK_INT >= 29) {
            motor.vibrate(VibrationEffect.createPredefined(ms < 20 ? VibrationEffect.EFFECT_CLICK : VibrationEffect.EFFECT_HEAVY_CLICK));
        } else {
            motor.vibrate(VibrationEffect.createOneShot(Math.min(ms, 500), VibrationEffect.DEFAULT_AMPLITUDE));
        }
    }

    /** Matches the area around the camera hole to the page's current screen colour. */
    @JavascriptInterface
    public void look(String paper) {
        int colour = Color.parseColor(paper);
        runOnUiThread(() -> frame.setBackgroundColor(colour));
    }

    /** Hides the status and navigation bars; a swipe from the edge brings them back for a moment. */
    @Override
    public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (!focused) return;
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController bars = getWindow().getInsetsController();
            bars.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            bars.hide(WindowInsets.Type.systemBars());
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        }
    }

    @Override
    protected void onPause() {
        web.onPause(); // tells the page it is hidden, so it saves and lets go of the camera
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onDestroy() {
        unregisterReceiver(installStatus);
        web.destroy();
        scanner.close();
        super.onDestroy();
    }

    private class LocalFiles extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            if (!HOST.equals(url.getHost()) || url.getPath() == null) return null;
            String file = url.getPath().substring(1);
            try {
                String type = file.endsWith(".js") ? "text/javascript" : file.endsWith(".wav") ? "audio/wav" : "text/html";
                return new WebResourceResponse(type, "utf-8", getAssets().open(file));
            } catch (IOException missing) {
                return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", null, null);
            }
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return !HOST.equals(request.getUrl().getHost()); // never leave the game
        }
    }
}
