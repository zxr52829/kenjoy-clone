// 奎享雕刻（原版）MCP 服务 —— 通过 Java agent 的 HTTP 控制面驱动原程序
// 用法： node mcp-server.mjs      （stdio，JSON-RPC 2.0 换行分隔）
// 需要原程序以 -javaagent:kenjoy-agent.jar 启动（见同目录 run-original-with-mcp.cmd）
import readline from 'node:readline';

const API = process.env.KENJOY_AGENT_URL || 'http://127.0.0.1:7412';
const PROTOCOL = '2024-11-05';
const SERVER = { name: 'kenjoy-original-mcp', version: '0.1.0' };

const TOOLS = [
  { name: 'app_state', description: '取原版界面状态：标题、窗口大小、当前模块、全部模块、当前文件', inputSchema: { type: 'object', properties: {} } },
  { name: 'app_modules', description: '列出全部模块（笔记/文字/表格/格子/波浪图/单线字/边缘图/实心图/SVG矢量图/CAD图纸）', inputSchema: { type: 'object', properties: {} } },
  { name: 'app_select_module', description: '切换左侧模块（按序号或名称）', inputSchema: { type: 'object', properties: { index: { type: 'number' }, name: { type: 'string' } } } },
  { name: 'app_process', description: '点「更新」，对当前文件/内容执行处理（等同界面“更新”按钮）', inputSchema: { type: 'object', properties: {} } },
  { name: 'app_click', description: '按按钮文字点击界面上的按钮（如「连接」「抬笔」「落笔」「字体」「编辑内容」等）', inputSchema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] } },
  { name: 'app_menu', description: '按文字点击菜单项（如「软件设置」「机器设置」「字体管理」「字符设置」「坐标系」「命令」「关于」）', inputSchema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] } },
  { name: 'app_open', description: '在当前模块打开一个本地文件（图片/SVG/DXF/PDF 等）并触发处理', inputSchema: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] } },
  { name: 'app_sliders', description: '列出当前模块的滑块及当前值/范围（如边缘图的 sliderThreshold、sliderNoise）', inputSchema: { type: 'object', properties: {} } },
  { name: 'app_set_slider', description: '设置当前模块某个滑块的值（不自动处理，需再调 app_process）', inputSchema: { type: 'object', properties: { field: { type: 'string' }, value: { type: 'number' } }, required: ['field', 'value'] } },
  { name: 'app_gcode', description: '用当前模块的 Gcode 生成器生成 G 代码；给 path 则写到该文件', inputSchema: { type: 'object', properties: { path: { type: 'string' } } } },
  { name: 'app_resize', description: '调整原版主窗口大小（w/h）', inputSchema: { type: 'object', properties: { w: { type: 'number' }, h: { type: 'number' } }, required: ['w', 'h'] } },
  { name: 'app_screenshot', description: '截取原程序主窗口 PNG（返回图片）', inputSchema: { type: 'object', properties: {} } },
];

function reply(id, result) { process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\n'); }
function error(id, code, message) { process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } }) + '\n'); }

async function api(p) {
  let r;
  try { r = await fetch(API + p); } catch (e) { throw new Error('连不上 agent ' + API + '（原程序是否用 -javaagent 启动？）'); }
  const t = await r.text();
  if (r.status >= 400) throw new Error(t || ('HTTP ' + r.status));
  return t;
}

async function callTool(name, a) {
  switch (name) {
    case 'app_state': {
      const j = JSON.parse(await api('/state'));
      return { content: [{ type: 'text', text: JSON.stringify(j) }] };
    }
    case 'app_modules': {
      const j = JSON.parse(await api('/state'));
      return { content: [{ type: 'text', text: JSON.stringify(j.modules || []) }] };
    }
    case 'app_select_module': {
      const q = a.index !== undefined ? ('index=' + encodeURIComponent(a.index)) : ('name=' + encodeURIComponent(a.name || ''));
      return { content: [{ type: 'text', text: await api('/action?act=selectModule&' + q) }] };
    }
    case 'app_process':
      return { content: [{ type: 'text', text: await api('/action?act=process') }] };
    case 'app_click':
      return { content: [{ type: 'text', text: await api('/action?act=click&text=' + encodeURIComponent(a.text || '')) }] };
    case 'app_menu':
      return { content: [{ type: 'text', text: await api('/action?act=menu&text=' + encodeURIComponent(a.text || '')) }] };
    case 'app_open':
      return { content: [{ type: 'text', text: await api('/action?act=open&path=' + encodeURIComponent(a.path || '')) }] };
    case 'app_sliders':
      return { content: [{ type: 'text', text: await api('/action?act=getsliders') }] };
    case 'app_set_slider':
      return { content: [{ type: 'text', text: await api('/action?act=slider&field=' + encodeURIComponent(a.field || '') + '&value=' + encodeURIComponent(a.value ?? '')) }] };
    case 'app_gcode':
      return { content: [{ type: 'text', text: await api('/action?act=gcode' + (a.path ? '&path=' + encodeURIComponent(a.path) : '')) }] };
    case 'app_resize':
      return { content: [{ type: 'text', text: await api('/action?act=resize&w=' + encodeURIComponent(a.w ?? '') + '&h=' + encodeURIComponent(a.h ?? '')) }] };
    case 'app_screenshot': {
      const r = await fetch(API + '/screenshot');
      if (!r.ok) throw new Error('screenshot ' + r.status);
      const b = Buffer.from(await r.arrayBuffer());
      return { content: [{ type: 'image', data: b.toString('base64'), mimeType: 'image/png' }] };
    }
    default:
      throw new Error('unknown tool: ' + name);
  }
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
        const r = await callTool(msg.params && msg.params.name, (msg.params && msg.params.arguments) || {});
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
