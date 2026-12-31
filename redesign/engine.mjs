// 奎享雕刻 · 重制版 —— 无头引擎（与界面共用同一份状态模型，供 MCP / CLI / HTTP API 使用）
// 纯 Node，无第三方依赖。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const STATE_FILE = process.env.KENJOY_STATE || path.join(HERE, 'state.json');

export const MODULES = [
  { id: 'note', name: '笔记', icon: 'note.png' },
  { id: 'word', name: '文字', icon: 'word.png' },
  { id: 'excel', name: '表格', icon: 'excel.png' },
  { id: 'grid', name: '格子', icon: 'grid.png' },
  { id: 'squiggle', name: '波浪图', icon: 'wave.png' },
  { id: 'thinning', name: '单线字', icon: 'single.png' },
  { id: 'edge', name: '边缘图', icon: 'edge.png' },
  { id: 'lines', name: '实心图', icon: 'line.png' },
  { id: 'svg', name: 'SVG矢量图', icon: 'svg.png' },
  { id: 'dxf', name: 'CAD图纸', icon: 'cad.png' },
];

// 参数模式（键与界面端一致；默认值取自原软件配置）
export const PARAM_SCHEMA = {
  note: { tfWidth: 210, tfHeight: 297, tfLeftGap: 31.8, tfRightGap: 31.8, tfTopGap: 25.4, tfBottomGap: 25.4, tfLines: 50, tfWordGap: 1, tfFontSize: 95 },
  word: { size: 100, gap: 1, align: '居中对齐', before: 0, after: 0, insert: '文字' },
  excel: { tpl: '模板', orient: '纵向', alpha: 40 },
  grid: { tpl: '默认', cw: 157, ch: 215, rows: 20, cols: 20, rowsGap: 2.9, colsGap: 0, fsize: 100 },
  squiggle: { linesPreMM: 2, ymult: 30, xstep: 95, smooth: 50, maxB: 100, minB: 0 },
  thinning: { smooth: 5, optimize: 1, threshold: 30 },
  edge: { thin: false, threshold: 128, noise: 0 },
  lines: { linesPreMM: 2, threshold: 128, scan: '横向扫描', toolsize: 4 },
  svg: { simplify: 0, encoding: 'UTF-8' },
  dxf: {},
};

export function defaultState() {
  const params = {};
  for (const m of MODULES) params[m.id] = { ...(PARAM_SCHEMA[m.id] || {}) };
  return {
    version: 1,
    module: 'note',
    params,
    text: '奎享雕刻\n简约而不简单',
    page: { w: 210, h: 297 },
    zoom: 1,
    rotation: 0,
    file: null,
    paths: [],
    eta: 0,
    machine: { connected: false, penDown: false, pos: { x: 0, y: 0 }, jobs: [] },
  };
}

export function loadState() {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const s = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
      const d = defaultState();
      return { ...d, ...s, params: { ...d.params, ...(s.params || {}) }, machine: { ...d.machine, ...(s.machine || {}) } };
    }
  } catch (e) { /* 损坏则回到默认 */ }
  return defaultState();
}

export function saveState(s) {
  fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2), 'utf8');
}

/* ---------------- 动作 ---------------- */
export function useModule(s, id) {
  if (!MODULES.some(m => m.id === id)) throw new Error('unknown module: ' + id);
  s.module = id;
  return s;
}

export function setParam(s, key, value) {
  (s.params[s.module] || (s.params[s.module] = {}))[key] = value;
  return s;
}

export function setText(s, text) { s.text = String(text); return s; }

export function setPage(s, w, h) { s.page = { w: Number(w) || s.page.w, h: Number(h) || s.page.h }; return s; }

// 线性化文本：无头端生成“行带”占位路径（界面端“更新”才做光栅笔画）
export function runProcess(s) {
  const mod = s.module;
  const p = s.params[mod] || {};
  const W = s.page.w, H = s.page.h;
  const paths = [];
  if (mod === 'note' || mod === 'word' || mod === 'excel' || mod === 'grid') {
    const lines = String(s.text).split('\n');
    const n = Math.max(1, Math.min(Number(p.tfLines) || 50, 200));
    const top = mod === 'note' ? (p.tfTopGap ?? 25.4) : 20;
    const left = mod === 'note' ? (p.tfLeftGap ?? 31.8) : 20;
    const right = W - (mod === 'note' ? (p.tfRightGap ?? 31.8) : 20);
    const step = (H - top - (mod === 'note' ? (p.tfBottomGap ?? 25.4) : 20)) / Math.max(1, n);
    for (let i = 0; i < n; i++) {
      const y = top + i * step + step * 0.5;
      const line = lines[i % lines.length] || '';
      const seg = Math.max(1, line.length);
      for (let k = 0; k < seg; k++) {
        const x0 = left + (right - left) * (k / seg);
        const x1 = x0 + (right - left) / seg * 0.8;
        paths.push([{ x: x0, y }, { x: x1, y }]);
      }
    }
  } else {
    // 图像类 / 矢量类：无头端只给页面轮廓（界面端处理图像）
    const m = 10;
    paths.push([{ x: m, y: m }, { x: W - m, y: m }, { x: W - m, y: H - m }, { x: m, y: H - m }, { x: m, y: m }]);
  }
  s.paths = paths;
  let len = 0;
  for (const pl of paths) for (let i = 1; i < pl.length; i++) len += Math.hypot(pl[i].x - pl[i - 1].x, pl[i].y - pl[i - 1].y);
  s.eta = Math.round(len / 1500 * 60);
  return s;
}

export function gcode(s) {
  if (!s.paths || !s.paths.length) runProcess(s);
  const L = ['G21', 'G90', 'M3', 'G0 F1500'];
  for (const pl of s.paths) {
    if (!pl.length) continue;
    L.push(`G0 X${pl[0].x.toFixed(3)} Y${pl[0].y.toFixed(3)}`);
    for (let i = 1; i < pl.length; i++) L.push(`G1 X${pl[i].x.toFixed(3)} Y${pl[i].y.toFixed(3)}`);
  }
  L.push('M5', 'M2');
  return L.join('\n');
}

export function machineConnect(s, on = true) { s.machine.connected = !!on; return s; }
export function machinePen(s, down) { s.machine.penDown = !!down; return s; }
export function machineJog(s, dir, dist) {
  const d = Number(dist) || 5;
  const p = s.machine.pos;
  if (dir === 'x+') p.x += d; else if (dir === 'x-') p.x = Math.max(0, p.x - d);
  else if (dir === 'y+') p.y += d; else if (dir === 'y-') p.y = Math.max(0, p.y - d);
  else throw new Error('dir must be x+|x-|y+|y-');
  return s;
}

export function summary(s) {
  return { module: s.module, moduleName: (MODULES.find(m => m.id === s.module) || {}).name, params: s.params[s.module], page: s.page, paths: s.paths.length, eta: s.eta, machine: s.machine, file: s.file };
}
