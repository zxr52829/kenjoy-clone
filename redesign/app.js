/* 奎享雕刻 · 重制版 —— 界面与交互（原生 JS，无依赖） */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const ICN = n => `assets/icons/${n}.png`;

  /* ---------------- 状态 ---------------- */
  const S = {
    module: 'note',
    zoom: 1,
    rotation: 0,
    paths: [],          // [[ [x,y], ... ], ...]  单位：mm
    page: { w: 210, h: 297 },
    file: null,
    image: null,
    connected: false,
    penDown: false,
    writing: false,
    paused: false,
    progress: 0,
    elapsed: 0,
    eta: 0,
    pos: { x: 0, y: 0 },
    jobs: [],
    copies: 1,
    text: '奎享雕刻\n简约而不简单',
    params: {},
  };

  const MODULES = [
    { id: 'note', name: '笔记', icon: 'note.png' },
    { id: 'word', name: '文字', icon: 'word.png' },
    { id: 'excel', name: '表格', icon: 'excel.png' },
    { id: 'grid', name: '格子', icon: 'grid.png' },
    { id: 'squiggle', name: '波浪图', icon: 'wave.png' },
    { id: 'thinning', name: '单线字', icon: 'single.png' },
    { id: 'edge', name: '边缘图', icon: 'edge.png' },
    { id: 'lines', name: '实心图', icon: 'full.png' },
    { id: 'svg', name: 'SVG矢量图', icon: 'svg.png' },
    { id: 'dxf', name: 'CAD图纸', icon: 'cad.png' },
  ];

  /* ---------------- 各模块参数定义 ---------------- */
  const PARAM_DEFS = {
    note: [
      { type: 'grid2', fields: [
        { label: '页面宽mm', key: 'tfWidth', value: 210 },
        { label: '页面高mm', key: 'tfHeight', value: 297 },
        { label: '左边距mm', key: 'tfLeftGap', value: 31.8 },
        { label: '右边距mm', key: 'tfRightGap', value: 31.8 },
        { label: '上边距mm', key: 'tfTopGap', value: 25.4 },
        { label: '下边距mm', key: 'tfBottomGap', value: 25.4 },
        { label: '行数', key: 'tfLines', value: 50 },
        { label: '字间隔mm', key: 'tfWordGap', value: 1 },
        { label: '字体大小h%', key: 'tfFontSize', value: 95 },
      ] },
      { type: 'buttons', items: [
        { label: '字体', act: 'font' }, { label: '编辑内容', act: 'editText' },
      ] },
      { type: 'pager' },
    ],
    word: [
      { type: 'select', label: '大小', key: 'size', options: [100, 90, 80, 70, 60, 50, 10], value: 100 },
      { type: 'select', label: '字间隔', key: 'gap', options: [0, 0.5, 1, 1.5, 2, 3, 4, 5, 6], value: 1 },
      { type: 'radios', label: '对齐', key: 'align', options: ['左对齐', '居中对齐', '右对齐', '分散对齐'], value: '居中对齐' },
      { type: 'grid2', fields: [
        { label: '缩进 文本之前', key: 'before', value: 0 },
        { label: '缩进 文本之后', key: 'after', value: 0 },
      ] },
      { type: 'select', label: '插入', key: 'insert', options: ['文字', '换行符', '分页符', '制表符', '空格'], value: '文字' },
      { type: 'buttons', items: [{ label: '编辑内容', act: 'editText' }, { label: '格式', act: 'format' }] },
      { type: 'pager' },
    ],
    excel: [
      { type: 'select', label: '模板', key: 'tpl', options: ['模板', 'A4纸', 'A5纸', '16开', '32开'], value: '模板' },
      { type: 'buttons', items: [
        { label: '新建', act: 'toast:新建模板' }, { label: '打开', act: 'openFile' },
        { label: '保存', act: 'toast:已保存' }, { label: '另存为', act: 'toast:已另存' },
      ] },
      { type: 'radios', label: '纸张', key: 'orient', options: ['纵向', '横向'], value: '纵向' },
      { type: 'buttons', items: [{ label: '自定义设置页面尺寸', act: 'toast:页面尺寸' }, { label: '翻转', act: 'toast:已翻转' }] },
      { type: 'buttons', items: [{ label: '文字', act: 'editText' }, { label: '表格', act: 'toast:添加表格' }] },
      { type: 'slider', label: '背景透明度：', key: 'alpha', min: 0, max: 100, value: 40 },
    ],
    grid: [
      { type: 'select', label: '模板', key: 'tpl', options: ['默认'], value: '默认' },
      { type: 'buttons', items: [{ label: '保存模板', act: 'toast:模板已保存' }, { label: '删除模板', act: 'toast:模板已删除' }] },
      { type: 'grid2', fields: [
        { label: '书写区域宽（mm）', key: 'cw', value: 157 },
        { label: '书写区域高（mm）', key: 'ch', value: 215 },
        { label: '格子行数', key: 'rows', value: 20 },
        { label: '格子列数', key: 'cols', value: 20 },
        { label: '行间隔（mm）', key: 'rowsGap', value: 2.9 },
        { label: '列间隔（mm）', key: 'colsGap', value: 0 },
        { label: '字体大小h%', key: 'fsize', value: 100 },
      ] },
      { type: 'buttons', items: [{ label: '字体', act: 'font' }, { label: '编辑内容', act: 'editText' }] },
      { type: 'pager' },
    ],
    squiggle: [
      { type: 'num', label: '每毫米行数：', key: 'linesPreMM', value: 2 },
      { type: 'slider', label: '弯曲强度：', key: 'ymult', min: 0, max: 100, value: 30 },
      { type: 'slider', label: '水平细节：', key: 'xstep', min: 0, max: 100, value: 95 },
      { type: 'slider', label: '平滑：', key: 'smooth', min: 0, max: 100, value: 50 },
      { type: 'slider', label: '最大亮度：', key: 'maxB', min: 0, max: 255, value: 100 },
      { type: 'slider', label: '最小亮度：', key: 'minB', min: 0, max: 255, value: 0 },
      { type: 'buttons', items: [{ label: '重置为默认值', act: 'resetParams' }] },
    ],
    thinning: [
      { type: 'slider', label: '平滑路径：', key: 'smooth', min: 0, max: 20, value: 5 },
      { type: 'slider', label: '简化路径：', key: 'optimize', min: 0, max: 1000, value: 1 },
      { type: 'slider', label: '灰度阈值：', key: 'threshold', min: 0, max: 250, value: 30 },
    ],
    edge: [
      { type: 'check', label: '细化（单线字也可以用此方法）', key: 'thin', value: false },
      { type: 'slider', label: '阈值：', key: 'threshold', min: 0, max: 255, value: 128 },
      { type: 'slider', label: '去除杂点', key: 'noise', min: 0, max: 100, value: 0 },
    ],
    lines: [
      { type: 'num', label: '每毫米行数：', key: 'linesPreMM', value: 2 },
      { type: 'slider', label: '灰度阈值：', key: 'threshold', min: 0, max: 255, value: 128 },
      { type: 'radios', label: '扫描方式：', key: 'scan', options: ['横向扫描', '竖向扫描'], value: '横向扫描' },
      { type: 'slider', label: '工具大小', key: 'toolsize', min: 0, max: 20, value: 4 },
    ],
    svg: [
      { type: 'slider', label: '简化路径：', key: 'simplify', min: 0, max: 100, value: 0 },
      { type: 'select', label: '文件编码类型：', key: 'encoding', options: ['UTF-8', 'GBK'], value: 'UTF-8' },
    ],
    dxf: [
      { type: 'buttons', items: [{ label: '打开 CAD 图纸', act: 'openFile' }] },
    ],
  };

  /* ---------------- 初始化 ---------------- */
  function init() {
    buildMenus();
    buildModuleList();
    bindStaticButtons();
    renderParams();
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    setStatus('未连接');
    draw();
    loadPorts();
    setInterval(pollSerial, 400);
  }

  /* ---------------- 菜单 ---------------- */
  const MENUS = [
    { label: '文件', icon: 'file.png', items: [
      { label: '打开', icon: 'open.png', act: 'openFile' },
      { label: '保存', icon: 'machine.png', act: 'save' },
      { label: '导出……', icon: 'machine.png', act: 'exportMenu' },
      { sep: true },
      { label: '导出软件设置', icon: 'export.png', act: 'toast:导出设置' },
      { label: '导入软件设置', icon: 'import.png', act: 'toast:导入设置' },
    ] },
    { label: '设置', icon: 'settings.png', items: [
      { label: '软件设置', icon: 'exportSet.png', act: 'dlgSettings' },
      { label: '机器设置', icon: 'machine_set.png', act: 'dlgMachine' },
      { label: '字体管理', icon: 'download.png', act: 'dlgFonts' },
      { label: '字符设置', icon: 'fonts_setting.png', act: 'dlgChar' },
      { label: '坐标系', icon: 'coordinate.png', act: 'dlgAxes' },
    ] },
    { label: '窗口', icon: 'window.png', items: [
      { label: '命令', icon: 'command.png', act: 'dlgCommand' },
      { label: '显示高级界面', icon: 'command.png', act: 'dlgAdvanced' },
      { label: '隐藏为托盘', icon: 'tray.png', act: 'toast:已隐藏到托盘' },
    ] },
    { label: '计划任务', icon: 'task.png', items: [
      { label: '执行完成后休眠机器', icon: 'sleep.png', chk: true, key: 'autoSleep' },
      { label: '执行完成后关闭电脑', icon: 'shutdown.png', chk: true, key: 'autoShutdown' },
    ] },
    { label: '工具', icon: 'tool.png', items: [
      { label: '步进参数计算工具', icon: 'lead.png', act: 'dlgCalc' },
    ] },
    { label: '帮助', icon: 'help.png', items: [
      { label: '奎享官网', icon: 'support.png', act: 'toast:http://kvenjoy.com' },
      { label: '关于', icon: 'about.png', act: 'dlgAbout' },
    ] },
  ];

  function buildMenus() {
    const bar = $('#menubar');
    for (const m of MENUS) {
      const wrap = document.createElement('div');
      wrap.className = 'menu-item';
      const btn = document.createElement('button');
      btn.className = 'menu-btn';
      btn.innerHTML = `<img src="${ICN(m.icon)}">${m.label}`;
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const open = wrap.classList.contains('open');
        $$('.menu-item.open').forEach(x => x.classList.remove('open'));
        if (!open) wrap.classList.add('open');
      });
      const drop = document.createElement('div');
      drop.className = 'menu-drop';
      for (const it of m.items) {
        if (it.sep) { const s = document.createElement('div'); s.className = 'sep'; drop.appendChild(s); continue; }
        const b = document.createElement('button');
        b.innerHTML = (it.icon ? `<img src="${ICN(it.icon)}">` : '') + it.label;
        if (it.chk) b.classList.add('chk');
        b.addEventListener('click', e => {
          e.stopPropagation();
          wrap.classList.remove('open');
          if (it.chk) { b.classList.toggle('on'); return; }
          handleAction(it.act);
        });
        drop.appendChild(b);
      }
      wrap.appendChild(btn);
      wrap.appendChild(drop);
      bar.appendChild(wrap);
    }
    document.addEventListener('click', () => $$('.menu-item.open').forEach(x => x.classList.remove('open')));
  }

  /* ---------------- 模块列表 ---------------- */
  function buildModuleList() {
    const list = $('#moduleList');
    for (const m of MODULES) {
      const el = document.createElement('div');
      el.className = 'module-item' + (m.id === S.module ? ' active' : '');
      el.dataset.id = m.id;
      el.innerHTML = `<img src="${ICN(m.icon)}"><span>${m.name}</span>`;
      el.addEventListener('click', () => {
        S.module = m.id;
        $$('.module-item').forEach(x => x.classList.toggle('active', x.dataset.id === m.id));
        renderParams();
      });
      list.appendChild(el);
    }
  }

  /* ---------------- 参数面板 ---------------- */
  function getParam(key, def) {
    const p = S.params[S.module] || (S.params[S.module] = {});
    return key in p ? p[key] : def;
  }
  function setParam(key, v) {
    (S.params[S.module] || (S.params[S.module] = {}))[key] = v;
  }

  function fieldInput(f) {
    const wrap = document.createElement('div');
    wrap.className = 'field';
    const lab = document.createElement('label');
    lab.textContent = f.label;
    const inp = document.createElement('input');
    inp.className = 'inp';
    inp.type = 'number';
    inp.value = getParam(f.key, f.value);
    inp.addEventListener('change', () => setParam(f.key, parseFloat(inp.value) || 0));
    wrap.appendChild(lab); wrap.appendChild(inp);
    return wrap;
  }

  function renderParams() {
    const host = $('#params');
    const title = $('#paramsTitle');
    host.innerHTML = '';
    const mod = MODULES.find(m => m.id === S.module);
    title.textContent = mod.name + ' 参数';
    const defs = PARAM_DEFS[S.module] || [];
    for (const d of defs) {
      let node;
      if (d.type === 'grid2') {
        node = document.createElement('div');
        node.className = 'field-row';
        for (const f of d.fields) node.appendChild(fieldInput(f));
      } else if (d.type === 'select') {
        node = document.createElement('div');
        node.className = 'field';
        const lab = document.createElement('label'); lab.textContent = d.label;
        const sel = document.createElement('select'); sel.className = 'inp';
        for (const o of d.options) {
          const opt = document.createElement('option'); opt.textContent = o; sel.appendChild(opt);
        }
        sel.value = getParam(d.key, d.value);
        sel.addEventListener('change', () => setParam(d.key, sel.value));
        node.appendChild(lab); node.appendChild(sel);
      } else if (d.type === 'num') {
        node = document.createElement('div'); node.className = 'field';
        const lab = document.createElement('label'); lab.textContent = d.label;
        const inp = document.createElement('input'); inp.className = 'inp'; inp.type = 'number'; inp.value = getParam(d.key, d.value);
        inp.addEventListener('change', () => setParam(d.key, parseFloat(inp.value) || 0));
        node.appendChild(lab); node.appendChild(inp);
      } else if (d.type === 'slider') {
        node = document.createElement('div'); node.className = 'field';
        const lab = document.createElement('label'); lab.textContent = d.label;
        const row = document.createElement('div'); row.className = 'slider-row';
        const rng = document.createElement('input'); rng.type = 'range';
        rng.min = d.min; rng.max = d.max; rng.value = getParam(d.key, d.value);
        const val = document.createElement('span'); val.className = 'val';
        val.textContent = rng.value;
        rng.addEventListener('input', () => { val.textContent = rng.value; setParam(d.key, parseFloat(rng.value)); draw(); });
        row.appendChild(rng); row.appendChild(val);
        node.appendChild(lab); node.appendChild(row);
      } else if (d.type === 'check') {
        node = document.createElement('label'); node.className = 'chk-row';
        const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = getParam(d.key, d.value);
        cb.addEventListener('change', () => setParam(d.key, cb.checked));
        node.appendChild(cb); node.appendChild(document.createTextNode(d.label));
      } else if (d.type === 'radios') {
        node = document.createElement('div'); node.className = 'field';
        const lab = document.createElement('label'); lab.textContent = d.label;
        const row = document.createElement('div'); row.className = 'radios';
        row.dataset.key = d.key;
        for (const o of d.options) {
          const l = document.createElement('label');
          const r = document.createElement('input'); r.type = 'radio'; r.name = 'r_' + d.key;
          r.value = o; r.checked = getParam(d.key, d.value) === o;
          r.addEventListener('change', () => setParam(d.key, o));
          l.appendChild(r); l.appendChild(document.createTextNode(o));
          row.appendChild(l);
        }
        node.appendChild(lab); node.appendChild(row);
      } else if (d.type === 'buttons') {
        node = document.createElement('div'); node.className = 'inline-btns';
        for (const it of d.items) {
          const b = document.createElement('button');
          b.className = 'btn mini'; b.textContent = it.label;
          b.addEventListener('click', () => handleAction(it.act));
          node.appendChild(b);
        }
      } else if (d.type === 'pager') {
        node = document.createElement('div'); node.className = 'pager';
        node.innerHTML = `<button class="btn mini">上一页</button><input class="inp" value="1"><span>/1</span><button class="btn mini">下一页</button>`;
      }
      if (node) host.appendChild(node);
    }
  }

  /* ---------------- 画布 ---------------- */
  const canvas = $('#canvas');
  const ctx = canvas.getContext('2d');
  let dpr = window.devicePixelRatio || 1;

  function resizeCanvas() {
    dpr = window.devicePixelRatio || 1;
    const r = canvas.parentElement.getBoundingClientRect();
    canvas.width = Math.round(r.width * dpr);
    canvas.height = Math.round(r.height * dpr);
    draw();
  }

  function viewTransform() {
    const W = canvas.width / dpr, H = canvas.height / dpr;
    const pad = 40;
    const pw = S.page.w, ph = S.page.h;
    const base = Math.min((W - pad * 2) / pw, (H - pad * 2) / ph) * S.zoom;
    const ox = (W - pw * base) / 2;
    const oy = (H - ph * base) / 2;
    return { base, ox, oy, W, H, pw, ph };
  }
  const toPx = (mm, t) => [t.ox + mm.x * t.base, t.oy + mm.y * t.base];

  function draw() {
    const W = canvas.width / dpr, H = canvas.height / dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const t = viewTransform();
    // 页面阴影
    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, .18)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = '#fff';
    ctx.fillRect(t.ox, t.oy, t.pw * t.base, t.ph * t.base);
    ctx.restore();

    // 页面边框
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    ctx.strokeRect(t.ox, t.oy, t.pw * t.base, t.ph * t.base);

    // 网格（10mm）
    ctx.save();
    ctx.beginPath();
    ctx.rect(t.ox, t.oy, t.pw * t.base, t.ph * t.base);
    ctx.clip();
    ctx.strokeStyle = '#eef1f5';
    ctx.lineWidth = 1;
    for (let x = 10; x < t.pw; x += 10) {
      const px = t.ox + x * t.base;
      ctx.beginPath(); ctx.moveTo(px, t.oy); ctx.lineTo(px, t.oy + t.ph * t.base); ctx.stroke();
    }
    for (let y = 10; y < t.ph; y += 10) {
      const py = t.oy + y * t.base;
      ctx.beginPath(); ctx.moveTo(t.ox, py); ctx.lineTo(t.ox + t.pw * t.base, py); ctx.stroke();
    }
    ctx.restore();

    // 路径
    if (S.paths.length) {
      const shown = S.writing ? Math.floor(S.paths.length * S.progress / 100) : S.paths.length;
      ctx.save();
      ctx.beginPath();
      ctx.rect(t.ox, t.oy, t.pw * t.base, t.ph * t.base);
      ctx.clip();
      ctx.strokeStyle = '#2563eb';
      ctx.lineWidth = Math.max(1, 0.22 * t.base);
      ctx.lineCap = 'round';
      for (let i = 0; i < shown; i++) {
        const pl = S.paths[i];
        if (!pl.length) continue;
        ctx.beginPath();
        const p0 = toPx(pl[0], t);
        ctx.moveTo(p0[0], p0[1]);
        for (let k = 1; k < pl.length; k++) {
          const p = toPx(pl[k], t);
          ctx.lineTo(p[0], p[1]);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    // 机器位置标记
    if (S.connected) {
      const p = toPx({ x: S.pos.x, y: S.pos.y }, t);
      ctx.beginPath();
      ctx.arc(p[0], p[1], 4, 0, Math.PI * 2);
      ctx.fillStyle = S.penDown ? '#ef4444' : '#f59e0b';
      ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
    }

    // 旋转角标
    ctx.fillStyle = '#64748b';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(`旋转 ${S.rotation}° · 缩放 ${S.zoom}× · ${t.pw}×${t.ph} mm`, 12, H - 12);
  }

  /* ---------------- 路径生成（把位图描成横线笔画） ---------------- */
  function imageToPaths(img, mode) {
    const W = 900, H = Math.round(W * img.height / img.width);
    const off = document.createElement('canvas');
    off.width = W; off.height = H;
    const c = off.getContext('2d', { willReadFrequently: true });
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    c.drawImage(img, 0, 0, W, H);
    const d = c.getImageData(0, 0, W, H).data;
    const gray = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) gray[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];

    // 阈值化（边缘图用 Sobel）
    let mask = new Uint8Array(W * H);
    if (mode === 'edge') {
      const th = getParam('threshold', 128);
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        const i = y * W + x;
        const gx = -gray[i - W - 1] - 2 * gray[i - 1] - gray[i + W - 1] + gray[i - W + 1] + 2 * gray[i + 1] + gray[i + W + 1];
        const gy = -gray[i - W - 1] - 2 * gray[i - W] - gray[i - W + 1] + gray[i + W - 1] + 2 * gray[i + W] + gray[i + W + 1];
        mask[i] = Math.hypot(gx, gy) > th * 4 ? 1 : 0;
      }
    } else {
      const th = mode === 'squiggle' ? getParam('minB', 0) + 120 : getParam('threshold', 30);
      for (let i = 0; i < W * H; i++) mask[i] = gray[i] < th ? 1 : 0;
    }

    const paths = [];
    const step = mode === 'squiggle' ? 4 : 2;
    for (let y = 0; y < H; y += step) {
      let runStart = -1;
      for (let x = 0; x <= W; x++) {
        const on = x < W && mask[y * W + x];
        if (on && runStart < 0) runStart = x;
        if (!on && runStart >= 0) {
          if (x - runStart >= 2) {
            const y0 = y + (mode === 'squiggle' ? Math.sin(x * 0.05 + y * 0.2) * (getParam('ymult', 30) / 30) : 0);
            paths.push([[runStart, y0], [x, y0]]);
          }
          runStart = -1;
        }
      }
    }
    // 归一到 mm（按页面适配）
    const sx = S.page.w / W, sy = S.page.h / H;
    return paths.map(pl => pl.map(p => ({ x: p[0] * sx, y: p[1] * sy })));
  }

  function textToPaths(text) {
    const W = 900, H = 1200;
    const off = document.createElement('canvas');
    off.width = W; off.height = H;
    const c = off.getContext('2d', { willReadFrequently: true });
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#000';
    const size = 60 * (getParam('size', 95) / 100);
    c.font = `${size}px "Microsoft YaHei", "SimSun", sans-serif`;
    c.textBaseline = 'top';
    const pad = 60;
    let y = pad;
    for (const line of String(text).split('\n')) {
      c.fillText(line, pad, y);
      y += size * 1.5;
      if (y > H - pad) break;
    }
    const img = new Image();
    img.src = off.toDataURL();
    return new Promise(res => {
      img.onload = () => res(imageToPaths(img, 'text'));
    });
  }

  function samplePaths() {
    // 供 SVG/DXF 与初始状态使用的示例
    const p = [];
    const m = 40;
    p.push([{ x: m, y: m }, { x: S.page.w - m, y: m }, { x: S.page.w - m, y: S.page.h - m }, { x: m, y: S.page.h - m }, { x: m, y: m }]);
    return p;
  }

  async function process() {
    const mod = S.module;
    try {
      if (mod === 'note' || mod === 'word' || mod === 'grid' || mod === 'excel') {
        S.paths = await textToPaths(S.text);
      } else if (S.image) {
        S.paths = imageToPaths(S.image, mod);
      } else {
        S.paths = samplePaths();
      }
      S.progress = 0;
      updateStats();
      draw();
      setStatus(`已生成 ${S.paths.length} 条路径`, 'ok');
    } catch (e) {
      console.error(e);
      setStatus('处理失败：' + e.message, 'err');
    }
  }

  function updateStats() {
    let len = 0;
    for (const pl of S.paths) for (let i = 1; i < pl.length; i++) len += Math.hypot(pl[i].x - pl[i - 1].x, pl[i].y - pl[i - 1].y);
    const feed = 1500; // mm/min
    S.eta = Math.round(len / feed * 60);
    $('#eta').textContent = fmtTime(S.eta);
  }

  const fmtTime = s => {
    s = Math.max(0, Math.round(s));
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  };

  function setStatus(text, cls) {
    const el = $('#status');
    el.textContent = 'Status: ' + text;
    el.className = 'status' + (cls ? ' ' + cls : '');
  }

  /* ---------------- 动作 ---------------- */
  function handleAction(act) {
    if (!act) return;
    if (act.startsWith('toast:')) { setStatus(act.slice(6)); return; }
    switch (act) {
      case 'openFile': openFile(); break;
      case 'editText': dlgText(); break;
      case 'font': dlgFonts(); break;
      case 'format': dlgChar(); break;
      case 'save': exportGcode(); break;
      case 'exportMenu': exportGcode(); break;
      case 'resetParams': S.params[S.module] = {}; renderParams(); break;
      case 'dlgSettings': dlgSettings(); break;
      case 'dlgMachine': dlgMachine(); break;
      case 'dlgFonts': dlgFonts(); break;
      case 'dlgChar': dlgChar(); break;
      case 'dlgAxes': dlgAxes(); break;
      case 'dlgCommand': dlgCommand(); break;
      case 'dlgAdvanced': dlgAdvanced(); break;
      case 'dlgCalc': dlgCalc(); break;
      case 'dlgAbout': dlgAbout(); break;
    }
  }

  /* ---------------- 文件 ---------------- */
  let fileInput = null;
  function openFile() {
    if (!fileInput) {
      fileInput = document.createElement('input');
      fileInput.type = 'file';
      fileInput.accept = 'image/*,.svg,.dxf,.pdf';
      fileInput.style.display = 'none';
      document.body.appendChild(fileInput);
      fileInput.addEventListener('change', onFile);
    }
    fileInput.value = '';
    fileInput.click();
  }
  function onFile() {
    const f = fileInput.files && fileInput.files[0];
    if (!f) return;
    S.file = f;
    $('#fileLabel').textContent = '已打开文件：' + f.name;
    $('#canvasHint').textContent = f.name;
    if (/\.(png|jpe?g|gif|bmp|webp)$/i.test(f.name)) {
      const img = new Image();
      img.onload = () => { S.image = img; process(); };
      img.src = URL.createObjectURL(f);
    } else {
      S.image = null;
      process();
    }
  }

  /* ---------------- 导出 G-code ---------------- */
  function buildGcode() {
    const lines = ['G21', 'G90', 'M3'];
    lines.push('G0 F1500');
    for (const pl of S.paths) {
      if (!pl.length) continue;
      lines.push(`G0 X${pl[0].x.toFixed(3)} Y${pl[0].y.toFixed(3)}`);
      for (let i = 1; i < pl.length; i++) lines.push(`G1 X${pl[i].x.toFixed(3)} Y${pl[i].y.toFixed(3)}`);
    }
    lines.push('M5', 'M2');
    return lines.join('\n');
  }

  function exportGcode() {
    if (!S.paths.length) { setStatus('没有可导出的路径', 'err'); return; }
    const blob = new Blob([buildGcode()], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = (S.file ? S.file.name.replace(/\.[^.]+$/, '') : 'draw') + '.gcode';
    a.click();
    setStatus('已导出 ' + a.download, 'ok');
  }

  /* ---------------- 模态 ---------------- */
  function openModal(title, html, after) {
    $('#modalTitle').textContent = title;
    $('#modalBody').innerHTML = html;
    $('#modalMask').hidden = false;
    if (after) after($('#modalBody'));
  }
  function closeModal() { $('#modalMask').hidden = true; }
  $('#modalClose')?.addEventListener('click', closeModal);
  $('#modalMask')?.addEventListener('click', e => { if (e.target.id === 'modalMask') closeModal(); });

  function dlgText() {
    const html = `<div class="field"><label>编辑内容</label><textarea id="textArea">${escapeHtml(S.text)}</textarea></div>
      <div class="inline-btns"><button class="btn btn-primary" id="textOk">确定</button></div>`;
    openModal('编辑内容', html, body => {
      $('#textOk', body).addEventListener('click', () => {
        S.text = $('#textArea', body).value;
        closeModal();
        process();
      });
    });
  }

  function dlgSettings() {
    const html = `
      <h4>分辨率</h4>
      <div class="radios"><label><input type="radio" name="dpi" checked>系统分辨率</label>
      <label><input type="radio" name="dpi">自定义分辨率（像素/英寸）</label></div>
      <h4>速度</h4>
      <div class="radios"><label><input type="radio" name="q" checked>高质量（慢）</label>
      <label><input type="radio" name="q">中等质量（中）</label><label><input type="radio" name="q">低质量（快）</label></div>
      <div class="grid2c">
        <div class="field"><label>绘图速度（毫米/分钟）：</label><select class="inp"><option>100</option><option>500</option><option>1000</option><option>2000</option><option selected>4000</option><option>8000</option></select></div>
        <div class="field"><label>移动速度（毫米/分钟）：</label><select class="inp"><option>1000</option><option>2000</option><option>3000</option><option selected>4000</option><option>5000</option></select></div>
        <div class="field"><label>落笔后暂停时间（秒）：</label><select class="inp"><option>0</option><option>0.1</option><option>0.2</option><option>0.5</option><option>1.0</option></select></div>
        <div class="field"><label>抬笔后暂停时间（秒）：</label><select class="inp"><option>0</option><option>0.1</option><option>0.2</option><option>0.5</option><option>1.0</option></select></div>
      </div>
      <h4>内容微调</h4>
      <div class="grid3"><div class="field"><label>横向偏移</label><input class="inp" value="0"></div>
      <div class="field"><label>纵向偏移</label><input class="inp" value="0"></div>
      <div class="field"><label>旋转角度</label><input class="inp" value="0"></div></div>
      <h4>其他</h4>
      <div class="grid2c">
        <div class="field"><label>图片限制像素：</label><input class="inp" value="4000"></div>
        <div class="field"><label>刀具大小（毫米）：</label><input class="inp" value="0.3"></div>
        <div class="field"><label>表格自动对齐精细度：</label><input class="inp" value="60"></div>
      </div>
      <div class="radios" style="margin-top:8px">
        <label><input type="checkbox">单步模式</label><label><input type="checkbox" checked>自动设置原点</label>
        <label><input type="checkbox" checked>自动连接</label><label><input type="checkbox" checked>写字完成弹出提示</label>
      </div>`;
    openModal('软件设置', html);
  }

  function dlgMachine() {
    const html = `<h4>Grbl 机器设置</h4>
      <div class="grid2c">
        <div class="field"><label>笔控类型</label><select class="inp"><option>Stepper</option><option>Servo</option></select></div>
        <div class="field"><label>落笔位置 zOn（mm）</label><input class="inp" value="4"></div>
        <div class="field"><label>抬笔位置 zOff（mm）</label><input class="inp" value="0"></div>
        <div class="field"><label>抬笔速度 zSpeed</label><input class="inp" value="10000"></div>
        <div class="field"><label>激光功率 laserS</label><input class="inp" value="1000"></div>
      </div>`;
    openModal('机器设置', html);
  }

  function dlgFonts() {
    const list = ['blood8真迹_kvenjoy_blood8.gfont', 'blood8真迹2_kvenjoy_blood8.gfont', 'blood8真迹3_kvenjoy_blood8.gfont',
      'blood8真迹5_kvenjoy_blood8.gfont', 'zhangzj的字体.gfont', 'zy01.gfont', '方正兰亭超细黑体_kvenjoy_奎享科技.gfont',
      '熊仔.gfont', '符号大全.gfont', '签名.gfont', '黄生冈.gfont', '如果梦万国库_kvenjoy_如果梦.gfont'];
    const html = `<h4>已安装字体（gcodeFonts）</h4><div class="joblist">` +
      list.map(n => `<div class="job"><span>${n}</span><span class="muted">可用</span></div>`).join('') + `</div>`;
    openModal('字体管理', html);
  }

  function dlgChar() {
    const html = `<h4>字符设置</h4>
      <div class="grid2c">
        <div class="field"><label>字符</label><input class="inp" value="，,.。"></div>
        <div class="field"><label>宽度增加</label><input class="inp" value="0.0"></div>
        <div class="field"><label>行距增加</label><input class="inp" value="0.0"></div>
        <div class="field"><label>字间距增加</label><input class="inp" value="1.0"></div>
      </div>`;
    openModal('字符设置', html);
  }

  function dlgAxes() {
    const html = `<h4>坐标系设置</h4>
      <div class="radios"><label><input type="checkbox">对调 X/Y 轴</label><label><input type="checkbox">反转 X 轴</label><label><input type="checkbox">反转 Y 轴</label></div>
      <div class="field" style="margin-top:8px"><label>坐标系位置</label>
        <select class="inp"><option>0 左上</option><option>1 右上</option><option>2 左下</option><option>3 右下</option></select></div>`;
    openModal('坐标系设置', html);
  }

  function dlgCommand() {
    const html = `<div class="field"><label>发送命令</label><input class="inp" placeholder="例如 $H、G28、G10 L20 P1 X0 Y0"></div>
      <div class="inline-btns"><button class="btn btn-primary" id="cmdSend">发送</button></div>
      <div class="joblist" id="cmdLog" style="margin-top:8px"></div>`;
    openModal('命令', html, body => {
      $('#cmdSend', body).addEventListener('click', () => {
        const v = $('.inp', body).value.trim();
        if (!v) return;
        const log = $('#cmdLog', body);
        log.insertAdjacentHTML('beforeend', `<div class="job"><span>&gt; ${escapeHtml(v)}</span><span class="muted">ok</span></div>`);
      });
    });
  }

  function dlgAdvanced() {
    openModal('高级功能', '<div class="field"><label>高级界面选项</label><div class="radios"><label><input type="checkbox">启用专家模式</label><label><input type="checkbox">显示调试信息</label></div></div>');
  }

  function dlgCalc() {
    openModal('步进参数计算工具', `<div class="grid2c">
      <div class="field"><label>步距角（度）</label><input class="inp" value="1.8"></div>
      <div class="field"><label>细分数</label><input class="inp" value="16"></div>
      <div class="field"><label>丝杆导程（mm）</label><input class="inp" value="2"></div>
      <div class="field"><label>结果（步/毫米）</label><input class="inp" value="160"></div></div>`);
  }

  function dlgAbout() {
    openModal('关于本软件', `
      <div style="display:flex;gap:14px;align-items:center;margin-bottom:10px">
        <img src="assets/icons/icon_kvenjoy_128.png" width="64" height="64" alt="">
        <div><div style="font-size:16px;font-weight:600">奎享雕刻 · 重制版</div>
        <div class="muted" style="color:#6b7280;font-size:12px;margin-top:4px">界面重构原型 · 功能结构沿用原软件</div></div>
      </div>
      <div class="muted" style="font-size:12px;color:#6b7280">原版：V1.7.8 (77) · 机器类型：Grbl</div>`);
  }

  /* ---------------- 静态按钮 ---------------- */
  function bindStaticButtons() {
    $('#btnUpdate').addEventListener('click', process);
    $('#btnPdf').addEventListener('click', () => setStatus('PDF 页面：当前文件未打开', 'err'));

    // 连接
    $('#btnRefresh').addEventListener('click', loadPorts);
    $('#btnConnect').addEventListener('click', toggleConnect);

    // 控制
    $$('[data-jog]').forEach(b => b.addEventListener('click', () => jog(b.dataset.jog)));
    $('#btnHome').addEventListener('click', () => { S.pos = { x: 0, y: 0 }; draw(); serialCmd('G0 X0 Y0'); setStatus('前往原点'); });
    $('#btnPenUp').addEventListener('click', () => { S.penDown = false; draw(); serialCmd('M3 S1000'); setStatus('抬笔'); });
    $('#btnPenDown').addEventListener('click', () => { S.penDown = true; draw(); serialCmd('M3 S0'); setStatus('落笔'); });
    $('#btnMotorOff').addEventListener('click', () => { serialCmd('M5'); setStatus('电机已关闭'); });
    $('#btnSetZero').addEventListener('click', () => { serialCmd('G10 L20 P1 X0 Y0'); setStatus('已设置原点'); });
    $('#btnMechHome').addEventListener('click', () => { serialCmd('$H'); setStatus('回到机械原点'); });
    $('#btnClearAlarm').addEventListener('click', () => { serialCmd('$X'); setStatus('警报已解除'); });
    $('#btnReset').addEventListener('click', () => { serialRaw(String.fromCharCode(24)); setStatus('已复位'); });

    // 书写
    $('#btnOpen').addEventListener('click', openFile);
    $('#btnClear').addEventListener('click', () => { S.paths = []; draw(); setStatus('已清除'); });
    $('#btnPreview').addEventListener('click', () => { S.progress = 0; draw(); });
    $('#btnCopies').addEventListener('click', () => {
      S.copies = Math.max(1, parseInt($('#copies').value, 10) || 1);
      S.jobs.push({ name: S.file ? S.file.name : '当前路径', copies: S.copies });
      renderJobs();
    });
    $('#btnClearList').addEventListener('click', () => { S.jobs = []; renderJobs(); });
    $('#btnPageCur').addEventListener('click', () => setStatus('当前页面'));
    $('#btnPageAll').addEventListener('click', () => setStatus('全部页面'));
    $('#btnPageRange').addEventListener('click', () => setStatus('范围页面'));
    $('#btnLocal').addEventListener('click', () => setStatus('本地磁盘'));
    $('#btnWrite').addEventListener('click', startWrite);
    $('#btnPause').addEventListener('click', togglePause);
    $('#btnStop').addEventListener('click', stopWrite);

    // 底部
    $('#btnRot90').addEventListener('click', () => { S.rotation = (S.rotation + 90) % 360; draw(); });
    $('#btnRot180').addEventListener('click', () => { S.rotation = (S.rotation + 180) % 360; draw(); });
    $('#zoomSel').addEventListener('change', () => { S.zoom = parseFloat($('#zoomSel').value) || 1; draw(); });

    // 画布拖拽平移（简单缩放）
    let dragging = false;
    canvas.addEventListener('mousedown', () => { dragging = true; canvas.classList.add('dragging'); });
    window.addEventListener('mouseup', () => { dragging = false; canvas.classList.remove('dragging'); });
    window.addEventListener('mousemove', e => {
      if (!dragging) return;
      // 只做位置跟随（简版：拖动改变机器位置显示）
      const rect = canvas.getBoundingClientRect();
      const t = viewTransform();
      S.pos.x = Math.round((e.clientX - rect.left - t.ox) / t.base * 10) / 10;
      S.pos.y = Math.round((e.clientY - rect.top - t.oy) / t.base * 10) / 10;
      draw();
    });
    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      S.zoom = Math.min(4, Math.max(0.05, S.zoom * (e.deltaY < 0 ? 1.1 : 0.9)));
      $('#zoomSel').value = '';
      draw();
    }, { passive: false });
  }

  /* ---------------- 真实串口（经本地服务 /api/serial/*，页面需从 http://127.0.0.1:7411 打开） ---------------- */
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
          const m = /^Grbl[^\d]*([0-9.]+)/i.exec(l.text);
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

  function renderJobs() {
    const el = $('#jobList');
    el.innerHTML = S.jobs.map(j => `<div class="job"><span>${escapeHtml(j.name)} ×${j.copies}</span><span class="muted">待写</span></div>`).join('');
  }

  /* 书写（串口优先；未连接时退化为本地演示动画） */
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

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  document.addEventListener('DOMContentLoaded', init);
})();
