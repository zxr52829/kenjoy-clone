public class Bisect {
    public static void main(String[] a) throws Exception {
        String m = a.length > 0 ? a[0] : "uuid";
        if (m.equals("uuid")) {
            System.out.println(com.exadel.flamingo.flex.messaging.util.UUIDUtil.randomUUID());
        } else if (m.equals("bd")) {
            int[] r = com.kenjoy.cnc.encrypt.b.d("abc");
            System.out.println(r.length);
        } else if (m.equals("exec")) {
            System.out.println(java.util.concurrent.Executors.newCachedThreadPool());
        } else if (m.equals("map")) {
            System.out.println(new java.util.HashMap());
        } else if (m.equals("bytearray")) {
            flash.utils.ByteArray b = new flash.utils.ByteArray();
            b.writeUTFBytes("abc");
            b.flip();
            System.out.println(b.length());
        }
        Thread.sleep(30000);
    }
}
