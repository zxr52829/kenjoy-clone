import re

p = 'app.js'
s = open(p, encoding='utf-8').read()

def rep(old, new):
    global s
    if old not in s:
        raise SystemExit('NOT FOUND: ' + old[:80])
    s = s.replace(old, new, 1)

# 1) init: load ports + polling
rep("    setStatus('未连接');\n    draw();\n  }\n",
    "    setStatus('未连接');\n    draw();\n    loadPorts();\n    setInterval(pollSerial, 400);\n  }\n")

# 2) refresh
rep("    $('#btnRefresh').addEventListener('click', () => setStatus('端口已刷新'));",
    "    $('#btnRefresh').addEventListener('click', loadPorts);")

# 3) pen
rep("    $('#btnPenUp').addEventListener('click', () => { S.penDown = false; draw(); setStatus('抬笔'); });\n    $('#btnPenDown').addEventListener('click', () => { S.penDown = true; draw(); setStatus('落笔'); });",
    "    $('#btnPenUp').addEventListener('click', () => { S.penDown = false; draw(); serialCmd('M3 S1000'); setStatus('抬笔'); });\n    $('#btnPenDown').addEventListener('click', () => { S.penDown = true; draw(); serialCmd('M3 S0'); setStatus('落笔'); });")

# 4) other control buttons
rep("    $('#btnMotorOff').addEventListener('click', () => setStatus('电机已关闭'));\n    $('#btnSetZero').addEventListener('click', () => { setStatus('已设置原点'); });\n    $('#btnMechHome').addEventListener('click', () => setStatus('回到机械原点'));\n    $('#btnClearAlarm').addEventListener('click', () => setStatus('警报已解除'));\n    $('#btnReset').addEventListener('click', () => setStatus('已复位'));",
    "    $('#btnMotorOff').addEventListener('click', () => { serialCmd('M5'); setStatus('电机已关闭'); });\n    $('#btnSetZero').addEventListener('click', () => { serialCmd('G10 L20 P1 X0 Y0'); setStatus('已设置原点'); });\n    $('#btnMechHome').addEventListener('click', () => { serialCmd('$H'); setStatus('回到机械原点'); });\n    $('#btnClearAlarm').addEventListener('click', () => { serialCmd('$X'); setStatus('警报已解除'); });\n    $('#btnReset').addEventListener('click', () => { serialRaw(String.fromCharCode(24)); setStatus('已复位'); });")

# 5) home button
rep("    $('#btnHome').addEventListener('click', () => { S.pos = { x: 0, y: 0 }; draw(); setStatus('前往原点'); });",
    "    $('#btnHome').addEventListener('click', () => { S.pos = { x: 0, y: 0 }; draw(); serialCmd('G0 X0 Y0'); setStatus('前往原点'); });")

# 6) gcode section
start = s.index('  /* ---------------- 导出 G-code ---------------- */')
end = s.index('  /* ---------------- 模态 ---------------- */')
new_gcode = '''  /* ---------------- 导出 G-code ---------------- */
  function buildGcode() {
    const lines = ['G21', 'G90', 'M3'];
    lines.push('G0 F1500');
    for (const pl of S.paths) {
      if (!pl.length) continue;
      lines.push(`G0 X${pl[0].x.toFixed(3)} Y${pl[0].y.toFixed(3)}`);
      for (let i = 1; i < pl.length; i++) lines.push(`G1 X${pl[i].x.toFixed(3)} Y${pl[i].y.toFixed(3)}`);
    }
    lines.push('M5', 'M2');
    return lines.join('\\n');
  }

  function exportGcode() {
    if (!S.paths.length) { setStatus('没有可导出的路径', 'err'); return; }
    const blob = new Blob([buildGcode()], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = (S.file ? S.file.name.replace(/\\.[^.]+$/, '') : 'draw') + '.gcode';
    a.click();
    setStatus('已导出 ' + a.download, 'ok');
  }

'''
s = s[:start] + new_gcode + s[end:]

