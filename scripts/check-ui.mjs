/**
 * 用 CDP 驱动无头 Chromium 验证真实页面行为。
 * 用法: node scripts/check-ui.mjs <baseUrl>
 */
import { setTimeout as sleep } from 'node:timers/promises';
import { writeFile } from 'node:fs/promises';

const base = process.argv[2] ?? 'http://localhost:4188';
const list = await (await fetch('http://localhost:9222/json/list')).json();
const page = list.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);

let nextId = 0;
const pending = new Map();
const events = [];
ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
  } else if (msg.method) {
    events.push(msg);
  }
});
await new Promise((r) => ws.addEventListener('open', r, { once: true }));

function send(method, params = {}) {
  const id = ++nextId;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

const evaluate = async (expr, awaitPromise = true) => {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'eval error');
  return r.result.value;
};

await send('Page.enable');
await send('Runtime.enable');
await send('Log.enable');
await send('Console.enable');
// 预览服务器重启后 index.html 会引用新的 hash 文件名；禁用缓存，
// 避免浏览器拿旧 bundle 让检查结果失真
await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });

async function goto(url, waitMs = 1200) {
  await send('Page.navigate', { url });
  await sleep(waitMs);
}
async function shot(name) {
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  await writeFile(`/tmp/ui-${name}.png`, Buffer.from(data, 'base64'));
}

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  → ' + detail : ''}`);
};

// ---- 1. 首页
await goto(`${base}/#/`);
const home = await evaluate(`(() => ({
  cards: document.querySelectorAll('.chapter-card').length,
  glossary: document.querySelectorAll('.glossary-card').length,
  glossaryName: document.querySelector('.glossary-name')?.textContent,
  h1: document.querySelector('h1')?.textContent.trim().slice(0,'30'),
  errors: window.__errors ?? null,
}))()`);
check('首页章节卡片齐全', home.cards === 10, `cards=${home.cards}`);
check('首页术语速查渲染完整', home.glossary >= 15, `glossary=${home.glossary}`);
await shot('home');

