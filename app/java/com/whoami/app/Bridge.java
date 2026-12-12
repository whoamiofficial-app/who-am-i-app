package com.whoami.app;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.util.Base64;
import android.webkit.JavascriptInterface;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.security.MessageDigest;
import java.security.SecureRandom;

import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;

/**
 * Native side of the app: moderator passphrase storage (PBKDF2-SHA256, salted,
 * in app-private SharedPreferences), app data persistence, and safe external
 * link handling. Nothing here is hardcoded.
 */
public class Bridge {

    private static final int ITERATIONS = 150000;
    private static final int MIN_PASS = 6;

    private final Context ctx;
    private final MainActivity act;
    private String token = null;
    private long lockUntil = 0L;

    public Bridge(Context c, MainActivity a) {
        this.ctx = c;
        this.act = a;
    }

    private SharedPreferences prefs() {
        return ctx.getSharedPreferences("moderator", Context.MODE_PRIVATE);
    }

    /** PBKDF2 with HMAC-SHA256; HMAC-SHA1 fallback for Android < 8 where SHA256 is missing. */
    private static byte[] pbkdf2(String pass, byte[] salt, int iterations, String[] algOut) throws Exception {
        String alg = "PBKDF2WithHmacSHA256";
        try {
            SecretKeyFactory.getInstance(alg);
        } catch (Exception e) {
            alg = "PBKDF2WithHmacSHA1";
        }
        PBEKeySpec spec = new PBEKeySpec(pass.toCharArray(), salt, iterations, 256);
        SecretKeyFactory f = SecretKeyFactory.getInstance(alg);
        if (algOut != null && algOut.length > 0) algOut[0] = alg;
        return f.generateSecret(spec).getEncoded();
    }

    private static byte[] pbkdf2(String pass, byte[] salt, int iterations, String alg) throws Exception {
        String[] out = new String[]{alg};
        return pbkdf2(pass, salt, iterations, out);
    }

    private static String b64(byte[] b) {
        return Base64.encodeToString(b, Base64.NO_WRAP);
    }

    private static String newToken() {
        byte[] b = new byte[24];
        new SecureRandom().nextBytes(b);
        return b64(b);
    }

    /* ---------------- moderator passphrase ---------------- */

    @JavascriptInterface
    public boolean hasPass() {
        return prefs().contains("hash");
    }

    /** Creates the passphrase the first time. Returns a session token, or an error code. */
    @JavascriptInterface
    public String setPass(String pass) {
        if (prefs().contains("hash")) return "EXISTS";
        if (pass == null || pass.trim().length() < MIN_PASS) return "SHORT";
        try {
            byte[] salt = new byte[16];
            new SecureRandom().nextBytes(salt);
            String[] alg = new String[1];
            byte[] h = pbkdf2(pass.trim(), salt, ITERATIONS, alg);
            prefs().edit()
                    .putString("hash", "v1:" + (alg[0] == null ? "PBKDF2WithHmacSHA256" : alg[0]) + ":"
                            + ITERATIONS + ":" + b64(salt) + ":" + b64(h))
                    .putInt("fails", 0)
                    .apply();
            token = newToken();
            return token;
        } catch (Exception e) {
            return "ERR";
        }
    }

    /** Verifies a passphrase. Returns a session token, or BAD:n / WAIT:n / NOPASS / ERR. */
    @JavascriptInterface
    public String unlock(String pass) {
        long now = System.currentTimeMillis();
        if (now < lockUntil) return "WAIT:" + ((lockUntil - now) / 1000 + 1);
        String rec = prefs().getString("hash", null);
        if (rec == null) return "NOPASS";
        if (pass == null) pass = "";
        try {
            String[] f = rec.split(":");
            int base = 0;
            String alg = "PBKDF2WithHmacSHA256";
            if (f.length >= 5) {
                alg = f[1];
                base = 1;
            }
            int iter = Integer.parseInt(f[1 + base]);
            byte[] salt = Base64.decode(f[2 + base], Base64.NO_WRAP);
            byte[] want = Base64.decode(f[3 + base], Base64.NO_WRAP);
            byte[] got = pbkdf2(pass.trim(), salt, iter, alg);
            if (MessageDigest.isEqual(want, got)) {
                prefs().edit().putInt("fails", 0).apply();
                token = newToken();
                return token;
            }
            int fails = prefs().getInt("fails", 0) + 1;
            prefs().edit().putInt("fails", fails).apply();
            if (fails >= 5) {
                long wait = 30L * (fails - 4);
                lockUntil = now + wait * 1000L;
                return "WAIT:" + wait;
            }
            return "BAD:" + (5 - fails);
        } catch (Exception e) {
            return "ERR";
        }
    }

