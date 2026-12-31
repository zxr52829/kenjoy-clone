// 奎享雕刻 · 重制版 —— 本地 HTTP 服务：静态页面 + 自动化 API + 真实串口桥
// 用法： node server.mjs [port]   或   node cli.mjs serve 7411
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as E from './engine.mjs';
import { SerialPort } from 'serialport';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
};

/* ---------------- 串口管理器 ---------------- */
const serial = {
  port: null, path: null, baudRate: null, open: false,
  buffer: '', log: [], seq: 0, lastError: null, job: null,
};

function pushLog(dir, text) {
  serial.seq++;
  serial.log.push({ seq: serial.seq, t: Date.now(), dir, text: String(text) });
  if (serial.log.length > 800) serial.log.shift();
}

function serialStatus() {
  return {
    open: serial.open, path: serial.path, baudRate: serial.baudRate,
    seq: serial.seq, lastError: serial.lastError,
    job: serial.job ? { active: serial.job.active, idx: serial.job.idx, total: serial.job.total } : null,
  };
}

function onData(chunk) {
  serial.buffer += chunk.toString('utf8');
  let i;
  while ((i = serial.buffer.indexOf('\n')) >= 0) {
    const line = serial.buffer.slice(0, i).replace(/\r/g, '').trim();
    serial.buffer = serial.buffer.slice(i + 1);
    if (line) onLine(line);
  }
}

function onLine(line) {
  pushLog('rx', line);
  if (!serial.job || !serial.job.active) return;
  if (/^(ok|error|ALARM)/i.test(line)) {
    serial.job.waiting = false;
    clearTimeout(serial.job.timer);
    serial.job.idx++;
    sendNext();
  }
}

function sendNext() {
  const j = serial.job;
  if (!j || !j.active) return;
  if (j.idx >= j.total) {
    j.active = false;
    pushLog('sys', '书写完成');
    return;
  }
  const line = j.lines[j.idx];
  try {
    serial.port.write(line + '\n');
    pushLog('tx', line);
    j.waiting = true;
    clearTimeout(j.timer);
    j.timer = setTimeout(() => {
      if (j.waiting) { j.waiting = false; j.idx++; sendNext(); }
    }, 2000);
  } catch (e) {
    serial.lastError = e.message;
  }
}

function serialOpen(pathName, baudRate) {
  return new Promise((resolve, reject) => {
    if (serial.open) {
      serialClose().finally(() => serialOpen(pathName, baudRate).then(resolve, reject));
      return;
    }
    const port = new SerialPort({ path: pathName, baudRate: Number(baudRate) || 115200, autoOpen: false });
    port.on('data', onData);
    port.on('error', e => { serial.lastError = e.message; pushLog('sys', '错误: ' + e.message); });
    port.open(err => {
      if (err) { serial.lastError = err.message; reject(err); return; }
      serial.port = port; serial.path = pathName; serial.baudRate = Number(baudRate) || 115200;
      serial.open = true; serial.lastError = null; serial.buffer = '';
      pushLog('sys', `已打开 ${pathName} @ ${serial.baudRate}`);
      resolve(serialStatus());
    });
  });
}

function serialClose() {
  return new Promise(resolve => {
    if (!serial.port || !serial.open) {
      serial.port = null; serial.open = false; resolve(serialStatus()); return;
    }
    if (serial.job) { serial.job.active = false; clearTimeout(serial.job.timer); serial.job = null; }
    serial.port.close(() => { pushLog('sys', '已关闭串口'); serial.port = null; serial.open = false; resolve(serialStatus()); });
  });
}

function serialWrite(text) {
  if (!serial.open) throw new Error('串口未打开');
  serial.port.write(String(text) + '\n');
  pushLog('tx', String(text));
}

function startJob(lines) {
  if (!serial.open) throw new Error('串口未打开');
  if (serial.job) { serial.job.active = false; clearTimeout(serial.job.timer); }
  serial.job = { lines: lines.filter(l => l && l.trim()), idx: 0, total: 0, waiting: false, timer: null, active: false };
  serial.job.total = serial.job.lines.length;
  serial.job.active = true;
  pushLog('sys', `开始书写，共 ${serial.job.total} 行`);
  sendNext();
  return serialStatus();
}

