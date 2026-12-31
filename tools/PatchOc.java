import jdk.internal.org.objectweb.asm.*;

import java.nio.file.*;

/**
 * 把 com/kenjoy/kenjoycnc/o/c.class 里的机器码方法 a(Z)Ljava/lang/String; 改成返回常量，
 * 让 licene 的加解密不再依赖本机 CPUID/网卡（破解机器绑定）。
 */
public class PatchOc {
    // 机器码：从环境变量 KENJOY_MID 传入（取值：自己的 licene 解密后的 machineId 字段）
    static final String FIXED = System.getenv("KENJOY_MID");

    public static void main(String[] a) throws Exception {
        if (FIXED == null || FIXED.isEmpty()) {
            System.err.println("请先设置环境变量 KENJOY_MID=<licene 里的 machineId>");
            System.exit(2);
        }
        byte[] in = Files.readAllBytes(Paths.get(a[0]));
        ClassReader cr = new ClassReader(in);
        ClassWriter cw = new ClassWriter(cr, 0);
        ClassVisitor cv = new ClassVisitor(Opcodes.ASM7, cw) {
            @Override
            public MethodVisitor visitMethod(int access, String name, String desc, String sig, String[] ex) {
                if (name.equals("a") && desc.equals("(Z)Ljava/lang/String;")) {
                    MethodVisitor mv = super.visitMethod(access, name, desc, sig, ex);
                    mv.visitCode();
                    mv.visitLdcInsn(FIXED);
                    mv.visitInsn(Opcodes.ARETURN);
                    mv.visitMaxs(1, 2);
                    mv.visitEnd();
                    System.out.println("patched method " + name + desc);
                    return null;
                }
                return super.visitMethod(access, name, desc, sig, ex);
            }
        };
        cr.accept(cv, 0);
        Files.write(Paths.get(a[1]), cw.toByteArray());
        System.out.println("ok -> " + a[1]);
    }
}
