import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.awt.Component;
import java.awt.Container;
import java.awt.Point;
import java.awt.Rectangle;
import java.awt.Robot;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.lang.instrument.Instrumentation;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.util.HashMap;
import java.util.Map;
import javax.imageio.ImageIO;
import javax.swing.AbstractButton;
import javax.swing.JButton;
import javax.swing.JComboBox;
import javax.swing.JFrame;
import javax.swing.SwingUtilities;
import javax.swing.JMenuBar;

/**
 * 奎享雕刻（原版）MCP 桥 —— Java agent。
 * 以 -javaagent 方式随原程序启动，在 127.0.0.1:7412 提供 HTTP 控制面：
 *   GET  /state      当前界面状态
 *   GET  /screenshot 主窗口截图 PNG
 *   GET  /action?act=selectModule&index=0|name=文字
 *                 &act=process（点「更新」）
 *                 &act=click&text=连接
 *                 &act=menu&text=软件设置
 *                 &act=open&path=F:/xxx.jpg （当前模块打开文件并更新）
 */
public class KenjoyMcpAgent {
    static volatile Instrumentation inst;

    public static void premain(String args, Instrumentation i) { boot(i); }
    public static void agentmain(String args, Instrumentation i) { boot(i); }

    static synchronized void boot(Instrumentation i) {
        if (inst != null) return;
        inst = i;
        try {
            HttpServer srv = HttpServer.create(new InetSocketAddress("127.0.0.1", 7412), 0);
            srv.createContext("/", KenjoyMcpAgent::handle);
            srv.start();
            System.out.println("[kenjoy-agent] http://127.0.0.1:7412/");
            installLogTap();
        } catch (Throwable t) {
            t.printStackTrace();
        }
    }

    /** 把应用自己 MyLogger 的日志和未捕获异常写到 tmp/agentlog.txt，方便诊断。 */
    static void installLogTap() {
        try {
            java.util.logging.Logger lg = java.util.logging.Logger.getLogger("MyLogger");
            lg.addHandler(new java.util.logging.Handler() {
                public void publish(java.util.logging.LogRecord r) {
                    try {
                        appendLog("LOG " + r.getLevel() + " " + r.getMessage() + "\n"
                                + (r.getThrown() != null ? stack(r.getThrown()) : ""));
                    } catch (Exception ignored) { }
                }
                public void flush() { }
                public void close() { }
            });
            Thread.setDefaultUncaughtExceptionHandler(new Thread.UncaughtExceptionHandler() {
                public void uncaughtException(Thread t, Throwable e) {
                    try { appendLog("UNCAUGHT " + t.getName() + "\n" + stack(e)); } catch (Exception ignored) { }
                }
            });
        } catch (Throwable t) { }
    }

    static synchronized void appendLog(String s) throws Exception {
        java.io.FileWriter w = new java.io.FileWriter(System.getProperty("java.io.tmpdir") + "/kenjoy-agent-log.txt", true);
        w.write(s);
        w.close();
    }

    /* ---------------- HTTP ---------------- */
    static void handle(HttpExchange ex) {
        try {
            String path = ex.getRequestURI().getPath();
            if (path.equals("/state")) {
                send(ex, 200, "application/json; charset=utf-8", jsonState().getBytes("UTF-8"));
                return;
            }
            if (path.equals("/screenshot")) {
                byte[] png = screenshot(String.valueOf(ex.getRequestURI().getRawQuery()).contains("paint=1"));
                if (png == null) send(ex, 404, "text/plain; charset=utf-8", "no window".getBytes("UTF-8"));
                else send(ex, 200, "image/png", png);
                return;
            }
            if (path.equals("/action")) {
                Map<String, String> p = parseQuery(ex.getRequestURI().getRawQuery());
                String msg = action(p);
                send(ex, 200, "application/json; charset=utf-8", msg.getBytes("UTF-8"));
                return;
            }
            send(ex, 404, "text/plain; charset=utf-8", "not found".getBytes("UTF-8"));
        } catch (Throwable t) {
            try { send(ex, 500, "text/plain; charset=utf-8", ("ERR " + stack(t)).getBytes("UTF-8")); } catch (Exception ignored) { }
        }
    }

