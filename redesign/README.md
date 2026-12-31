# 奎享雕刻 · 重制版

对「奎享雕刻 V1.7.8」界面的重构版：保留原有模块与机器控制结构，界面改为简约现代的浅色风格，同时**为 AI 预留了 MCP、CLI 与 HTTP 接口**。

## 目录

| 文件 | 作用 |
|---|---|
| `index.html` / `style.css` / `app.js` | 界面（原生 JS，无依赖），含 10 个模块参数面板、画布、右侧机器控制、菜单与设置弹窗 |
| `engine.mjs` | 无头引擎：状态模型 + 动作（`use` / `param` / `text` / `process` / `gcode` / `machine`…），MCP/CLI/HTTP 共用 |
| `cli.mjs` | 命令行（给 AI / 脚本） |
| `mcp.mjs` | MCP stdio 服务（JSON-RPC 2.0，换行分隔） |
| `server.mjs` | 本地 HTTP：静态页面 + `/api/state`、`/api/action` |
| `assets/icons/` | 从原版解出的图标资源（保留原图） |
| `state.json` | 无头引擎的持久状态（首次运行自动生成） |

## 启动

```bash
node cli.mjs serve 7411      # 打开 http://127.0.0.1:7411/
```
或直接双击 `index.html`（纯静态，仅界面）。

## CLI

```
node cli.mjs state                          状态摘要
node cli.mjs modules                        模块列表
node cli.mjs use <note|word|excel|grid|squiggle|thinning|edge|lines|svg|dxf>
node cli.mjs param <key> <value>            设当前模块参数
node cli.mjs text "第一行\n第二行"           设文本
node cli.mjs page 210 297                   页面尺寸(mm)
node cli.mjs process                        生成路径 + 预计时间
node cli.mjs paths [--out p.json]           导出路径
node cli.mjs gcode out.gcode                导出 G-code
node cli.mjs connect|disconnect|pen up|down
node cli.mjs jog x+ 10                      点动
node cli.mjs reset | serve [port] | mcp
```

## MCP（stdio）

```bash
node mcp.mjs        # 或 node cli.mjs mcp
```

在 MCP 客户端里注册（示例）：

```json
{
  "mcpServers": {
    "kenjoy-redesign": {
      "command": "node",
      "args": ["F:/xmdsh-two/projects/kenjoy-clone/redesign/mcp.mjs"]
    }
  }
}
```

暴露的工具（`tools/list`）：

- `kenjoy_state` — 状态摘要
- `kenjoy_modules` — 模块列表
- `kenjoy_use` — 切换模块 `{module}`
- `kenjoy_param` — 设参数 `{key, value}`
- `kenjoy_text` — 设文本 `{text}`
- `kenjoy_page` — 页面尺寸 `{width, height}`
- `kenjoy_process` — 生成路径
- `kenjoy_paths` — 取路径（可 `{out}` 写文件）
- `kenjoy_gcode` — 导出 G-code `{out}`
- `kenjoy_machine` — `{action: connect|disconnect|pen_up|pen_down|jog|reset, dir, dist}`
- `kenjoy_reset` — 恢复默认

协议版本 `2024-11-05`，支持 `initialize` / `tools/list` / `tools/call` / `ping`。

## HTTP API

- `GET /api/state` → 状态摘要 JSON
- `POST /api/action`，body `{ "tool": "use|param|text|page|process|paths|gcode|machine|reset", ... }`
- 串口：`GET /api/ports`、`GET /api/serial/status`、`GET /api/serial/log?since=N`、`POST /api/serial/open {path,baudRate}`、`POST /api/serial/close`、`POST /api/serial/write {text,raw?}`、`POST /api/serial/job {gcode?|lines?}`、`POST /api/serial/jobstop`

例：
```bash
curl -X POST http://127.0.0.1:7411/api/action -d '{"tool":"machine","action":"jog","dir":"y+","dist":7}'
```

## 真实串口

`serialport`（Node，`npm install serialport`）在**服务进程**里持有串口，页面 / CLI / MCP 都通过 HTTP 打到它，同一时间只允许一个占有者。

- 界面：右上「端口」下拉来自 `/api/ports`（真实枚举，带 friendlyName，如 `COM3 · USB-SERIAL CH340 (COM3)`）；点「连接」= `serial/open`，之后每 400ms 轮询 `/api/serial/status` 与 `/api/serial/log`。
- 控制命令（Grbl）：
  - 点动 → `$J=G91 G21 X±d F2500`
  - 落笔 / 抬笔 → `M3 S0` / `M3 S1000`（按你的舵机/激光接线可在 `app.js` 里改）
  - 回原点 → `G0 X0 Y0`；机械原点 → `$H`；设置原点 → `G10 L20 P1 X0 Y0`；解除警报 → `$X`
  - 复位 → `Ctrl-X`（raw 0x18）；暂停 → `!`（feed hold）；继续 → `~`
  - 书写 → `/api/serial/job`：把当前路径的 G-code 逐行发送，每行等 `ok`（或 `error`/`ALARM`，2s 超时兜底）再发下一行；进度按 `idx/total` 回传
  - 终止 → `/api/serial/jobstop` + `Ctrl-X`
- CLI（需先 `node cli.mjs serve 7411`）：
  ```
  node cli.mjs ports
  node cli.mjs open COM3 115200
  node cli.mjs sstatus
  node cli.mjs send "?"
  node cli.mjs log 0
  node cli.mjs job [file.gcode]
  node cli.mjs jobstop
  node cli.mjs close
  ```
- MCP 新增工具：`kenjoy_ports`、`kenjoy_serial_open`、`kenjoy_serial_close`、`kenjoy_serial_write`、`kenjoy_serial_status`、`kenjoy_serial_log`、`kenjoy_serial_job`、`kenjoy_serial_jobstop`
- 实测：`/api/ports` 返回 `COM3 · USB-SERIAL CH340 (COM3) · wch.cn · 1A86:7523`；打开报 `Access denied`，因为**原版奎享雕刻仍在运行并占用 COM3**。关掉原版（或其中「断开」）后再点「连接」即可。

## 与原版的对应

| 模块 | id | 原类 |
|---|---|---|
| 笔记 | `note` | `processTabs.NoteTab` |
| 文字 | `word` | `processTabs.k` |
| 表格 | `excel` | `processTabs.ExcelTab` |
| 格子 | `grid` | `processTabs.GridTab` |
| 波浪图 | `squiggle` | `processTabs.SquiggleTab` |
| 单线字 | `thinning` | `processTabs.ThinningTab` |
| 边缘图 | `edge` | `processTabs.EdgeTab` |
| 实心图 | `lines` | `processTabs.LinesTab` |
| SVG矢量图 | `svg` | `processTabs.SvgTab` |
| CAD图纸 | `dxf` | `processTabs.DxfTab` |

右侧「连接 / 控制 / 书写」三段对应原 `machine.c.c` 面板；底部旋转缩放条对应原 `x` 状态条；菜单项与原 `KenjoyDraw` 一致（设置/窗口/计划任务/工具/帮助）。

## 说明

- 界面端「更新」用 canvas 光栅把文本/图片描成笔画路径；无头引擎（MCP/CLI）的 `process` 生成的是「行带」占位路径（不加载图片），两者状态模型一致。
- 机器控制已接**真实串口**（Node `serialport`，经本地服务桥接）；未连接时界面退化为本地演示动画，不写串口。
