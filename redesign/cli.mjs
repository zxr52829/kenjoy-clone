#!/usr/bin/env node
// 奎享雕刻 · 重制版 —— CLI（给 AI / 脚本用）
// 用法： node cli.mjs <命令> [参数...]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as E from './engine.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const cmd = argv[0] || 'help';
const rest = argv.slice(1);
const API = process.env.KENJOY_API || ('http://127.0.0.1:' + (process.env.PORT || 7411));

function out(x) { process.stdout.write(typeof x === 'string' ? x + '\n' : JSON.stringify(x, null, 2) + '\n'); }

async function api(p, method = 'GET', body) {
  let res;
  try {
    res = await fetch(API + p, {
      method,
      headers: body ? { 'content-type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    throw new Error('连不上本地服务 ' + API + '（先运行：node cli.mjs serve）');
  }
  const t = await res.text();
  let j; try { j = JSON.parse(t); } catch { j = t; }
  if (res.status >= 400) throw new Error(typeof j === 'object' && j.error ? j.error : String(j));
  return j;
}

function usage() {
  out(`奎享雕刻 · 重制版 CLI

  —— 状态引擎（写 state.json，界面“更新”用 canvas 另做光栅）——
  node cli.mjs state
  node cli.mjs modules
  node cli.mjs use <note|word|excel|grid|squiggle|thinning|edge|lines|svg|dxf>
  node cli.mjs params
  node cli.mjs param <key> <value>
  node cli.mjs text <文本>
  node cli.mjs page <宽> <高>
  node cli.mjs process
  node cli.mjs paths [--out file.json]
  node cli.mjs gcode <out.gcode>
  node cli.mjs reset

  —— 真实串口（需先 node cli.mjs serve 7411；命令经 HTTP 打到服务进程）——
  node cli.mjs ports                 列出串口
  node cli.mjs open <COM3> [115200]  打开串口
  node cli.mjs close                 关闭串口
  node cli.mjs send <gcode...>       发送一行 G-code
  node cli.mjs sstatus               串口状态（含书写进度）
  node cli.mjs log [since]           读取串口日志（rx/tx）
  node cli.mjs job [file.gcode]      把当前路径（或指定 gcode 文件）逐行写入并等待 ok
  node cli.mjs jobstop               终止书写

  —— 服务 ——
  node cli.mjs serve [port]          启动 HTTP 服务（页面 + API + 串口桥）
  node cli.mjs mcp                   以 stdio 启动 MCP 服务`);
}

async function main() {
  if (cmd === 'mcp') { process.argv = [process.argv[0], path.join(HERE, 'mcp.mjs')]; await import('./mcp.mjs'); return; }
  if (cmd === 'serve') { const m = await import('./server.mjs'); m.start(Number(rest[0] || process.env.PORT || 7411)); return; }

  /* 串口命令走运行中的服务 */
  if (cmd === 'ports') { out(await api('/api/ports')); return; }
  if (cmd === 'sstatus') { out(await api('/api/serial/status')); return; }
  if (cmd === 'close') { out(await api('/api/serial/close', 'POST', {})); return; }
  if (cmd === 'open') { out(await api('/api/serial/open', 'POST', { path: rest[0], baudRate: Number(rest[1] || 115200) })); return; }
  if (cmd === 'send') { out(await api('/api/serial/write', 'POST', { text: rest.join(' ') })); return; }
  if (cmd === 'log') { out(await api('/api/serial/log?since=' + (rest[0] || 0))); return; }
  if (cmd === 'jobstop') { out(await api('/api/serial/jobstop', 'POST', {})); return; }
  if (cmd === 'job') {
    let lines;
    if (rest[0]) lines = fs.readFileSync(rest[0], 'utf8').split(/\r?\n/);
    out(await api('/api/serial/job', 'POST', { lines }));
    return;
  }

  const s = E.loadState();
  try {
    switch (cmd) {
      case 'help': case '-h': case '--help': usage(); break;
      case 'state': out(E.summary(s)); break;
      case 'modules': out(E.MODULES.map(m => `${m.id}\t${m.name}`).join('\n')); break;
      case 'use': E.useModule(s, rest[0]); E.saveState(s); out(`module=${s.module}`); break;
      case 'params': out(s.params[s.module]); break;
      case 'param': {
        const k = rest[0];
        let v = rest[1];
        if (v === 'true') v = true; else if (v === 'false') v = false;
        else if (v !== undefined && v !== '' && !isNaN(Number(v))) v = Number(v);
        E.setParam(s, k, v);
        E.saveState(s);
        out({ [k]: v });
        break;
      }
      case 'text': E.setText(s, rest.join(' ').replace(/\\n/g, '\n')); E.saveState(s); out('ok'); break;
      case 'page': E.setPage(s, rest[0], rest[1]); E.saveState(s); out(s.page); break;
      case 'process': E.runProcess(s); E.saveState(s); out(E.summary(s)); break;
      case 'paths': {
        E.runProcess(s);
        const i = rest.indexOf('--out');
        if (i >= 0 && rest[i + 1]) { fs.writeFileSync(rest[i + 1], JSON.stringify(s.paths)); out(`paths -> ${rest[i + 1]} (${s.paths.length})`); }
        else out(s.paths);
        E.saveState(s);
        break;
      }
      case 'gcode': {
        const f = rest[0] || 'out.gcode';
        E.runProcess(s);
        const text = E.gcode(s);
        fs.writeFileSync(f, text, 'utf8');
        E.saveState(s);
        out(`gcode -> ${f} (${text.split('\n').length} lines)`);
        break;
      }
      case 'connect': E.machineConnect(s, true); E.saveState(s); out(s.machine); break;
      case 'disconnect': E.machineConnect(s, false); E.saveState(s); out(s.machine); break;
      case 'jog': E.machineJog(s, rest[0], rest[1]); E.saveState(s); out(s.machine.pos); break;
      case 'pen': E.machinePen(s, (rest[0] || 'down').toLowerCase() !== 'up'); E.saveState(s); out(s.machine); break;
      case 'reset': E.saveState(E.defaultState()); out('reset'); break;
      default:
        out(`未知命令：${cmd}`);
        usage();
        process.exitCode = 2;
    }
  } catch (e) {
    out('错误：' + e.message);
    process.exitCode = 1;
  }
}

main();
