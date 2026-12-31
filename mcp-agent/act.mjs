// 直接调 agent HTTP 控制面的小工具：node act.mjs state | shot <png> | module <index|name> | process | open <path> | click <text> | menu <text>
import { writeFileSync } from 'node:fs';

const API = process.env.KENJOY_AGENT_URL || 'http://127.0.0.1:7412';
const [cmd, ...rest] = process.argv.slice(2);

async function get(p) {
  const r = await fetch(API + p);
  if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + (await r.text()));
  return r;
}

let out;
switch (cmd) {
  case 'state': out = await (await get('/state')).text(); break;
  case 'shot': {
    const b = Buffer.from(await (await get('/screenshot')).arrayBuffer());
    writeFileSync(rest[0] || 'shot.png', b);
    out = JSON.stringify({ ok: true, path: rest[0] || 'shot.png', bytes: b.length });
    break;
  }
  case 'module':
    out = await (await get('/action?act=selectModule&' + (/^\d+$/.test(rest[0]) ? 'index=' + rest[0] : 'name=' + encodeURIComponent(rest[0])))).text();
    break;
  case 'process': out = await (await get('/action?act=process')).text(); break;
  case 'open': out = await (await get('/action?act=open&path=' + encodeURIComponent(rest[0]))).text(); break;
  case 'click': out = await (await get('/action?act=click&text=' + encodeURIComponent(rest.join(' ')))).text(); break;
  case 'menu': out = await (await get('/action?act=menu&text=' + encodeURIComponent(rest.join(' ')))).text(); break;
  case 'getsliders': out = await (await get('/action?act=getsliders')).text(); break;
  case 'resize': out = await (await get('/action?act=resize&w=' + rest[0] + '&h=' + rest[1])).text(); break;
  case 'slider': out = await (await get('/action?act=slider&field=' + encodeURIComponent(rest[0]) + '&value=' + rest[1])).text(); break;
  case 'gcode': out = await (await get('/action?act=gcode&path=' + encodeURIComponent(rest[0] || ''))).text(); break;
  default: out = 'usage: node act.mjs state|shot|module|process|open|click|menu ...'; break;
}
console.log(out);
