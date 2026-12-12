package com.whoami.app;

import android.content.res.AssetManager;
import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;

/**
 * Minimal loopback HTTP server that serves the bundled web UI out of assets/www.
 * Serving over http://127.0.0.1 (instead of file://) keeps YouTube embeds,
 * localStorage and WebCrypto working inside the WebView.
 */
public class LocalServer {

    private final AssetManager assets;
    private final String root;
    private ServerSocket socket;
    private Thread thread;
    private volatile boolean running;

    public LocalServer(AssetManager a, String root) {
        this.assets = a;
        this.root = root;
    }

    public int start() throws IOException {
        IOException last = null;
        for (int port : new int[]{8757, 8758, 8759, 8760, 8761}) {
            try {
                socket = new ServerSocket(port, 50, InetAddress.getByName("127.0.0.1"));
                running = true;
                thread = new Thread(new Runnable() {
                    public void run() { loop(); }
                });
                thread.setDaemon(true);
                thread.start();
                return port;
            } catch (IOException e) {
                last = e;
            }
        }
        throw last == null ? new IOException("no port") : last;
    }

    private void loop() {
        while (running) {
            try {
                Socket c = socket.accept();
                handle(c);
            } catch (IOException e) {
                if (!running) return;
            } catch (Throwable t) {
                if (!running) return;
            }
        }
    }

    private void handle(Socket c) {
        try {
            c.setSoTimeout(15000);
            BufferedReader in = new BufferedReader(new InputStreamReader(c.getInputStream(), "UTF-8"));
            String line = in.readLine();
            if (line == null) { c.close(); return; }
            String[] parts = line.split(" ");
            String path = parts.length > 1 ? parts[1] : "/";
            String h;
            while ((h = in.readLine()) != null && h.length() > 0) { /* drain headers */ }

            int q = path.indexOf('?');
            if (q >= 0) path = path.substring(0, q);
            int hash = path.indexOf('#');
            if (hash >= 0) path = path.substring(0, hash);
            if (path.length() == 0 || path.equals("/")) path = "/index.html";
            if (path.contains("..")) { respondText(c, 404, "Not found"); return; }

            byte[] data;
            try {
                InputStream is = assets.open(root + path);
                ByteArrayOutputStream bos = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                int n;
                while ((n = is.read(buf)) > 0) bos.write(buf, 0, n);
                is.close();
                data = bos.toByteArray();
            } catch (IOException e) {
                respondText(c, 404, "Not found");
                return;
            }
            respond(c, 200, mime(path), data);
        } catch (Exception e) {
            try { c.close(); } catch (Exception ignored) { }
        }
    }

    private void respondText(Socket c, int code, String text) throws IOException {
        respond(c, code, "text/plain; charset=utf-8", text.getBytes("UTF-8"));
    }

    private void respond(Socket c, int code, String type, byte[] data) throws IOException {
        OutputStream os = c.getOutputStream();
        String head = "HTTP/1.1 " + code + " " + (code == 200 ? "OK" : "Not Found") + "\r\n"
                + "Content-Type: " + type + "\r\n"
                + "Content-Length: " + data.length + "\r\n"
                + "Cache-Control: no-store\r\n"
                + "Connection: close\r\n\r\n";
        os.write(head.getBytes("UTF-8"));
        os.write(data);
        os.flush();
        c.close();
    }

    static String mime(String p) {
        if (p.endsWith(".html")) return "text/html; charset=utf-8";
        if (p.endsWith(".js")) return "application/javascript; charset=utf-8";
        if (p.endsWith(".css")) return "text/css; charset=utf-8";
        if (p.endsWith(".json")) return "application/json; charset=utf-8";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }

    public void stop() {
        running = false;
        try { if (socket != null) socket.close(); } catch (IOException ignored) { }
    }
}