    static String stack(Throwable t) {
        java.io.StringWriter sw = new java.io.StringWriter();
        t.printStackTrace(new java.io.PrintWriter(sw, true));
        return sw.toString();
    }

    static void send(HttpExchange ex, int code, String mime, byte[] body) throws IOException {
        ex.getResponseHeaders().set("Content-Type", mime);
        ex.sendResponseHeaders(code, body.length);
        ex.getResponseBody().write(body);
        ex.close();
    }

    static Map<String, String> parseQuery(String q) throws Exception {
        Map<String, String> m = new HashMap<String, String>();
        if (q == null) return m;
        for (String kv : q.split("&")) {
            int i = kv.indexOf('=');
            if (i < 0) { m.put(URLDecoder.decode(kv, "UTF-8"), ""); continue; }
            m.put(URLDecoder.decode(kv.substring(0, i), "UTF-8"), URLDecoder.decode(kv.substring(i + 1), "UTF-8"));
        }
        return m;
    }

    /* ---------------- 反射拿原程序对象 ---------------- */
    static Class<?> findClass(String name) {
        for (Class<?> c : inst.getAllLoadedClasses()) {
            if (c.getName().equals(name)) return c;
        }
        return null;
    }

    static Object app() throws Exception {
        Class<?> kd = findClass("com.kenjoy.kenjoycnc.KenjoyDraw");
        if (kd == null) return null;
        Field f = kd.getDeclaredField("L");
        f.setAccessible(true);
        return f.get(null);
    }

    static Object fld(Object o, String name) throws Exception {
        Field f = o.getClass().getDeclaredField(name);
        f.setAccessible(true);
        return f.get(o);
    }

    static Object findField(Object o, String name) throws Exception {
        Class<?> k = o.getClass();
        while (k != null && k != Object.class) {
            try {
                Field f = k.getDeclaredField(name);
                f.setAccessible(true);
                return f.get(o);
            } catch (NoSuchFieldException e) { k = k.getSuperclass(); }
        }
        return null;
    }

