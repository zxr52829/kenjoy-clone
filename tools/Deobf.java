import java.io.*;
import java.util.*;
import java.util.jar.*;
import java.util.zip.*;

/**
 * 把工作区副本 origin/jre/lib/rt.jar 里被篡改的 java.net.Network 类删掉（它不在原版 JDK 里），
 * 输出干净的 rt_clean.jar。
 */
public class Deobf {
    public static void main(String[] a) throws Exception {
        File in = new File(a[0]);
        File out = new File(a[1]);
        JarFile jf = new JarFile(in);
        ZipOutputStream zo = new ZipOutputStream(new BufferedOutputStream(new FileOutputStream(out)));
        int kept = 0, dropped = 0;
        byte[] buf = new byte[1 << 16];
        for (Enumeration<JarEntry> e = jf.entries(); e.hasMoreElements();) {
            JarEntry en = e.nextElement();
            String n = en.getName();
            boolean kill = n.equals("java/net/Network.class") || n.startsWith("java/net/Network$");
            if (kill) { dropped++; continue; }
            zo.putNextEntry(new ZipEntry(n));
            InputStream is = jf.getInputStream(en);
            int r;
            while ((r = is.read(buf)) > 0) zo.write(buf, 0, r);
            is.close();
            zo.closeEntry();
            kept++;
        }
        zo.close();
        jf.close();
        System.out.println("kept=" + kept + " dropped=" + dropped + " -> " + out);
    }
}
