import com.kenjoy.cnc.encrypt.b;
import com.kenjoy.cnc.encrypt.KvenjoyEncrypt;

public class Test {
    public static void main(String[] args) throws Exception {
        System.out.println("resource / = " + KvenjoyEncrypt.class.getResource("/"));
        try {
            java.io.File f = b.b();
            System.out.println("b.b() = " + f.getAbsolutePath() + " exists=" + f.exists());
        } catch (Throwable t) {
            t.printStackTrace();
        }
    }
}
