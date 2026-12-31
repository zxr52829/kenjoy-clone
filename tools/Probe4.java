public class Probe4 {
    public static void main(String[] a) throws Exception {
        System.out.println("Probe4: new KenjoyDrawLauncher() ...");
        com.kenjoy.cnc.launcher.KenjoyDrawLauncher w = new com.kenjoy.cnc.launcher.KenjoyDrawLauncher();
        w.setVisible(true);
        System.out.println("visible");
        Thread.sleep(30000);
    }
}
