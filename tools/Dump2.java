import com.kenjoy.cnc.encrypt.b;
import org.json.JSONObject;

import java.io.*;
import java.nio.file.*;
import java.util.*;
import java.util.jar.*;

public class Dump2 {
    public static void main(String[] args) throws Exception {
        String jarPath = args[0];
        String licenePath = args[1];
        String outDir = args[2];

        b.a();
        String mid = b.a(false);
        int[] machKey = b.d(mid);

        byte[] licRaw = Files.readAllBytes(Paths.get(licenePath));
        String licJson = new String(b.b(b.a(licRaw), machKey).toBytes(), "UTF-8");
        JSONObject o = new JSONObject(licJson);
        String keyStr = o.getString("key");
        flash.utils.ByteArray kb = b.c(keyStr);
        byte[] kbarr = new byte[kb.bytesAvailable()];
        kb.readBytes(kbarr);
        int[] licKey = b.a(kbarr);

        Path out = Paths.get(outDir);
        Files.createDirectories(out);
        List<String> mapping = new ArrayList<>();
        try (JarFile jf = new JarFile(jarPath)) {
            Enumeration<JarEntry> en = jf.entries();
            int idx = 0;
            while (en.hasMoreElements()) {
                JarEntry e = en.nextElement();
                if (e.isDirectory()) continue;
                byte[] data;
                try (InputStream in = jf.getInputStream(e)) {
                    data = readAll(in);
                }
                String name = e.getName();
                byte[] finalData = data;
                if (name.endsWith(".class")) {
                    byte[] s1 = b.b(b.a(data), machKey).toBytes();
                    finalData = b.b(b.a(s1), licKey).toBytes();
                }
                String safe = String.format("%04d__%s", idx++, name.replace('/', '_').replace('\\', '_'));
                Files.write(out.resolve(safe), finalData);
                mapping.add(safe + "\t" + name);
            }
        }
        Files.write(out.resolve("_map.tsv"), mapping);
        System.out.println("written " + mapping.size() + " -> " + out);
    }

    static byte[] readAll(InputStream in) throws IOException {
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int r;
        while ((r = in.read(buf)) > 0) bos.write(buf, 0, r);
        return bos.toByteArray();
    }
}
