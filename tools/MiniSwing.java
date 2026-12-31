import javax.swing.JFrame;

public class MiniSwing {
    public static void main(String[] a) throws Exception {
        JFrame f = new JFrame("MiniSwing-Test");
        f.setSize(300, 200);
        f.setVisible(true);
        Thread.sleep(20000);
        System.exit(0);
    }
}
