import com.kenjoy.cnc.encrypt.b;
import org.json.JSONObject;

import java.io.*;
import java.nio.file.*;
import java.util.*;
import java.util.jar.*;

public class Dump {
    static int[] toInts(byte[] d) {
        return b.a(d);
    }

    public static void main(String[] args) throws Exception {
        String outDir = args[0];
        String corePath = args[1];
        String licenePath = args[2];

        b.a(); // extract+load KvenjoyEncrypt.dll, call init()
        String mid = b.a(false);
        System.out.println("machineId=" + mid);

        // decrypt licence file (encrypted with the machine key)
        byte[] licRaw = Files.readAllBytes(Paths.get(licenePath));
        int[] machKey = b.d(mid);
        flash.utils.ByteArray licDec = b.b(toInts(licRaw), machKey);
        byte[] licJsonBytes = licDec.toBytes();
        String licJson = new String(licJsonBytes, "UTF-8");
        System.out.println("licene.json=" + licJson);

        JSONObject o = new JSONObject(licJson);
        String keyStr = o.getString("key");
        System.out.println("licence key string = " + keyStr);

        flash.utils.ByteArray kb = b.c(keyStr);
        byte[] kbarr = new byte[kb.bytesAvailable()];
        kb.readBytes(kbarr);
        int[] licKey = toInts(kbarr);

        // decrypt the core (outer layer, machine key)
        byte[] coreRaw = Files.readAllBytes(Paths.get(corePath));
        int[] ci = toInts(coreRaw);
        flash.utils.ByteArray coreDec = b.b(ci, machKey);
        byte[] coreJar = coreDec.toBytes();
        Files.createDirectories(Paths.get(outDir));
        Files.write(Paths.get(outDir, "_core_decrypted.jar"), coreJar);
        System.out.println("core jar size = " + coreJar.length);

        // inner layer: per-class (machine key then licence key)
        int n = 0, fail = 0;
        try (JarFile jf = new JarFile(new File(outDir, "_core_decrypted.jar"))) {
            Enumeration<JarEntry> en = jf.entries();
            while (en.hasMoreElements()) {
                JarEntry e = en.nextElement();
                if (e.isDirectory()) continue;
                byte[] data;
                try (InputStream in = jf.getInputStream(e)) {
                    data = readAll(in);
                }
                String name = e.getName();
                Path dst = Paths.get(outDir, name);
                if (name.endsWith(".class")) {
                    try {
                        byte[] s1 = b.b(toInts(data), machKey).toBytes();
                        byte[] s2 = b.b(toInts(s1), licKey).toBytes();
                        Files.createDirectories(dst.getParent());
                        Files.write(dst, s2);
                        n++;
                    } catch (Throwable t) {
                        fail++;
                        System.out.println("FAIL " + name + " : " + t);
                    }
                } else {
                    Files.createDirectories(dst.getParent());
                    Files.write(dst, data);
                }
            }
        }
        System.out.println("classes written=" + n + " failed=" + fail);
    }

    static byte[] readAll(InputStream in) throws IOException {
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int r;
        while ((r = in.read(buf)) > 0) bos.write(buf, 0, r);
        return bos.toByteArray();
    }
}