    static String esc(String s) {
        if (s == null) return "";
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '\\': b.append("\\\\"); break;
                case '"': b.append("\\\""); break;
                case '\n': b.append("\\n"); break;
                case '\r': b.append("\\r"); break;
                case '\t': b.append("\\t"); break;
                default: b.append(c);
            }
        }
        return b.toString();
    }

    /* ---------------- 状态 ---------------- */
    static String jsonState() throws Exception {
        Object app = app();
        if (app == null) return "{\"booted\":false}";
        JFrame fr = (JFrame) fld(app, "d");
        JComboBox cb = (JComboBox) fld(app, "e");
        StringBuilder sb = new StringBuilder();
        sb.append("{\"booted\":true");
        sb.append(",\"title\":\"").append(esc(fr.getTitle())).append("\"");
        sb.append(",\"visible\":").append(fr.isVisible());
        sb.append(",\"width\":").append(fr.getWidth()).append(",\"height\":").append(fr.getHeight());
        sb.append(",\"moduleIndex\":").append(cb.getSelectedIndex());
        sb.append(",\"modules\":[");
        for (int i = 0; i < cb.getItemCount(); i++) {
            if (i > 0) sb.append(',');
            sb.append('"').append(esc(String.valueOf(cb.getItemAt(i)))).append('"');
        }
        sb.append(']');
        Object tab = cb.getSelectedItem();
        if (tab != null) sb.append(",\"tab\":\"").append(tab.getClass().getName()).append('"');
        Object file = fld(app, "h");
        sb.append(",\"file\":").append(file == null ? "null" : "\"" + esc(String.valueOf(file)) + "\"");
        Point loc = fr.getLocation();
        sb.append(",\"x\":").append(loc.x).append(",\"y\":").append(loc.y);
        Object tabFile = (tab == null) ? null : findField(tab, "file");
        sb.append(",\"tabFile\":").append(tabFile == null ? "null" : "\"" + esc(String.valueOf(tabFile)) + "\"");
        sb.append('}');
        return sb.toString();
    }

    /* ---------------- 动作 ---------------- */
    static String action(Map<String, String> p) throws Exception {
        final Object app = app();
        if (app == null) return "{\"ok\":false,\"error\":\"app not booted\"}";
        String act = p.get("act");
        if ("selectModule".equals(act)) {
            final JComboBox cb = (JComboBox) fld(app, "e");
            int idx = -1;
            if (p.containsKey("index")) idx = Integer.parseInt(p.get("index"));
            else if (p.containsKey("name")) {
                String n = p.get("name");
                for (int i = 0; i < cb.getItemCount(); i++) {
                    if (String.valueOf(cb.getItemAt(i)).equals(n)) { idx = i; break; }
                }
            }
            if (idx < 0 || idx >= cb.getItemCount()) return "{\"ok\":false,\"error\":\"module not found\"}";
            final int fi = idx;
            SwingUtilities.invokeAndWait(new Runnable() { public void run() { cb.setSelectedIndex(fi); } });
            return "{\"ok\":true,\"index\":" + fi + "}";
        }
        if ("process".equals(act)) {
            final JButton b = (JButton) fld(app, "i");
            SwingUtilities.invokeAndWait(new Runnable() { public void run() { b.doClick(); } });
            return "{\"ok\":true}";
        }
        if ("open".equals(act)) {
            String path = p.get("path");
            final Object g = fld(app, "g");
            final Method m = g.getClass().getMethod("setFile", java.io.File.class);
            final java.io.File f = new java.io.File(path);
            SwingUtilities.invokeAndWait(new Runnable() {
                public void run() {
                    try { m.invoke(g, f); } catch (Exception e) { throw new RuntimeException(e); }
                }
            });
            final JButton b = (JButton) fld(app, "i");
            SwingUtilities.invokeAndWait(new Runnable() { public void run() { b.doClick(); } });
            return "{\"ok\":true}";
        }
        if ("resize".equals(act)) {
            final JFrame fr = (JFrame) fld(app, "d");
            final int w = Integer.parseInt(p.get("w")), h = Integer.parseInt(p.get("h"));
            SwingUtilities.invokeAndWait(new Runnable() { public void run() { fr.setSize(w, h); } });
            return "{\"ok\":true,\"width\":" + w + ",\"height\":" + h + "}";
        }
        if ("slider".equals(act)) {
            final Object tab = fld(app, "g");
            final javax.swing.JSlider s = (javax.swing.JSlider) findField(tab, p.get("field"));
            if (s == null) return "{\"ok\":false,\"error\":\"slider not found\"}";
            final int v = Integer.parseInt(p.get("value"));
            SwingUtilities.invokeAndWait(new Runnable() { public void run() { s.setValue(v); } });
            return "{\"ok\":true,\"value\":" + s.getValue() + "}";
        }
        if ("getsliders".equals(act)) {
            final Object tab = fld(app, "g");
            StringBuilder sb = new StringBuilder("{\"ok\":true,\"sliders\":[");
            Class<?> k = tab.getClass();
            boolean first = true;
            while (k != null && k != Object.class) {
                for (Field f : k.getDeclaredFields()) {
                    if (javax.swing.JSlider.class.isAssignableFrom(f.getType())) {
                        f.setAccessible(true);
                        javax.swing.JSlider s = (javax.swing.JSlider) f.get(tab);
                        if (!first) sb.append(',');
                        first = false;
                        sb.append("{\"field\":\"").append(f.getName()).append("\",\"value\":").append(s.getValue())
                          .append(",\"min\":").append(s.getMinimum()).append(",\"max\":").append(s.getMaximum()).append('}');
                    }
                }
                k = k.getSuperclass();
            }
            sb.append("]}");
            return sb.toString();
        }
        if ("gcode".equals(act)) {
            Object tab = fld(app, "g");
            Method gm = tab.getClass().getMethod("getGcodeGenerator");
            Object gen = gm.invoke(tab);
            if (gen == null) return "{\"ok\":false,\"error\":\"no gcode generator (先打开文件并处理)\"}";
            gen.getClass().getMethod("a").invoke(gen);
            String code = (String) gen.getClass().getMethod("g").invoke(gen);
            byte[] bytes = code.getBytes("UTF-8");
            String out = p.get("path");
            if (out != null && out.length() > 0) {
                java.io.FileOutputStream fo = new java.io.FileOutputStream(out);
                fo.write(bytes);
                fo.close();
            }
            return "{\"ok\":true,\"bytes\":" + bytes.length + (out != null && out.length() > 0 ? ",\"path\":\"" + esc(out) + "\"" : "") + "}";
        }
        if ("click".equals(act) || "menu".equals(act)) {
            final JFrame fr = (JFrame) fld(app, "d");
            final String txt = p.get("text");
            final boolean[] done = { false };
            SwingUtilities.invokeAndWait(new Runnable() {
                public void run() {
                    if (clickIn(fr.getContentPane(), txt)) { done[0] = true; return; }
                    JMenuBar mb = fr.getJMenuBar();
                    if (mb != null) done[0] = clickIn(mb, txt);
                }
            });
            return "{\"ok\":" + done[0] + "}";
        }
        return "{\"ok\":false,\"error\":\"unknown act\"}";
    }

    static boolean clickIn(Component c, String text) {
        if (c == null) return false;
        if (c instanceof AbstractButton) {
            String t = ((AbstractButton) c).getText();
            if (t != null && t.contains(text)) {
                ((AbstractButton) c).doClick();
                return true;
            }
        }
        if (c instanceof Container) {
            for (Component k : ((Container) c).getComponents()) {
                if (clickIn(k, text)) return true;
            }
        }
        return false;
    }

    /* ---------------- 截图 ---------------- */
    static byte[] screenshot(boolean paintMode) throws Exception {
        Object app = app();
        if (app == null) return null;
        final JFrame fr = (JFrame) fld(app, "d");
        BufferedImage img;
        if (paintMode) {
            // 组件自绘：canvas 是 heavyweight，printAll 会把画布画成黑块，只能看控件。
            img = paintFrame(fr);
        } else {
            // Robot 抓屏：先临时置顶+toFront，避免被别的窗口遮挡。
            SwingUtilities.invokeAndWait(() -> {
                fr.setAlwaysOnTop(true);
                fr.toFront();
                fr.repaint();
            });
            Thread.sleep(400);
            Point p = fr.getLocationOnScreen();
            img = new Robot().createScreenCapture(new Rectangle(p.x, p.y, fr.getWidth(), fr.getHeight()));
            SwingUtilities.invokeAndWait(() -> fr.setAlwaysOnTop(false));
        }
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        ImageIO.write(img, "png", bos);
        return bos.toByteArray();
    }

    static BufferedImage paintFrame(final JFrame fr) throws Exception {
        final BufferedImage img = new BufferedImage(fr.getWidth(), fr.getHeight(), BufferedImage.TYPE_INT_RGB);
        SwingUtilities.invokeAndWait(new Runnable() {
            public void run() {
                java.awt.Graphics2D g = img.createGraphics();
                g.setColor(java.awt.Color.WHITE);
                g.fillRect(0, 0, img.getWidth(), img.getHeight());
                fr.getRootPane().printAll(g);
                g.dispose();
            }
        });
        return img;
    }
}
