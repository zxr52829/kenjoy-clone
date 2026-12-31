# -*- coding: utf-8 -*-
"""去掉随附 JRE 里被塞进去的激活保护：
   - 删除 java/net/Network*.class（隐藏的「激活」框，原版 JDK 没有这个类）
   - 删除 java/net/CryptData.class（无引用的 DES 辅助类）
   - 用干净 JDK8 的 java/net/NetworkInterface*.class 覆盖被改过的同名类
      （它里面被塞了 Network.isV()/window 的激活校验）
只写工作区副本 origin/jre/lib/rt.jar。
"""
import os, shutil, sys, zipfile

ROOT = r"F:\xmdsh-two\projects\kenjoy-clone"
TAMPERED = os.path.join(ROOT, "origin", "jre", "lib", "rt.jar")
CLEAN_RT = r"C:\Program Files\Java\jre1.8.0_471\lib\rt.jar"
OUT = os.path.join(ROOT, "clean_jre", "rt_clean.jar")
BACKUP = os.path.join(ROOT, "clean_jre", "rt.jar.tampered")

def main():
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    if not os.path.exists(BACKUP):
        shutil.copy2(TAMPERED, BACKUP)
        print("backup ->", BACKUP)

    zt = zipfile.ZipFile(TAMPERED)
    zc = zipfile.ZipFile(CLEAN_RT)

    # 干净版里 NetworkInterface 及其内部类
    ni = {n: zc.read(n) for n in zc.namelist() if n.startswith("java/net/NetworkInterface")}
    print("clean NetworkInterface entries:", sorted(ni))

    drop_prefix = ("java/net/Network$", "java/net/Network.class", "java/net/CryptData.class")

    zout = zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED)
    dropped = replaced = 0
    for info in zt.infolist():
        n = info.filename
        if n.startswith("java/net/Network") and n != "java/net/NetworkInterface.class" and not n.startswith("java/net/NetworkInterface"):
            dropped += 1
            continue
        if n == "java/net/CryptData.class":
            dropped += 1
            continue
        if n.startswith("java/net/NetworkInterface"):
            if n in ni:
                zout.writestr(n, ni[n]); replaced += 1
                continue
            else:
                # 篡改 jar 独有、干净版没有的内部类 → 丢弃
                dropped += 1
                continue
        zout.writestr(info, zt.read(info))
    # 干净版有、篡改 jar 没有的 NetworkInterface 内部类 → 补上
    for n, data in ni.items():
        if n not in zt.namelist():
            zout.writestr(n, data); replaced += 1
    zout.close()
    print("dropped=%d replaced=%d -> %s" % (dropped, replaced, OUT))

    # 安装回 origin
    shutil.copy2(OUT, TAMPERED)
    print("installed into", TAMPERED)

    # 验证包里还有没有 Network/CryptData 残留
    z2 = zipfile.ZipFile(TAMPERED)
    bad = [n for n in z2.namelist() if n.startswith("java/net/Network") and not n.startswith("java/net/NetworkInterface")]
    bad += [n for n in z2.namelist() if "CryptData" in n]
    print("leftover:", bad)

if __name__ == "__main__":
    sys.exit(main())
