public class Probe2 {
    public static void main(String[] a) throws Exception {
        System.out.println("Probe2: calling encrypt.b.a() (DLL init) ...");
        com.kenjoy.cnc.encrypt.b.a();
        System.out.println("DLL init done");
        Thread.sleep(30000);
    }
}