// ---- 2. 章节页：顶部栏标题应识别带连字符的章节
await goto(`${base}/#/ch/wxapkg-format`);
const chapter = await evaluate(`(() => {
  const title = document.querySelector('.topbar-title')?.textContent ?? '';
  const outlineLinks = [...document.querySelectorAll('.outline-list a')].map(a => a.getAttribute('href'));
  const h2Ids = [...document.querySelectorAll('.prose h2')].map(h => h.id);
  return { title, outlineCount: outlineLinks.length, h2Ids, outlineTags: outlineLinks };
})()`);
check(
  '顶部栏识别带连字符章节',
  chapter.title.includes('wxapkg 包格式详解'),
  `title=${chapter.title.trim()}`
);
check('右侧大纲渲染', chapter.outlineCount >= 5, `count=${chapter.outlineCount}`);
check(
  '大纲 href 与正文 h2 id 一致',
  chapter.outlineTags.every((h) => chapter.h2Ids.includes(h.replace(/^#/, ''))),
  `missing=${chapter.outlineTags.filter((h) => !chapter.h2Ids.includes(h.replace(/^#/, ''))).join(',')}`
);
await shot('chapter');

// ---- 3. 深链：跳到某一小节
await goto(`${base}/#/ch/find-signature#%E4%B8%89%E6%9D%BF%E6%96%A7`, 2000);
const deep = await evaluate(`(() => {
  const target = document.getElementById('三板斧');
  if (!target) return { found: false };
  const r = target.getBoundingClientRect();
  return { found: true, top: Math.round(r.top), scrollY: Math.round(scrollY) };
})()`);
check(
  '深链定位到指定小节',
  deep.found && deep.top >= 0 && deep.top < 160,
  JSON.stringify(deep)
);

// 点击右侧大纲应把当前小节写进 URL（可分享/可回退）
const beforeHash = await evaluate(`location.hash`);
await evaluate(`document.querySelector('.outline-list li:nth-child(2) a').click()`);
await sleep(700);
const afterHash = await evaluate(`location.hash`);
check(
  '点击大纲更新 URL 到当前小节',
  afterHash !== beforeHash && /#\/ch\/find-signature#/.test(afterHash),
  `${beforeHash} → ${afterHash}`
);

// ---- 4. 搜索：多关键词 AND + 结果面板
await goto(`${base}/#/`);
await evaluate(`(() => {
  const input = document.querySelector('.topbar .search-input');
  input.focus();
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(input, 'x-sign');
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
})()`);
await sleep(400);
const search = await evaluate(`(() => ({
  hits: document.querySelectorAll('.search-hit').length,
  first: document.querySelector('.search-hit')?.textContent?.replace(/\\s+/g,' ').slice(0,80),
  marks: document.querySelectorAll('.search-hit-snippet mark').length,
  foot: document.querySelector('.search-foot')?.textContent,
}))()`);
check('搜索出结果', search.hits > 0, `hits=${search.hits}`);
check('命中词高亮', search.marks > 0, `marks=${search.marks}`);
check('结果含章名与小节', /·/.test(search.first ?? '') && /§/.test(search.first ?? ''), search.first);
await shot('search');

// 桌面端章节页双栏（大纲在右侧）：先恢复到桌面宽度
await send('Emulation.setDeviceMetricsOverride', {
  width: 1440,
  height: 900,
  deviceScaleFactor: 1,
  mobile: false,
});
await goto(`${base}/#/ch/replay`, 1200);
const desktop = await evaluate(`(() => {
  const grid = document.querySelector('.chapter-grid');
  const side = document.querySelector('.chapter-side');
  const style = getComputedStyle(side);
  return {
    sideVisible: style.display !== 'none',
    gridColumns: getComputedStyle(grid).gridTemplateColumns,
    sideSticky: style.position,
  };
})()`);
check(
  '桌面端右侧大纲可见且吸顶',
  desktop.sideVisible && desktop.sideSticky === 'sticky',
  JSON.stringify(desktop)
);
await shot('chapter-desktop');

// 多关键词 AND
await evaluate(`(() => {
  const input = document.querySelector('.topbar .search-input');
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(input, 'PBKDF2 SHA1'); input.dispatchEvent(new Event('input', { bubbles: true }));
})()`);
await sleep(400);
const and = await evaluate(`document.querySelectorAll('.search-hit').length`);
check('多关键词 AND 搜索', and > 0, `hits=${and}`);

// 空结果提示（先聚焦，模拟真实用户的输入焦点）
await evaluate(`(() => {
  const input = document.querySelector('.topbar .search-input');
  input.focus();
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(input, 'wxapkg 量子纠缠'); input.dispatchEvent(new Event('input', { bubbles: true }));
})()`);
await sleep(300);
const empty = await evaluate(`document.querySelector('.search-empty')?.textContent ?? ''`);
check('无结果提示', empty.includes('没有找到'), empty.trim().slice(0, 40));

// 用户点了别处：用 CDP 真实鼠标点击正文（脚本调用 .blur() 不会触发 React 的失焦处理）
const clickPoint = await evaluate(`(() => {
  const r = document.querySelector('.prose h2').getBoundingClientRect();
  return { x: Math.round(r.left + 4), y: Math.round(r.top + 4) };
})()`);
await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...clickPoint, button: 'left', clickCount: 1 });
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...clickPoint, button: 'left', clickCount: 1 });
await sleep(300);
const dismissed = await evaluate(`!document.querySelector('.search-results')`);
check('离开搜索框后下拉收起', dismissed);

// 点击搜索结果本身仍应能跳转
await evaluate(`(() => {
  const input = document.querySelector('.topbar .search-input');
  input.focus();
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(input, 'PBKDF2'); input.dispatchEvent(new Event('input', { bubbles: true }));
})()`);
await sleep(400);
const beforePath = await evaluate(`location.hash`);
await evaluate(`document.querySelector('.search-hit').click()`);
await sleep(700);
const afterPath = await evaluate(`location.hash`);
check('点击搜索结果可跳转', afterPath !== beforePath && afterPath.startsWith('#/ch/'), `${beforePath} → ${afterPath}`);

// ---- 5. 移动端宽度：抽屉可关闭、搜索 Enter 可跳转并关抽屉
await send('Emulation.setDeviceMetricsOverride', {
  width: 390,
  height: 844,
  deviceScaleFactor: 2,
  mobile: true,
});
await goto(`${base}/#/ch/intro`);
await evaluate(`document.querySelector('.mobile-nav-btn').click()`);
await sleep(300);
const drawer = await evaluate(`(() => {
  const bar = document.querySelector('.mobile-drawer .sidebar');
  if (!bar) return { open: false };
  const style = getComputedStyle(bar);
  return { open: true, position: style.position, zIndex: style.zIndex, width: style.width };
})()`);
check('移动端抽屉打开且盖住侧栏', drawer.open && drawer.position === 'fixed' && Number(drawer.zIndex) > 20, JSON.stringify(drawer));
await shot('drawer');
await evaluate(`document.querySelector('.mobile-drawer').click()`);
await sleep(300);
const closed = await evaluate(`!document.querySelector('.mobile-drawer')`);
check('点击遮罩关闭抽屉', closed);

