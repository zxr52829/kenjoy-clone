import jdk.internal.org.objectweb.asm.*;

import java.nio.file.*;

/**
 * 破解联网验证：把 com/kenjoy/kenjoycnc/k/b.a(JSONObject) 改成直接调 KenjoyDraw.a().g()，
 * 跳过服务器验证（k.c 的在线检查），并在本地完成资源/初始化（potrace、kenjoycncc.dll）。
 */
public class PatchKb {
    public static void main(String[] a) throws Exception {
        byte[] in = Files.readAllBytes(Paths.get(a[0]));
        ClassReader cr = new ClassReader(in);
        ClassWriter cw = new ClassWriter(cr, 0);
        cr.accept(new ClassVisitor(Opcodes.ASM7, cw) {
            @Override
            public MethodVisitor visitMethod(int access, String name, String desc, String sig, String[] ex) {
                if (name.equals("a") && desc.equals("(Lorg/json/JSONObject;)V")) {
                    MethodVisitor mv = super.visitMethod(access, name, desc, sig, ex);
                    mv.visitCode();
                    mv.visitMethodInsn(Opcodes.INVOKESTATIC, "com/kenjoy/kenjoycnc/KenjoyDraw", "a", "()Lcom/kenjoy/kenjoycnc/KenjoyDraw;", false);
                    mv.visitMethodInsn(Opcodes.INVOKEVIRTUAL, "com/kenjoy/kenjoycnc/KenjoyDraw", "g", "()V", false);
                    mv.visitInsn(Opcodes.RETURN);
                    mv.visitMaxs(1, 1);
                    mv.visitEnd();
                    System.out.println("patched k.b.a(JSONObject) -> KenjoyDraw.g()");
                    return null;
                }
                return super.visitMethod(access, name, desc, sig, ex);
            }
        }, 0);
        Files.write(Paths.get(a[1]), cw.toByteArray());
        System.out.println("ok -> " + a[1]);
    }
}
