package com.viluong.ai.business;

import android.content.Context;
import android.os.Process;
import android.os.UserHandle;
import android.os.UserManager;
import java.lang.reflect.Method;

/**
 * Stable profile identity helper. The numeric UserHandle getter is not part of the
 * public SDK surface on all compile SDKs, and hashCode() is NOT a user ID.
 * Android's UserManager serial number is the public, stable per-device identity.
 */
public final class AndroidUserProfileCompat {
    public static final long UNKNOWN_PROFILE_ID = -1L;

    private AndroidUserProfileCompat() { }

    public static long getCurrentProfileId(Context context) {
        long serial = getSerialNumber(context, Process.myUserHandle());
        if (serial >= 0L) return serial;
        return Math.max(0L, Process.myUid() / 100000L);
    }

    public static long getProfileId(Context context, UserHandle user, long fallback) {
        if (user == null) return fallback;
        if (user.equals(Process.myUserHandle())) return getCurrentProfileId(context);
        long serial = getSerialNumber(context, user);
        if (serial >= 0L) return serial;
        // AOSP UserHandle.toString() is formatted as UserHandle{<userId>}. This
        // is only a fallback for OEMs that deny UserManager serial lookup; put
        // fallback IDs in a negative namespace so they cannot collide with serials.
        try {
            String representation = user.toString();
            int open = representation.lastIndexOf('{');
            int close = representation.indexOf('}', open + 1);
            if (open >= 0 && close > open + 1) {
                long userId = Long.parseLong(representation.substring(open + 1, close));
                if (userId >= 0L && userId < Long.MAX_VALUE - 2L) return -2L - userId;
            }
        } catch (Throwable ignored) { }
        return UNKNOWN_PROFILE_ID;
    }

    /** Returns a context bound to the requested profile when Android/OEM policy allows it. */
    public static Context createContextAsUser(Context context, UserHandle user) {
        if (context == null || user == null) return null;
        if (user.equals(Process.myUserHandle())) return context;
        try {
            Method method = Context.class.getMethod("createContextAsUser", UserHandle.class, int.class);
            Object result = method.invoke(context, user, 0);
            return result instanceof Context ? (Context) result : null;
        } catch (Throwable ignored) {
            return null;
        }
    }

    private static long getSerialNumber(Context context, UserHandle user) {
        if (context == null || user == null) return UNKNOWN_PROFILE_ID;
        try {
            UserManager manager = (UserManager) context.getSystemService(Context.USER_SERVICE);
            if (manager == null) return UNKNOWN_PROFILE_ID;
            return manager.getSerialNumberForUser(user);
        } catch (RuntimeException ignored) {
            return UNKNOWN_PROFILE_ID;
        }
    }
}