// ---- 6. 窄屏下的章节页：大纲折叠
await goto(`${base}/#/ch/intro`);
const mobileOutline = await evaluate(`(() => {
  const d = document.querySelector('.outline-mobile');
  return { exists: !!d, display: d ? getComputedStyle(d).display : null,
           topbarPosition: getComputedStyle(document.querySelector('.topbar')).position };
})()`);
check('窄屏显示折叠大纲', mobileOutline.exists && mobileOutline.display !== 'none', JSON.stringify(mobileOutline));
check('窄屏顶部栏不吸顶', mobileOutline.topbarPosition === 'relative', mobileOutline.topbarPosition);

// ---- 7. 新演示：诊断实验台与分包目录树
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
await goto(`${base}/#/ch/locate-and-decrypt`, 1400);
const diagnose = await evaluate(`(() => {
  const cases = document.querySelectorAll('.diagnose-case').length;
  const body = document.querySelector('.diagnose-main')?.textContent ?? '';
  return { cases, hasVerdict: body.includes('结论') };
})()`);
check('诊断实验台渲染 6 个案例', diagnose.cases === 6, JSON.stringify(diagnose));

// 点「错误 AppID」：不报错但解不出合法包
await evaluate(`document.querySelectorAll('.diagnose-case')[5].click()`);
await sleep(900);
const wrongKey = await evaluate(`document.querySelector('.diagnose-main')?.textContent ?? ''`);
check(
  '错误 AppID 案例给出「不像 wxapkg」的判断',
  wrongKey.includes('看起来像 wxapkg：否'),
  wrongKey.slice(0, 60)
);

// 正确 AppID：解密后应能还原出可解析的包（这条曾经因为填充位处理错误而失败）
await evaluate(`document.querySelectorAll('.diagnose-case')[4].click()`);
await sleep(900);
const rightKey = await evaluate(`document.querySelector('.diagnose-main')?.textContent ?? ''`);
check(
  '正确 AppID 解密后可解析',
  rightKey.includes('解析：成功') && rightKey.includes('看起来像 wxapkg：是'),
  rightKey.slice(0, 80)
);

// 切回完好包
await evaluate(`document.querySelectorAll('.diagnose-case')[0].click()`);
await sleep(500);
const okCase = await evaluate(`document.querySelector('.diagnose-main')?.textContent ?? ''`);
check('完好包案例解析成功', okCase.includes('解析：成功'), okCase.slice(0, 60));

await goto(`${base}/#/ch/unpack-and-beautify`, 1400);
const tree = await evaluate(`(() => ({
  rows: document.querySelectorAll('.tree-row').length,
  tags: document.querySelectorAll('.tree-tag').length,
  first: [...document.querySelectorAll('.tree-row')].slice(0,3).map(r => r.textContent.trim().slice(0,20)),
}))()`);
check('目录树含分包文件并打标记', tree.tags >= 1 && tree.rows >= 19, `rows=${tree.rows} tags=${tree.tags} first=${JSON.stringify(tree.first)}`);

await goto(`${base}/#/ch/troubleshooting`, 1400);
const appx = await evaluate(`(() => {
  const tables = document.querySelectorAll('.prose table').length;
  const headings = document.querySelectorAll('.prose h2').length;
  const prevNext = document.querySelector('.chapter-nav')?.textContent ?? '';
  return { tables, headings, prevNext: prevNext.replace(/\s+/g,' ').slice(0,60) };
})()`);
check('附录章节渲染（表格与大纲）', appx.tables >= 3 && appx.headings >= 5, JSON.stringify(appx));
check('附录接在正文末尾', appx.prevNext.includes('边界'), appx.prevNext);

// ---- 8. 控制台错误收集：只看最后一次导航之后的事件，避免历史噪声干扰
const recent = events;
const errs = recent.filter(
  (e) =>
    e.method === 'Runtime.exceptionThrown' ||
    (e.method === 'Log.entryAdded' && e.params.entry.level === 'error'),
);
check('无运行时错误', errs.length === 0, errs.slice(0, 2).map((e) => JSON.stringify(e.params).slice(0, 120)).join(' | '));

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
await writeFile('/tmp/ui-results.json', JSON.stringify(results, null, 2));
ws.close();
process.exit(failed.length === 0 ? 0 : 1);
