public class Probe1 {
    public static void main(String[] a) throws Exception {
        System.out.println("Probe1: calling encrypt.b.a(false) ...");
        String m = com.kenjoy.cnc.encrypt.b.a(false);
        System.out.println("machine=" + m);
        Thread.sleep(30000);
    }
}
