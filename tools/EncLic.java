import com.kenjoy.cnc.encrypt.b;
import java.nio.file.*;
import java.nio.charset.StandardCharsets;

/**
 * 用给定机器码重新加密 licene：
 *  - 旧 licene 用旧机器码解出 JSON
 *  - 改 machineId 字段为新机器码
 *  - 用新机器码的 key 重新加密写回
 */
public class EncLic {
    public static void main(String[] a) throws Exception {
        String licenePath = a[0];
        String oldMid = a[1];
        String newMid = a[2];
        b.a();
        byte[] raw = Files.readAllBytes(Paths.get(licenePath));
        int[] oldKey = b.d(oldMid);
        byte[] json = b.b(b.a(raw), oldKey).toBytes();
        String s = new String(json, StandardCharsets.UTF_8);
        System.out.println("old json = " + s);
        String s2 = s.replace(oldMid, newMid);
        byte[] out = b.a(b.a(s2.getBytes(StandardCharsets.UTF_8)), b.d(newMid));
        Files.write(Paths.get(a[3]), out);
        System.out.println("written " + a[3] + " bytes=" + out.length);
        // 验证：用新机器码能解回来
        byte[] check = b.b(b.a(out), b.d(newMid)).toBytes();
        System.out.println("check = " + new String(check, StandardCharsets.UTF_8));
    }
}
