// End-to-end test for the MCP stdio wrapper against the running original app + agent.
import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const child = spawn(process.execPath, [join(here, 'mcp-server.mjs')], { stdio: ['pipe', 'pipe', 'inherit'] });

let buf = '';
const pending = new Map();
const events = [];
child.stdout.on('data', (d) => {
  buf += d.toString('utf8');
  let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i);
    buf = buf.slice(i + 1);
    if (!line.trim()) continue;
    const msg = JSON.parse(line); // throws if the wrapper emits malformed JSON
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    } else {
      events.push(msg);
    }
  }
});

const req = (id, method, params) =>
  new Promise((resolve) => {
    pending.set(id, resolve);
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });

const call = async (id, name, args = {}) => {
  const msg = await req(id, 'tools/call', { name, arguments: args });
  if (msg.error) throw new Error(name + ': ' + JSON.stringify(msg.error));
  return msg.result;
};

const results = [];
const ok = (name, detail) => { results.push(['PASS', name, detail]); };

const init = await req(1, 'initialize', {});
ok('initialize', init.result.protocolVersion + ' ' + init.result.serverInfo.name);

const list = await req(2, 'tools/list', {});
ok('tools/list', list.result.tools.map((t) => t.name).join(','));

const state0 = JSON.parse((await call(3, 'app_state')).content[0].text);
ok('app_state', `booted=${state0.booted} moduleIndex=${state0.moduleIndex} modules=${state0.modules.length}`);

const mods = JSON.parse((await call(4, 'app_modules')).content[0].text);
ok('app_modules', mods.join('|'));

const sel = JSON.parse((await call(5, 'app_select_module', { name: '文字' })).content[0].text);
const state1 = JSON.parse((await call(6, 'app_state')).content[0].text);
ok('app_select_module(name=文字)', JSON.stringify(sel) + ' -> moduleIndex=' + state1.moduleIndex);

const clk = JSON.parse((await call(51, 'app_click', { text: '确定' })).content[0].text);
ok('app_click(text=确定)', JSON.stringify(clk));

const shot = await call(7, 'app_screenshot');
const img = (shot.content || []).find((c) => c.type === 'image');
if (!img) throw new Error('app_screenshot returned no image');
const png = Buffer.from(img.data, 'base64');
const out = createWriteStream(join(here, '..', 'shot_mcp.png'));
out.end(png);
await new Promise((r) => out.on('finish', r));
ok('app_screenshot', `${img.mimeType} ${png.length} bytes -> shot_mcp.png`);

const back = JSON.parse((await call(8, 'app_select_module', { index: 0 })).content[0].text);
const state2 = JSON.parse((await call(9, 'app_state')).content[0].text);
ok('app_select_module(index=0)', JSON.stringify(back) + ' -> moduleIndex=' + state2.moduleIndex);

console.log(results.map((r) => r.join('  ')).join('\n'));
console.log('notifications:', events.length);
child.kill();
