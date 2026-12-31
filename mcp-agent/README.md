# 奎享雕刻（原版）+ MCP 桥

给**原版程序本体**挂上 MCP / HTTP 控制面，不重写界面、不改它的处理算法。构成四件：

| 文件 | 作用 |
|---|---|
| `KenjoyMcpAgent.java` → `kenjoy-agent.jar` | Java agent，以 `-javaagent` 注入原版 JVM，在 `127.0.0.1:7412` 开 HTTP 控制面 |
| `run-original-with-mcp.cmd` | 用工作区副本（`../origin`）+ 明文 core 启动原版并挂上 agent |
| `mcp-server.mjs` | MCP stdio 服务（JSON-RPC 2.0，换行分隔），把控制面动作暴露成 12 个工具 |
| `test.mjs` | 端到端自测（启动 mcp-server.mjs，走完初始化 → 列工具 → 切模块 → 点按钮 → 截图 → 还原） |

（`kenjoy-agent.jar`、`out/` 为构建产物，不入库；编译见下。）

## 启动

```
run-original-with-mcp.cmd
```

脚本做的事（cwd 必须是 `origin`）：

```
cd origin
jre\bin\java.exe -javaagent:..\mcp-agent\kenjoy-agent.jar ^
  -Duser.home=..\cleanhome -Djava.io.tmpdir=..\tmp ^
  -cp ".;..\clean_jre\plain_core.jar;KenjoyDraw_lib\*" ^
  com.kenjoy.kenjoycnc.KenjoyDraw http://kvenjoy.bceapp.com drawsoft
```

现在用的是**明文 core**（`../clean_jre/plain_core.jar`，见「破解」一节），不再经过 `Launcher_guard.jar` / `LaunchCore` / `licene` 解密链。
副本里 `origin\default.properties` 要把 `fixed_machine_type` 设成 `Grbl`（跳过「选择机器」对话框）；`cleanhome` 是空的用户目录，不需要 `sign/sn`。

编译 agent（JDK 8 目标字节码）：

```
javac --release 8 -d out KenjoyMcpAgent.java
jar cfm kenjoy-agent.jar manifest.txt -C out .
```

验证 agent 挂上：`curl http://127.0.0.1:7412/state` 返回 `booted=true` 及 10 个模块。

## HTTP 控制面（7412）

靠反射拿原版对象，不依赖任何修改版 class：

- 字段：`KenjoyDraw.L`（实例）、`d`（JFrame）、`e`（模块 JComboBox）、`g`（当前 IProcessTab）、`h`（当前 File）、`i`（「更新」按钮）

| 端点 | 说明 |
|---|---|
| `GET /state` | `{booted,title,visible,width,height,moduleIndex,modules[],tab,file}` |
| `GET /screenshot` | 主窗口 PNG（先把窗口提到前台再截屏）；`?front=0` 则不动窗口；`?paint=1` 走组件自绘 |
| `GET /action?act=selectModule&index=1` 或 `&name=文字` | 切左侧模块 |
| `GET /action?act=process` | 点「更新」 |
| `GET /action?act=open&path=<file>` | 对当前模块 `setFile(File)` 后点「更新」 |
| `GET /action?act=click&text=确定` | 递归找 `AbstractButton` 文本包含该串的按钮并 `doClick()` |
| `GET /action?act=menu&text=软件设置` | 先找 contentPane 按钮，再找菜单栏 |
| `GET /action?act=getsliders` | 列出当前模块全部 `JSlider`：字段名、当前值、min/max |
| `GET /action?act=slider&field=sliderThreshold&value=60` | 设置当前模块指定 slider 的值（不触发处理） |
| `GET /action?act=gcode&path=<out.gcode>` | 调当前模块的 `getGcodeGenerator()` → `a()` → `g()`，输出 G 代码；给 `path` 则落盘 |
| `GET /action?act=resize&w=1600&h=1000` | 调整主窗口尺寸 |

`/state` 额外字段：`x/y`（窗口位置）、`tabFile`（当前模块自己打开的 File，`file` 字段对 tab 直调 `setFile` 后仍为 null）。

## MCP 工具（mcp-server.mjs）

