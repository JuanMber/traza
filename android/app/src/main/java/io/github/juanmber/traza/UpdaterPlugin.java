package io.github.juanmber.traza;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.ContextCompat;
import androidx.core.content.IntentCompat;
import androidx.core.content.pm.PackageInfoCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Downloads the APK of a release of this repository and hands it to Android to install over the
 * app. Only called once the user has accepted (src/ui/update.js). Android itself refuses an APK
 * signed with another key.
 */
@CapacitorPlugin(name = "Updater")
public class UpdaterPlugin extends Plugin {

    private static final String RELEASES = "https://github.com/JuanMber/traza/releases/download/";
    private static final String ACTION_RESULT = "io.github.juanmber.traza.INSTALL_RESULT";
    private static final long MAX_BYTES = 200L * 1024 * 1024;
    private static final int CONNECT_TIMEOUT_MS = 15000;
    private static final int READ_TIMEOUT_MS = 30000;

    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private volatile PluginCall pending;

    private final BroadcastReceiver results = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent result) {
            onInstallResult(result);
        }
    };

    @Override
    public void load() {
        IntentFilter filter = new IntentFilter(ACTION_RESULT);
        ContextCompat.registerReceiver(getContext(), results, filter, ContextCompat.RECEIVER_NOT_EXPORTED);
    }

    @Override
    protected void handleOnDestroy() {
        getContext().unregisterReceiver(results);
        worker.shutdownNow();
    }

    @PluginMethod
    public void info(PluginCall call) {
        try {
            PackageInfo own = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
            call.resolve(new JSObject().put("version", own.versionName));
        } catch (PackageManager.NameNotFoundException error) {
            call.reject("No version", error);
        }
    }

    @PluginMethod
    public void install(PluginCall call) {
        String tag = call.getString("tag", "");
        Long size = call.getData().optLong("size", 0);
        String sha256 = call.getString("sha256");
        if (!tag.matches("v\\d{1,3}\\.\\d{1,3}(\\.\\d{1,3})?") || size <= 0 || size > MAX_BYTES) {
            call.reject("Bad release", "INVALID");
            return;
        }
        if (!getContext().getPackageManager().canRequestPackageInstalls()) {
            Uri self = Uri.parse("package:" + getContext().getPackageName());
            getActivity().startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, self));
            call.reject("Not allowed to install apps yet", "PERMISSION");
            return;
        }
        if (getContext().getCacheDir().getUsableSpace() < size * 2) {
            call.reject("No space", "STORAGE");
            return;
        }
        worker.execute(() -> {
            File apk = new File(getContext().getCacheDir(), "update.apk");
            try {
                download(tag, size, sha256, apk);
                check(apk);
                pending = call;
                commit(apk);
            } catch (Exception error) {
                pending = null;
                call.reject("Update failed", "FAILED", error);
            } finally {
                apk.delete();
            }
        });
    }

    private void download(String tag, long size, String sha256, File apk) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(RELEASES + tag + "/traza.apk").openConnection();
        connection.setConnectTimeout(CONNECT_TIMEOUT_MS);
        connection.setReadTimeout(READ_TIMEOUT_MS);
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        long total = 0;
        try {
            if (connection.getResponseCode() != 200) throw new IOException("HTTP " + connection.getResponseCode());
            try (InputStream in = connection.getInputStream(); OutputStream out = new FileOutputStream(apk)) {
                byte[] buffer = new byte[64 * 1024];
                int read;
                int shown = -1;
                while ((read = in.read(buffer)) != -1) {
                    total += read;
                    if (total > size) throw new IOException("Larger than announced");
                    digest.update(buffer, 0, read);
                    out.write(buffer, 0, read);
                    int percent = (int) (total * 99 / size); // 100 means "handed to Android"
                    if (percent != shown) showProgress(shown = percent);
                }
            }
        } finally {
            connection.disconnect();
        }
        if (total != size) throw new IOException("Incomplete download");
        if (sha256 != null && !sha256.equals(hex(digest.digest()))) throw new IOException("Checksum mismatch");
    }

    /** The file must be this same app, in a later version. */
    private void check(File apk) throws Exception {
        PackageManager packages = getContext().getPackageManager();
        PackageInfo own = packages.getPackageInfo(getContext().getPackageName(), 0);
        PackageInfo next = packages.getPackageArchiveInfo(apk.getPath(), 0);
        if (
            next == null ||
            !own.packageName.equals(next.packageName) ||
            PackageInfoCompat.getLongVersionCode(next) <= PackageInfoCompat.getLongVersionCode(own)
        ) {
            throw new IOException("Not a later version of this app");
        }
    }

    private void commit(File apk) throws IOException {
        PackageInstaller installer = getContext().getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        params.setAppPackageName(getContext().getPackageName());
        params.setSize(apk.length());
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            // The user has just accepted in the app: Android may skip its own question.
            params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
        }
        int id = installer.createSession(params);
        boolean committed = false;
        try (PackageInstaller.Session session = installer.openSession(id)) {
            try (InputStream in = new FileInputStream(apk); OutputStream out = session.openWrite("base.apk", 0, apk.length())) {
                byte[] buffer = new byte[64 * 1024];
                int read;
                while ((read = in.read(buffer)) != -1) out.write(buffer, 0, read);
                session.fsync(out);
            }
            showProgress(100);
            Intent result = new Intent(ACTION_RESULT).setPackage(getContext().getPackageName());
            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) flags |= PendingIntent.FLAG_MUTABLE; // Android adds the outcome
            session.commit(PendingIntent.getBroadcast(getContext(), id, result, flags).getIntentSender());
            committed = true;
        } finally {
            if (!committed) installer.abandonSession(id);
        }
    }

    private void onInstallResult(Intent result) {
        int status = result.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent question = IntentCompat.getParcelableExtra(result, Intent.EXTRA_INTENT, Intent.class);
            if (question != null) getActivity().startActivity(question);
            return;
        }
        PluginCall call = pending;
        pending = null;
        // On success Android closes the app before this matters.
        if (call == null) return;
        if (status == PackageInstaller.STATUS_SUCCESS) call.resolve();
        else call.reject("Not installed", codeOf(status));
    }

    private static String codeOf(int status) {
        switch (status) {
            case PackageInstaller.STATUS_FAILURE_ABORTED:
                return "CANCELLED";
            case PackageInstaller.STATUS_FAILURE_CONFLICT:
                return "SIGNATURE";
            case PackageInstaller.STATUS_FAILURE_STORAGE:
                return "STORAGE";
            default:
                return "FAILED";
        }
    }

    private void showProgress(int percent) {
        notifyListeners("progress", new JSObject().put("percent", percent));
    }

    private static String hex(byte[] bytes) {
        StringBuilder text = new StringBuilder();
        for (byte b : bytes) text.append(String.format(Locale.ROOT, "%02x", b & 0xff));
        return text.toString();
    }
}
