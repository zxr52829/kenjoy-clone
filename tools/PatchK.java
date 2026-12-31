import jdk.internal.org.objectweb.asm.*;

import java.nio.file.*;

/** 给 K.afterExecute 开头插入 throwable.printStackTrace()，用于定位处理失败的真实异常。 */
public class PatchK {
    public static void main(String[] a) throws Exception {
        byte[] in = Files.readAllBytes(Paths.get(a[0]));
        ClassReader cr = new ClassReader(in);
        ClassWriter cw = new ClassWriter(cr, ClassWriter.COMPUTE_FRAMES);
        cr.accept(new ClassVisitor(Opcodes.ASM7, cw) {
            @Override
            public MethodVisitor visitMethod(int access, String name, String desc, String sig, String[] ex) {
                MethodVisitor mv = super.visitMethod(access, name, desc, sig, ex);
                if (!name.equals("afterExecute") || !desc.equals("(Ljava/lang/Runnable;Ljava/lang/Throwable;)V")) return mv;
                final MethodVisitor base = mv;
                return new MethodVisitor(Opcodes.ASM7, base) {
                    @Override
                    public void visitCode() {
                        base.visitCode();
                        Label skip = new Label();
                        base.visitVarInsn(Opcodes.ALOAD, 2);
                        base.visitJumpInsn(Opcodes.IFNULL, skip);
                        base.visitVarInsn(Opcodes.ALOAD, 2);
                        base.visitMethodInsn(Opcodes.INVOKEVIRTUAL, "java/lang/Throwable", "printStackTrace", "()V", false);
                        base.visitLabel(skip);
                    }
                };
            }
        }, 0);
        byte[] out = cw.toByteArray();
        Files.write(Paths.get(a[1]), out);
        System.out.println("patched K -> " + a[1] + " " + out.length);
    }
}
