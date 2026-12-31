public class Probe5 {
    public static void main(String[] a) throws Exception {
        System.out.println("Probe5: read HttpUtils.host (class init only)");
        System.out.println("host=" + com.kenjoy.cnc.encrypt.HttpUtils.host);
        Thread.sleep(30000);
    }
}
