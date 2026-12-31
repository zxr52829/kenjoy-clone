import com.kenjoy.cnc.encrypt.b;
import org.json.JSONObject;

import java.io.*;
import java.nio.file.*;
import java.util.*;

public class LaunchCore {
    public static void main(String[] args) throws Exception {
        String coreJar = args[0];
        String licenePath = args[1];
        String dir = args[2];
        String host = args[3];
        String bucket = args[4];

        b.a();
        // 可选：传入固定机器码（args[5]），脱离本机指纹绑定
        String mid = (args.length > 5 && args[5] != null && args[5].length() > 0)
                ? args[5] : b.a(false);
        System.out.println("machine=" + mid + " (computed=" + b.a(false) + ")");
        int[] machKey = b.d(mid);
        byte[] licRaw = Files.readAllBytes(Paths.get(licenePath));
        byte[] licJsonBytes = b.b(b.a(licRaw), machKey).toBytes();
        JSONObject o = new JSONObject(new String(licJsonBytes, "UTF-8"));
        String keyStr = o.getString("key");
        flash.utils.ByteArray kb = b.c(keyStr);
        byte[] kbarr = new byte[kb.bytesAvailable()];
        kb.readBytes(kbarr);
        int[] licKey = b.a(kbarr);

        System.out.println("host=" + host + " bucket=" + bucket);
        com.kenjoy.cnc.encrypt.a.a(new File(coreJar), dir, licKey, machKey, false,
                new String[]{host, bucket});
    }
}