    @JavascriptInterface
    public boolean verify(String t) {
        return t != null && token != null && token.equals(t);
    }

    @JavascriptInterface
    public String changePass(String oldPass, String newPass) {
        if (token == null) return "LOCKED";
        if (newPass == null || newPass.trim().length() < MIN_PASS) return "SHORT";
        String r = unlock(oldPass);
        if (r == null || !r.equals(token)) return r == null ? "ERR" : r;
        try {
            byte[] salt = new byte[16];
            new SecureRandom().nextBytes(salt);
            String[] alg = new String[1];
            byte[] h = pbkdf2(newPass.trim(), salt, ITERATIONS, alg);
            prefs().edit().putString("hash", "v1:" + (alg[0] == null ? "PBKDF2WithHmacSHA256" : alg[0]) + ":"
                    + ITERATIONS + ":" + b64(salt) + ":" + b64(h)).apply();
            return "OK";
        } catch (Exception e) {
            return "ERR";
        }
    }

    @JavascriptInterface
    public void lock() {
        token = null;
    }

    @JavascriptInterface
    public void onPause() {
        token = null;
    }

    /* ---------------- app data ---------------- */

    private File dataFile() {
        return new File(ctx.getFilesDir(), "appdata.json");
    }

    @JavascriptInterface
    public String loadData() {
        try {
            File f = dataFile();
            if (!f.exists()) return "";
            FileInputStream in = new FileInputStream(f);
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
            in.close();
            return new String(bos.toByteArray(), "UTF-8");
        } catch (Exception e) {
            return "";
        }
    }

    @JavascriptInterface
    public boolean saveData(String json) {
        try {
            FileOutputStream o = new FileOutputStream(dataFile());
            o.write(json.getBytes("UTF-8"));
            o.close();
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    @JavascriptInterface
    public boolean clearData() {
        try {
            return dataFile().delete() || !dataFile().exists();
        } catch (Exception e) {
            return false;
        }
    }

    /* ---------------- external links ---------------- */

    @JavascriptInterface
    public boolean openUrl(String url) {
        return openExternal(ctx, url);
    }

    @JavascriptInterface
    public void share(String text) {
        try {
            Intent i = new Intent(Intent.ACTION_SEND);
            i.setType("text/plain");
            i.putExtra(Intent.EXTRA_TEXT, text);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(Intent.createChooser(i, "مشاركة").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (Exception ignored) { }
    }

    @JavascriptInterface
    public String appVersion() {
        return "1.0";
    }

    static boolean openExternal(Context ctx, String url) {
        if (url == null) return false;
        try {
            Uri u = Uri.parse(url.trim());
            String scheme = u.getScheme();
            if (scheme == null) return false;
            scheme = scheme.toLowerCase();
            if (!(scheme.equals("http") || scheme.equals("https") || scheme.equals("mailto")
                    || scheme.equals("tel") || scheme.equals("whatsapp"))) return false;

            Intent i;
            if (scheme.equals("mailto") || scheme.equals("tel")) {
                i = new Intent(Intent.ACTION_SENDTO, u);
            } else {
                i = new Intent(Intent.ACTION_VIEW, u);
            }
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);

            if (scheme.equals("http") || scheme.equals("https")) {
                boolean youtube = url.contains("youtube.com") || url.contains("youtu.be");
                if (youtube) {
                    Intent yt = new Intent(Intent.ACTION_VIEW, u);
                    yt.setPackage("com.google.android.youtube");
                    yt.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    try {
                        ctx.startActivity(yt);
                        return true;
                    } catch (Exception ignored) { }
                }
            }
            ctx.startActivity(i);
            return true;
        } catch (Exception e) {
            return false;
        }
    }
}
