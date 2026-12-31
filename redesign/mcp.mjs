// 奎享雕刻 · 重制版 —— MCP stdio 服务（JSON-RPC 2.0，换行分隔）
// 用法： node mcp.mjs   （或 node cli.mjs mcp）
import readline from 'node:readline';
import fs from 'node:fs';
import * as E from './engine.mjs';

const PROTOCOL = '2024-11-05';
const SERVER = { name: 'kenjoy-redesign', version: '0.2.0' };
const API = process.env.KENJOY_API || ('http://127.0.0.1:' + (process.env.PORT || 7411));

const TOOLS = [
  { name: 'kenjoy_state', description: '取当前状态摘要（模块、参数、路径数、机器状态）', inputSchema: { type: 'object', properties: {} } },
  { name: 'kenjoy_modules', description: '列出全部模块（id/名称）', inputSchema: { type: 'object', properties: {} } },
  { name: 'kenjoy_use', description: '切换当前模块', inputSchema: { type: 'object', properties: { module: { type: 'string', description: 'note|word|excel|grid|squiggle|thinning|edge|lines|svg|dxf' } }, required: ['module'] } },
  { name: 'kenjoy_param', description: '设置当前模块参数（键值）', inputSchema: { type: 'object', properties: { key: { type: 'string' }, value: {} }, required: ['key', 'value'] } },
  { name: 'kenjoy_text', description: '设置文本（用于笔记/文字等模块）', inputSchema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] } },
  { name: 'kenjoy_page', description: '设置页面尺寸（毫米）', inputSchema: { type: 'object', properties: { width: { type: 'number' }, height: { type: 'number' } }, required: ['width', 'height'] } },
  { name: 'kenjoy_process', description: '按当前模块与参数生成路径，返回摘要', inputSchema: { type: 'object', properties: {} } },
  { name: 'kenjoy_paths', description: '取当前路径 JSON（可写入 out 文件）', inputSchema: { type: 'object', properties: { out: { type: 'string' } } } },
  { name: 'kenjoy_gcode', description: '导出 G-code 到指定文件', inputSchema: { type: 'object', properties: { out: { type: 'string' } }, required: ['out'] } },
  { name: 'kenjoy_machine', description: '机器状态动作（引擎侧，模拟）：connect/disconnect/pen_up/pen_down/jog/reset', inputSchema: { type: 'object', properties: { action: { type: 'string', enum: ['connect', 'disconnect', 'pen_up', 'pen_down', 'jog', 'reset'] }, dir: { type: 'string' }, dist: { type: 'number' } }, required: ['action'] } },
  { name: 'kenjoy_reset', description: '恢复默认状态', inputSchema: { type: 'object', properties: {} } },

  // 真实串口（需要先起服务：node cli.mjs serve）
  { name: 'kenjoy_ports', description: '列出本机真实串口（SerialPort.list）', inputSchema: { type: 'object', properties: {} } },
  { name: 'kenjoy_serial_open', description: '打开真实串口', inputSchema: { type: 'object', properties: { path: { type: 'string', description: '如 COM3' }, baudRate: { type: 'number', description: '默认 115200' } }, required: ['path'] } },
  { name: 'kenjoy_serial_close', description: '关闭串口', inputSchema: { type: 'object', properties: {} } },
  { name: 'kenjoy_serial_write', description: '向串口写一行（自动加换行）', inputSchema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] } },
  { name: 'kenjoy_serial_status', description: '串口状态（打开/端口/书写进度）', inputSchema: { type: 'object', properties: {} } },
  { name: 'kenjoy_serial_log', description: '读取串口日志（rx/tx），since 为上次返回的 seq', inputSchema: { type: 'object', properties: { since: { type: 'number' } } } },
  { name: 'kenjoy_serial_job', description: '把当前路径（或 gcode 文件 gcodeFile）逐行写入串口，等 ok 再发下一行', inputSchema: { type: 'object', properties: { gcodeFile: { type: 'string' } } } },
  { name: 'kenjoy_serial_jobstop', description: '终止书写', inputSchema: { type: 'object', properties: {} } },
];

function reply(id, result) { process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\n'); }
function error(id, code, message) { process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } }) + '\n'); }