stdio、换行分隔 JSON-RPC 2.0，protocolVersion `2024-11-05`，12 个工具：

| 工具 | 参数 | 落到 HTTP |
|---|---|---|
| `app_state` | — | `/state` |
| `app_modules` | — | `/state` → `modules[]` |
| `app_select_module` | `{index}` 或 `{name}` | `/action?act=selectModule` |
| `app_process` | — | `/action?act=process` |
| `app_click` | `{text}` | `/action?act=click` |
| `app_menu` | `{text}` | `/action?act=menu` |
| `app_open` | `{path}` | `/action?act=open` |
| `app_sliders` | — | `/action?act=getsliders` |
| `app_set_slider` | `{field, value}` | `/action?act=slider` |
| `app_gcode` | `{path?}` | `/action?act=gcode` |
| `app_resize` | `{w, h}` | `/action?act=resize` |
| `app_screenshot` | — | `/screenshot` → `image/png` base64 |

agent 地址可用环境变量 `KENJOY_AGENT_URL` 覆盖（默认 `http://127.0.0.1:7412`）。

客户端注册（stdio），把路径换成本机绝对路径：

```json
{
  "mcpServers": {
    "kenjoy-original": {
      "command": "node",
      "args": ["<项目目录>\\mcp-agent\\mcp-server.mjs"],
      "env": { "KENJOY_AGENT_URL": "http://127.0.0.1:7412" }
    }
  }
}
```

## 自测结果

```
PASS  initialize  2024-11-05 kenjoy-original-mcp
PASS  tools/list  app_state,app_modules,app_select_module,app_process,app_click,app_menu,app_open,app_sliders,app_set_slider,app_gcode,app_resize,app_screenshot
PASS  app_state  booted=true moduleIndex=0 modules=10
PASS  app_modules  笔记|文字|表格|格子|波浪图|单线字|边缘图|实心图|SVG矢量图|CAD图纸
PASS  app_select_module(name=文字)  {"ok":true,"index":1} -> moduleIndex=1
PASS  app_click(text=确定)  {"ok":true}
PASS  app_screenshot  image/png -> shot_mcp.png
PASS  app_select_module(index=0)  {"ok":true,"index":0} -> moduleIndex=0
```

## 示例：一张图 → G 代码

```
node act.mjs module 6                                          # 切「边缘图」
node act.mjs open <项目目录>/samples/dog_cake.jpg
node act.mjs click 细化                                         # 勾「细化」，输出单线
node act.mjs process                                           # 点「更新」
node act.mjs gcode  <项目目录>/samples/dog_thin.gcode
```

产物：`dog_thin.gcode`（718 行，X 0~214.207、Y -225.249~0，G21/G90/F1500/M3S1000/M5，17823 字节）；
不勾细化再导一份是 `dog_edge.gcode`（22244 字节，双线轮廓）。（样例图与 G 代码属本地素材，不入库。）

`act.mjs` 是直接打 HTTP 的薄命令：`state | shot <png> | module <idx|name> | process | open <path> | click <text> | menu <text> | getsliders | slider <field> <value> | resize <w> <h> | gcode <path>`。

## 去掉激活保护

原版自带的 JRE（`origin\jre\lib\rt.jar`）里被塞了 `java/net/Network.class`（+ `Network$1..5`）和一个 `java/net/CryptData.class`；
`java/net/NetworkInterface.class` 被改写——`getHardwareAddress()` 里先查 `Network.isV()`，没激活就弹「激活」框、卡住等待，
同时伪造 MAC 返回值（固定 00-0C-29-E2-C5-08 之类）并把 `os.version` 强制写成 `6.3`。原版的「机器码」正是拿这个伪造 MAC 算出来的。

处理（`tools/FixRt.py`，产物 `clean_jre/rt_stub.jar`）：

- 把 `java/net/Network.class` 换成一个中性占位类：`isV()` 恒返回 `true`，`isFirst=false`、`isRight=true`，只有一个 `frame` 字段；
  激活框从此走不到（`NetworkInterface.getHardwareAddress()` 里 `if (!Network.isV()) { ...frame.setVisible(true)... }` 直接跳过）。
