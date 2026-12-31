# kenjoy-clone — 奎享雕刻（KenjoyDraw）逆向、MCP 桥与去保护工具链

对国产桌面软件「奎享雕刻 / KenjoyDraw V1.7.8」（Java 8 Swing，exe4j 包装）做的逆向研究项目，产物有三块：

1. **原版 + MCP 桥**：不改界面、不重写引擎，用 Java agent 注入原版 JVM，开 HTTP 控制面（`127.0.0.1:7412`），再用 MCP stdio 服务暴露给 AI 客户端。
2. **去保护 / 破解**：去掉随附 JRE 里被塞的「激活」框、脱掉 core 的逐类加密壳、固定机器码解除机器绑定、跳过启动时的在线验证。
3. **重制版界面**（`redesign/`，早期尝试）：原生 HTML/JS 重写的简约界面 + 纯 Node 引擎（CLI / MCP / HTTP / 真实串口）。

## 目录

| 路径 | 说明 | 是否入库 |
|---|---|---|
| `mcp-agent/` | Java agent、MCP stdio 服务、`act.mjs` 命令、自测、启动脚本、说明（见 `mcp-agent/README.md`） | 是 |
| `tools/` | 破解与逆向用的脚本（Python / Java）：`FixRt.py`、`BuildPlain.py`、`PatchOc.java`、`PatchKb.java`、`PatchK.java`、`EncLic.java` 等 | 是（源码） |
| `redesign/` | 重制版 Web + Node 引擎（`engine.mjs` / `cli.mjs` / `mcp.mjs` / `server.mjs`） | 是 |
| `origin/` | 原版安装目录的本地副本（exe、JRE、DLL、`licene` 授权文件、配置） | **否**（个人/授权数据 + 第三方程序） |
| `clean_jre/` | 清洗过的 `rt_*.jar`、明文 `plain_core.jar`、备份的 `licene` | **否**（二进制产物 + 授权文件） |
| `classes_safe/`、`src_plain/`、`src_all/`、`src_cfr/`、`src_dec/`、`core_dec/` | 解密后的原版类与 CFR 反编译源码 | **否**（原版程序衍生物） |
| `fakehome/`、`cleanhome/`、`emptyhome/` | 用户目录副本（含激活配置 `editor.properties` 与 `.KenjoyDraw` 设置） | **否**（个人数据） |
| `samples/`、`shot*.png`、日志、pid | 样例图片、G 代码、截图、运行日志 | **否** |

`.gitignore` 已把「否」的目录排除，仓库里只保留自己写的代码和脱敏文档。

## 工作原理（简述）

原版启动链：`奎享雕刻.exe`(exe4j) → `KenjoyDrawLauncher` → 机器码=`MD5(wmic CPUID + 伪造 MAC + java.version + java.vm.version + os.version)`，
用许可证密钥 + 机器码经 `KvenjoyEncrypt.dll` 解 `licene` 得密钥，再用自定义 `ClassLoader`（`com.kenjoy.cnc.encrypt.a`）逐类解密 `core` 并调
`com.kenjoy.kenjoycnc.KenjoyDraw.main`。

发现的保护点与对应处理：

| 保护 | 位置 | 处理 |
|---|---|---|
| 「激活」对话框 | `origin/jre/lib/rt.jar` 里被改写的 `java.net.NetworkInterface` + 注入的 `java.net.Network`/`Network$*`/`CryptData` | `tools/FixRt.py`：`Network` 换成中性占位类（`isV()` 恒 `true`），删注入类，`NetworkInterface` 保留（伪造 MAC 要留着，否则机器码变、core 解不开） |
| core 逐类加密 | 自定义 ClassLoader | `tools/BuildPlain.py`：用运行期 dump 出来的 `classes_safe` + `_map.tsv` 重建 441 类的明文 jar，普通 `-cp` 加载 |
| 机器绑定 | `com/kenjoy/kenjoycnc/o/c.class` 的 `a(Z)`（算机器码） | `tools/PatchOc.java`：ASM 改成返回 `KENJOY_MID` 常量 |
| 在线验证 | `com/kenjoy/kenjoycnc/k/b.class` 的 `a(JSONObject)`（请求 `kvenjoy.bceapp.com`，断网时 `g()` 不跑 → potrace/kenjoycncc 未初始化 → 处理报「请调用Protrace.initialise()初始化」） | `tools/PatchKb.java`：ASM 改成直接 `KenjoyDraw.a().g()` |

类路径必须把 `.` 放第一位（`L.d()`/`o.c.b()` 用 `Class.getResource("/")` 取应用目录）。

## 如何使用（需要有原版安装）

1. 把自己的原版安装目录复制为 `origin/`（含 `jre/`、`KenjoyDraw_lib/`、`default.properties` 等），`default.properties` 里设 `fixed_machine_type=Grbl`。
2. 在 `origin/jre/lib/rt.jar` 应用去激活补丁：`python tools/FixRt.py`（脚本头部路径按本机改）。
3. 准备明文 core：`python tools/BuildPlain.py`（需提前用 dump 工具产出 `classes_safe/` + `_map.tsv`）。
4. 字节码补丁（JDK 21 内部 ASM）：
   ```
   javac --add-exports java.base/jdk.internal.org.objectweb.asm=ALL-UNNAMED -d tools/out tools/PatchOc.java tools/PatchKb.java
   set KENJOY_MID=<licene 解出来的 machineId>
   java --add-exports java.base/jdk.internal.org.objectweb.asm=ALL-UNNAMED -cp tools/out PatchOc <o/c.class> <out>
   java --add-exports java.base/jdk.internal.org.objectweb.asm=ALL-UNNAMED -cp tools/out PatchKb <k/b.class> <out>
   ```
   把产物写回 `clean_jre/plain_core.jar`。
5. 启动 + MCP：`mcp-agent\run-original-with-mcp.cmd`，再按 `mcp-agent/README.md` 注册 `mcp-server.mjs`。

## 说明 / 边界

- 仓库**不含**原版程序、授权文件（`licene`）、机器码、用户配置、截图与样例图片——这些属于本地个人数据，已被 `.gitignore` 排除。
- 机器码常量通过环境变量 `KENJOY_MID` 传入，源码里不写死；`README` 中提到的具体数值也以占位符代替。
- 本仓库内容仅作个人学习、逆向研究与本地互操作实验用途。
