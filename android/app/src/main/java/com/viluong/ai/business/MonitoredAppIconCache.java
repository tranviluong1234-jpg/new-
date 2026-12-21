package com.viluong.ai.business;

import android.content.Context;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.util.Base64;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.security.MessageDigest;

/**
 * Disk-backed icon cache shared by the installed-app scanner and the notification
 * listener. Keys include Android user/profile ID and package name so two cloned
 * instances of the same package do not overwrite each other's icon.
 */
public final class MonitoredAppIconCache {
    private static final int ICON_SIZE_PX = 64;
    private static final String CACHE_DIR = "vl_monitored_app_icons";

    private MonitoredAppIconCache() { }

    public static String getOrCreateApplicationIcon(
            Context context,
            PackageManager packageManager,
            ApplicationInfo appInfo,
            long profileId) {
        if (context == null || packageManager == null || appInfo == null
                || appInfo.packageName == null || appInfo.packageName.trim().isEmpty()) {
            return "";
        }

        long cacheVersion = getPackageCacheVersion(packageManager, appInfo.packageName);
        String cached = readDataUri(cacheFile(context, profileId, appInfo.packageName, cacheVersion));
        if (!cached.isEmpty()) return cached;

        Drawable drawable = null;
        try {
            drawable = packageManager.getApplicationIcon(appInfo);
        } catch (Throwable ignored) { }
        if (drawable == null) {
            try {
                drawable = appInfo.loadIcon(packageManager);
            } catch (Throwable ignored) { }
        }
        if (drawable != null) {
            String saved = writeDrawable(context, profileId, appInfo.packageName, cacheVersion, drawable);
            if (!saved.isEmpty()) return saved;
        }
        // An icon received from StatusBarNotification is a useful fallback on OEM
        // ROMs that hide the other Android profile from PackageManager/LauncherApps.
        return readDataUri(cacheFile(context, profileId, appInfo.packageName, 0L));
    }

    /**
     * ApplicationInfo does not expose lastUpdateTime. That timestamp belongs to
     * PackageInfo; use it when available and fall back to the package version.
     */
    public static long getPackageCacheVersion(PackageManager packageManager, String packageName) {
        if (packageManager == null || packageName == null || packageName.trim().isEmpty()) return 0L;
        try {
            PackageInfo packageInfo = packageManager.getPackageInfo(packageName, 0);
            if (packageInfo == null) return 0L;
            if (packageInfo.lastUpdateTime > 0L) return packageInfo.lastUpdateTime;
            if (android.os.Build.VERSION.SDK_INT >= 28) return packageInfo.getLongVersionCode();
            return packageInfo.versionCode;
        } catch (Throwable ignored) {
            return 0L;
        }
    }

    public static String cacheLauncherIcon(
            Context context, long profileId, String packageName, long cacheVersion, Drawable drawable) {
        if (cacheVersion <= 0L) return "";
        return writeDrawable(context, profileId, packageName, cacheVersion, drawable);
    }

    public static String cacheNotificationIcon(
            Context context, long profileId, String packageName, Drawable drawable) {
        if (context == null || packageName == null || packageName.trim().isEmpty() || drawable == null) {
            return "";
        }
        return writeDrawable(context, profileId, packageName, 0L, drawable);
    }

    public static String getCachedNotificationIcon(Context context, long profileId, String packageName) {
        if (context == null || packageName == null || packageName.trim().isEmpty()) return "";
        return readDataUri(cacheFile(context, profileId, packageName, 0L));
    }

    private static String writeDrawable(
            Context context, long profileId, String packageName, long versionCode, Drawable drawable) {
        Bitmap bitmap = null;
        try {
            bitmap = Bitmap.createBitmap(ICON_SIZE_PX, ICON_SIZE_PX, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(bitmap);
            Drawable renderDrawable = drawable;
            try {
                Drawable.ConstantState state = drawable.getConstantState();
                if (state != null) {
                    renderDrawable = state.newDrawable(context.getResources()).mutate();
                } else {
                    renderDrawable = drawable.mutate();
                }
            } catch (Throwable ignored) { }
            renderDrawable.setBounds(0, 0, ICON_SIZE_PX, ICON_SIZE_PX);
            renderDrawable.draw(canvas);

            ByteArrayOutputStream output = new ByteArrayOutputStream();
            if (!bitmap.compress(Bitmap.CompressFormat.PNG, 100, output)) return "";
            byte[] png = output.toByteArray();
            if (png.length == 0) return "";

            File target = cacheFile(context, profileId, packageName, versionCode);
            File parent = target.getParentFile();
            if (parent == null || (!parent.exists() && !parent.mkdirs())) return "";
            File temp = new File(parent, target.getName() + ".tmp");
            try (FileOutputStream stream = new FileOutputStream(temp)) {
                stream.write(png);
                stream.flush();
                stream.getFD().sync();
            }
            if (!temp.renameTo(target)) {
                try (FileInputStream in = new FileInputStream(temp);
                     FileOutputStream out = new FileOutputStream(target)) {
                    byte[] buffer = new byte[8192];
                    int count;
                    while ((count = in.read(buffer)) > 0) out.write(buffer, 0, count);
                }
                //noinspection ResultOfMethodCallIgnored
                temp.delete();
            }
            return "data:image/png;base64," + Base64.encodeToString(png, Base64.NO_WRAP);
        } catch (Throwable ignored) {
            return "";
        } finally {
            if (bitmap != null && !bitmap.isRecycled()) bitmap.recycle();
        }
    }

    private static String readDataUri(File file) {
        if (file == null || !file.isFile() || file.length() <= 0 || file.length() > 512 * 1024) return "";
        try (FileInputStream input = new FileInputStream(file);
             ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            int count;
            while ((count = input.read(buffer)) > 0) output.write(buffer, 0, count);
            byte[] png = output.toByteArray();
            if (png.length == 0) return "";
            return "data:image/png;base64," + Base64.encodeToString(png, Base64.NO_WRAP);
        } catch (Throwable ignored) {
            return "";
        }
    }

    private static File cacheFile(Context context, long profileId, String packageName, long versionCode) {
        String digest = sha256(profileId + "|" + packageName + "|" + versionCode);
        return new File(new File(context.getCacheDir(), CACHE_DIR), digest + ".png");
    }

    private static String sha256(String value) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes("UTF-8"));
            StringBuilder out = new StringBuilder(digest.length * 2);
            for (byte b : digest) out.append(String.format(java.util.Locale.ROOT, "%02x", b & 0xff));
            return out.toString();
        } catch (Throwable ignored) {
            return Integer.toHexString(value.hashCode());
        }
    }
}
