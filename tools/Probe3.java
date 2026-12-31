public class Probe3 {
    public static void main(String[] a) throws Exception {
        System.out.println("Probe3: HttpUtils.init() ...");
        com.kenjoy.cnc.encrypt.HttpUtils.init();
        System.out.println("HttpUtils.init done");
        Thread.sleep(30000);
    }
}