# 7) serial helpers + toggleConnect + jog + renderJobs
start = s.index('  function toggleConnect() {')
end = s.index('  function renderJobs() {')
new_serial = '''  /* ---------------- 真实串口（经本地服务 /api/serial/*，页面需从 http://127.0.0.1:7411 打开） ---------------- */
  async function api(p, opts) {
    const r = await fetch(p, opts);
    let j = null;
    try { j = await r.json(); } catch (e) { /* ignore */ }
    if (!r.ok) throw new Error((j && j.error) || ('HTTP ' + r.status));
    return j;
  }
  const post = (p, body) => api(p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });

  async function loadPorts() {
    try {
      const list = await api('/api/ports');
      if (!Array.isArray(list)) return;
      const sel = $('#portSel');
      const cur = sel.value;
      sel.innerHTML = '';
      for (const p of list) {
        const o = document.createElement('option');
        o.value = p.path;
        o.textContent = p.path + (p.friendlyName && p.friendlyName !== p.path ? ' · ' + p.friendlyName : '');
        sel.appendChild(o);
      }
      if ([...sel.options].some(o => o.value === cur)) sel.value = cur;
      setStatus(list.length ? `发现 ${list.length} 个串口` : '未发现串口');
    } catch (e) { setStatus('串口服务不可用：' + e.message, 'err'); }
  }

  async function serialCmd(text) {
    if (!S.connected) return false;
    try { await post('/api/serial/write', { text }); return true; }
    catch (e) { setStatus('串口写入失败：' + e.message, 'err'); return false; }
  }
  async function serialRaw(text) {
    if (!S.connected) return false;
    try { await post('/api/serial/write', { text, raw: true }); return true; }
    catch (e) { setStatus('串口写入失败：' + e.message, 'err'); return false; }
  }

  let lastSeq = 0;
  async function pollSerial() {
    if (!S.connected) return;
    try {
      const st = await api('/api/serial/status');
      if (!st.open) { S.connected = false; onDisconnected(); return; }
      if (st.job && st.job.total > 0) {
        S.writing = !!st.job.active;
        S.progress = Math.round(st.job.idx / st.job.total * 100);
        $('#progressBar').style.width = S.progress + '%';
        if (S.eta) $('#elapsed').textContent = fmtTime(S.eta * S.progress / 100);
        draw();
        if (!st.job.active && S.progress >= 100) setStatus('书写完成', 'ok');
      }
      const lg = await api('/api/serial/log?since=' + lastSeq);
      for (const l of (lg.lines || [])) {
        lastSeq = Math.max(lastSeq, l.seq);
        if (l.dir === 'sys') setStatus(l.text);
        else if (l.dir === 'rx') {
          const m = /^Grbl[^\\d]*([0-9.]+)/i.exec(l.text);
          if (m) $('#firmware').textContent = '固件版本：Grbl ' + m[1];
        }
      }
    } catch (e) { /* 服务未开时忽略 */ }
  }

  function onDisconnected() {
    const b = $('#btnConnect');
    b.textContent = '连接';
    b.classList.remove('btn-primary');
    $('#firmware').textContent = '固件版本：—';
    setStatus('未连接');
    draw();
  }

  async function toggleConnect() {
    const b = $('#btnConnect');
    if (S.connected) {
      try { await post('/api/serial/close', {}); } catch (e) { /* ignore */ }
      S.connected = false; onDisconnected(); return;
    }
    const path = $('#portSel').value;
    const baudRate = Number($('#baudSel').value) || 115200;
    setStatus('正在打开 ' + path + '…');
    try {
      await post('/api/serial/open', { path, baudRate });
      S.connected = true; S.progress = 0;
      b.textContent = '断开'; b.classList.add('btn-primary');
      $('#firmware').textContent = '固件版本：Grbl（' + path + '）';
      setStatus(`已连接 ${path} @ ${baudRate}`, 'ok');
      draw();
      await serialCmd('?');
    } catch (e) { setStatus('打开失败：' + e.message, 'err'); }
  }

  async function jog(dir) {
    const d = parseFloat($('#jogSel').value) || 5;
    const axis = dir[0].toUpperCase();
    const sign = dir[1] === '+' ? '' : '-';
    if (S.connected) {
      const ok = await serialCmd(`$J=G91 G21 ${axis}${sign}${d} F2500`);
      if (ok) setStatus(`点动 ${dir.toUpperCase()} ${d}mm`);
    }
    if (dir === 'x+') S.pos.x += d;
    if (dir === 'x-') S.pos.x = Math.max(0, S.pos.x - d);
    if (dir === 'y+') S.pos.y += d;
    if (dir === 'y-') S.pos.y = Math.max(0, S.pos.y - d);
    draw();
  }

'''
s = s[:start] + new_serial + s[end:]

# 8) write / pause / stop
start = s.index('  /* 书写动画 */')
end = s.index('  function escapeHtml(s) {')
new_write = '''  /* 书写（串口优先；未连接时退化为本地演示动画） */
  let writeTimer = null;
  async function startWrite() {
    if (S.writing) return;
    if (!S.paths.length) { setStatus('没有可书写的路径，请先“更新”', 'err'); return; }
    S.paused = false;
    if (S.connected) {
      try {
        const st = await post('/api/serial/job', { gcode: buildGcode() });
        S.writing = true; S.progress = 0;
        $('#progressBar').style.width = '0%';
        setStatus(`已发送 ${st.job ? st.job.total : 0} 行，开始书写…`, 'ok');
      } catch (e) { setStatus('串口写入失败：' + e.message, 'err'); }
      return;
    }
    S.writing = true; S.progress = 0; S.elapsed = 0;
    setStatus('书写中…（未连接串口，演示）', 'ok');
    const total = Math.max(2000, S.eta * 20);
    const t0 = performance.now();
    writeTimer = setInterval(() => {
      if (S.paused) return;
      S.elapsed = (performance.now() - t0) / 1000;
      S.progress = Math.min(100, (performance.now() - t0) / total * 100);
      $('#progressBar').style.width = S.progress + '%';
      $('#elapsed').textContent = fmtTime(S.elapsed);
      draw();
      if (S.progress >= 100) {
        clearInterval(writeTimer); writeTimer = null;
        S.writing = false;
        setStatus('书写完成', 'ok');
      }
    }, 60);
  }

  async function togglePause() {
    if (S.connected) {
      if (!S.writing) return;
      S.paused = !S.paused;
      await serialRaw(S.paused ? '!' : '~');
      setStatus(S.paused ? '已暂停' : '继续书写', S.paused ? '' : 'ok');
      return;
    }
    if (!S.writing) return;
    S.paused = !S.paused;
    setStatus(S.paused ? '已暂停' : '继续书写', S.paused ? '' : 'ok');
  }

  async function stopWrite() {
    if (S.connected) {
      try { await post('/api/serial/jobstop', {}); } catch (e) { /* ignore */ }
      await serialRaw(String.fromCharCode(24));
    }
    clearInterval(writeTimer); writeTimer = null;
    S.writing = false; S.paused = false; S.progress = 0;
    $('#progressBar').style.width = '0%';
    draw();
    setStatus('已终止');
  }

'''
s = s[:start] + new_write + s[end:]

open(p, 'w', encoding='utf-8').write(s)
print('app.js patched, length', len(s))
