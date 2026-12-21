package com.viluong.ai.business;

import android.os.UserHandle;

import java.lang.reflect.Method;

/** SDK-safe UserHandle profile identifier access for OEM/Android SDK variants. */
public final class AndroidUserProfileCompat {
    private AndroidUserProfileCompat() { }

    public static int getIdentifier(UserHandle user, int fallback) {
        if (user == null) return Math.max(0, fallback);
        try {
            Method method = UserHandle.class.getMethod("getIdentifier");
            Object value = method.invoke(user);
            if (value instanceof Number) {
                int identifier = ((Number) value).intValue();
                if (identifier >= 0) return identifier;
            }
        } catch (Throwable ignored) {
            // getIdentifier is hidden from some SDK stubs; hashCode is the
            // stable public identity implementation of Android UserHandle.
        }
        int identifier = user.hashCode();
        return identifier >= 0 ? identifier : Math.max(0, fallback);
    }
}