/* ---------------- 自动化动作（状态引擎） ---------------- */
function applyAction(body) {
  const s = E.loadState();
  const tool = body.tool || body.cmd;
  const a = body.args || body;
  switch (tool) {
    case 'use': E.useModule(s, a.module); break;
    case 'param': E.setParam(s, a.key, a.value); break;
    case 'text': E.setText(s, a.text); break;
    case 'page': E.setPage(s, a.width, a.height); break;
    case 'process': E.runProcess(s); break;
    case 'paths': E.runProcess(s); break;
    case 'gcode': E.runProcess(s); fs.writeFileSync(a.out, E.gcode(s), 'utf8'); break;
    case 'machine': {
      const act = a.action || a.op || a.do;
      if (act === 'connect') E.machineConnect(s, true);
      else if (act === 'disconnect') E.machineConnect(s, false);
      else if (act === 'pen_up') E.machinePen(s, false);
      else if (act === 'pen_down') E.machinePen(s, true);
      else if (act === 'jog') E.machineJog(s, a.dir, a.dist);
      break;
    }
    case 'reset': E.saveState(E.defaultState()); return E.summary(E.loadState());
    default: throw new Error('unknown action: ' + tool);
  }
  E.saveState(s);
  return E.summary(s);
}

function readBody(req) {
  return new Promise(res => {
    let raw = '';
    req.on('data', c => raw += c);
    req.on('end', () => { try { res(JSON.parse(raw || '{}')); } catch { res({}); } });
  });
}

export function start(port = 7411) {
  const srv = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    const json = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); };
    try {
      /* 串口 API */
      if (u.pathname === '/api/ports') {
        try { const list = await SerialPort.list();
          json(200, list.map(p => ({ path: p.path, manufacturer: p.manufacturer || '', friendlyName: p.friendlyName || p.path, serialNumber: p.serialNumber || '', vendorId: p.vendorId || '', productId: p.productId || '' })));
        } catch (e) { json(200, []); }
        return;
      }
      if (u.pathname === '/api/serial/status') { json(200, serialStatus()); return; }
      if (u.pathname === '/api/serial/log') {
        const since = Number(u.searchParams.get('since') || 0);
        json(200, { seq: serial.seq, lines: serial.log.filter(l => l.seq > since) });
        return;
      }
      if (u.pathname === '/api/serial/open' && req.method === 'POST') {
        const b = await readBody(req);
        try { json(200, await serialOpen(b.path, b.baudRate)); } catch (e) { json(400, { error: e.message, status: serialStatus() }); }
        return;
      }
      if (u.pathname === '/api/serial/close' && req.method === 'POST') { json(200, await serialClose()); return; }
      if (u.pathname === '/api/serial/write' && req.method === 'POST') {
        const b = await readBody(req);
        try { serialWrite(b.text, b.raw); json(200, serialStatus()); } catch (e) { json(400, { error: e.message }); }
        return;
      }
      if (u.pathname === '/api/serial/job' && req.method === 'POST') {
        const b = await readBody(req);
        try {
          let lines = b.lines;
          if (!lines) {
            if (b.gcode) lines = String(b.gcode).split('\n');
            else { const s = E.loadState(); E.runProcess(s); lines = E.gcode(s).split('\n'); }
          }
          json(200, startJob(lines));
        } catch (e) { json(400, { error: e.message }); }
        return;
      }
      if (u.pathname === '/api/serial/jobstop' && req.method === 'POST') {
        if (serial.job) { serial.job.active = false; clearTimeout(serial.job.timer); }
        pushLog('sys', '已终止');
        json(200, serialStatus());
        return;
      }

      /* 引擎 API */
      if (u.pathname === '/api/state') { json(200, E.summary(E.loadState())); return; }
      if (u.pathname === '/api/action' && req.method === 'POST') {
        const b = await readBody(req);
        try { json(200, applyAction(b)); } catch (e) { json(400, { error: e.message }); }
        return;
      }

      /* 静态文件 */
      let p = decodeURIComponent(u.pathname);
      if (p === '/') p = '/index.html';
      const file = path.normalize(path.join(HERE, p));
      if (!file.startsWith(HERE)) { res.writeHead(403); res.end(); return; }
      if (fs.existsSync(file) && fs.statSync(file).isFile()) {
        res.writeHead(200, { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
        fs.createReadStream(file).pipe(res);
      } else { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); res.end('404'); }
    } catch (e) {
      res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('500 ' + e.message);
    }
  });
  srv.listen(port, '127.0.0.1', () => {
    console.log(`奎享雕刻重制版: http://127.0.0.1:${port}/`);
    console.log(`  API: /api/state /api/action /api/ports /api/serial/*`);
  });
  return srv;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  start(Number(process.argv[2] || process.env.PORT || 7411));
}