- 删掉 `java/net/Network$1..5.class` 与 `java/net/CryptData.class`。
- `NetworkInterface.class` 保持原样：它伪造 MAC → 机器码仍是 licene 里那个 machineId，老 `licene` 才能解出 core。
  （试过整套换成干净 JDK 8 的 `NetworkInterface`：机器码变成另一串、core 类解密直接 `ClassFormatError`，所以必须留住它。）

验证：用空的用户目录（没有 `editor.properties` / 没有 `sign` `sn`）启动 → 主窗口正常出现、无「激活」对话框；边缘图处理得 1652 节点（功能未受影响）。

## 破解（去 core 加密壳 / 去机器绑定 / 跳过联网验证）

产物 `clean_jre/plain_core.jar`（515 条，441 个明文 class + 74 个资源），由 `tools/BuildPlain.py` 用
`classes_safe` + `_map.tsv`（从运行中的 JVM dump 出来的解密类）还原成原路径。启动即普通 `-cp`，不再走 `com.kenjoy.cnc.encrypt.a` 的解密 ClassLoader。

三处字节码补丁（JDK 21 内部 ASM，`--add-exports java.base/jdk.internal.org.objectweb.asm=ALL-UNNAMED`）：

1. `tools/PatchOc.java` — `com/kenjoy/kenjoycnc/o/c.class` 的 `a(Z)Ljava/lang/String;` 改成返回机器码常量。
   取值从环境变量 `KENJOY_MID` 传入（即你的 `licene` 解密后的 `machineId` 字段），**不要把真实的 machineId 提交进仓库**。
   机器码不再来自 wmic CPUID / 网卡，`licene` 在任意机器上解出来的都是同一份 JSON（`licene` 文件仍要留在 `origin`，因为
   `KenjoyDraw.main` 先检查它存在、再读 `versionName`）。
2. `tools/PatchKb.java` — `com/kenjoy/kenjoycnc/k/b.class` 的 `a(Lorg/json/JSONObject;)V`（联网验证）改成直接
   `KenjoyDraw.a().g()`。原来该方法会起线程访问 `http://kvenjoy.bceapp.com/kvenjoyweb/drawsoftdo`，断网时
   `UnknownHostException`，`g()` 永远不执行；而 `g()` 里才 `b.execute(new t())` → `CLibraryUtils.initialise()` +
   `L.g()`（potrace.exe 路径），于是 `EdgeTab.getSVG → L.a(File,int,int)` 弹「运行时错误」、
   `message=请调用Protrace.initialise()初始化`。补上后处理/导出恢复正常。
3. （诊断用，可在最终 jar 里不带）`tools/PatchK.java` — 给 `K.afterExecute` 插 `throwable.printStackTrace()`，
   上面的 `请调用Protrace.initialise()初始化` 就是靠它从 stderr 抓出来的。

类路径必须把 `.` 放第一位：`L.d()` / `o.c.b()` 都是 `Class.getResource("/").getPath()`，有目录项时返回
`origin/`，`default.properties`、`licene`、`potrace-1.15.win32/` 才会被找到；少了 `.` 启动后标题变成
「熊仔书法家」且配置全丢。

验证结果：`state` → 标题 `奎享雕刻（正式版）-- - `、10 个模块；模块切「边缘图」→ `open` → `process` → `gcode`
导出 22244 字节，stderr 无异常。

已知取舍：`origin/licene` 仍要存在（内容无关紧要，机器码已固定）；机器码显示会看到这个常量。

## 已知边界

- agent 只能挂在本项目这套副本上（`origin` + 明文 core）；直接双击原安装的 `奎享雕刻.exe` 不会带桥。
- `click` / `menu` 按**按钮/菜单文字包含匹配**，匹配先后按组件树遍历顺序；同名按钮（如多个「确定」）命中第一个。
- 对话框（模态）在 EDT 上阻塞原逻辑，`click` 只点得动按钮本身，不替用户填对话框里的输入框。
- 截图是 `Robot` 抓屏，会先置顶+`toFront()` 把原版窗口提到前台；不想抢焦点用 `/screenshot?paint=1`（组件自绘，canvas 会黑）。
- 原版自己的串口连接仍独占 COM 口：另一个实例占着端口时，这个实例连不上。