async function api(p, method = 'GET', body) {
  let res;
  try {
    res = await fetch(API + p, { method, headers: body ? { 'content-type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
  } catch (e) { throw new Error('连不上本地服务 ' + API + '（先运行：node cli.mjs serve）'); }
  const t = await res.text();
  let j; try { j = JSON.parse(t); } catch { j = t; }
  if (res.status >= 400) throw new Error(typeof j === 'object' && j.error ? j.error : String(j));
  return j;
}

async function callTool(name, a) {
  let out;
  const s = E.loadState();
  switch (name) {
    case 'kenjoy_state': out = E.summary(s); break;
    case 'kenjoy_modules': out = E.MODULES; break;
    case 'kenjoy_use': E.useModule(s, a.module); E.saveState(s); out = E.summary(s); break;
    case 'kenjoy_param': E.setParam(s, a.key, a.value); E.saveState(s); out = { [a.key]: a.value }; break;
    case 'kenjoy_text': E.setText(s, a.text); E.saveState(s); out = 'ok'; break;
    case 'kenjoy_page': E.setPage(s, a.width, a.height); E.saveState(s); out = s.page; break;
    case 'kenjoy_process': E.runProcess(s); E.saveState(s); out = E.summary(s); break;
    case 'kenjoy_paths': {
      E.runProcess(s);
      if (a.out) { fs.writeFileSync(a.out, JSON.stringify(s.paths)); out = { out: a.out, count: s.paths.length }; }
      else out = { count: s.paths.length, sample: s.paths.slice(0, 3) };
      E.saveState(s);
      break;
    }
    case 'kenjoy_gcode': E.runProcess(s); fs.writeFileSync(a.out, E.gcode(s), 'utf8'); E.saveState(s); out = { out: a.out }; break;
    case 'kenjoy_machine': {
      switch (a.action) {
        case 'connect': E.machineConnect(s, true); break;
        case 'disconnect': E.machineConnect(s, false); break;
        case 'pen_up': E.machinePen(s, false); break;
        case 'pen_down': E.machinePen(s, true); break;
        case 'jog': E.machineJog(s, a.dir, a.dist); break;
        case 'reset': E.machinePen(s, false); break;
        default: throw new Error('unknown action: ' + a.action);
      }
      E.saveState(s); out = s.machine; break;
    }
    case 'kenjoy_reset': E.saveState(E.defaultState()); out = 'reset'; break;

    /* 真实串口 */
    case 'kenjoy_ports': out = await api('/api/ports'); break;
    case 'kenjoy_serial_open': out = await api('/api/serial/open', 'POST', { path: a.path, baudRate: a.baudRate || 115200 }); break;
    case 'kenjoy_serial_close': out = await api('/api/serial/close', 'POST', {}); break;
    case 'kenjoy_serial_write': out = await api('/api/serial/write', 'POST', { text: a.text }); break;
    case 'kenjoy_serial_status': out = await api('/api/serial/status'); break;
    case 'kenjoy_serial_log': out = await api('/api/serial/log?since=' + (a.since || 0)); break;
    case 'kenjoy_serial_job': {
      if (a.gcodeFile) out = await api('/api/serial/job', 'POST', { lines: fs.readFileSync(a.gcodeFile, 'utf8').split(/\r?\n/) });
      else out = await api('/api/serial/job', 'POST', {});
      break;
    }
    case 'kenjoy_serial_jobstop': out = await api('/api/serial/jobstop', 'POST', {}); break;
    default: throw new Error('unknown tool: ' + name);
  }
  return { content: [{ type: 'text', text: typeof out === 'string' ? out : JSON.stringify(out) }] };
}

const rl = readline.createInterface({ input: process.stdin });
rl.on('line', async line => {
  let msg;
  try { msg = JSON.parse(line); } catch { return; }
  const id = msg.id;
  try {
    switch (msg.method) {
      case 'initialize': reply(id, { protocolVersion: PROTOCOL, capabilities: { tools: {} }, serverInfo: SERVER }); break;
      case 'notifications/initialized':
      case 'initialized': break;
      case 'ping': reply(id, {}); break;
      case 'tools/list': reply(id, { tools: TOOLS }); break;
      case 'tools/call': {
        const name = msg.params && msg.params.name;
        const args = (msg.params && msg.params.arguments) || {};
        const r = await callTool(name, args);
        reply(id, r);
        break;
      }
      default:
        if (id !== undefined) error(id, -32601, 'Method not found: ' + msg.method);
    }
  } catch (e) {
    if (id !== undefined) reply(id, { content: [{ type: 'text', text: '错误：' + e.message }], isError: true });
  }
});
