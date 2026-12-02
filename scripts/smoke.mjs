// 无头浏览器交互冒烟测试：走 CDP，真点、真拖、真打字
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const PORT = Number(process.env.CDP_PORT || 9222);
const URL = process.argv[2] || 'http://127.0.0.1:4173/?demo=1';
const SHOTS = process.argv[3] || '.shots';

mkdirSync(SHOTS, { recursive: true });

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

async function findTarget() {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) return page;
    } catch {
      /* 浏览器还没起来 */
    }
    await sleep(250);
  }
  throw new Error('找不到可调试的页面');
}

const target = await findTarget();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve, { once: true });
  ws.addEventListener('error', reject, { once: true });
});

let seq = 0;
const pending = new Map();
ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(msg.error.message));
    else resolve(msg.result);
  }
});

const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });

async function evaluate(expression) {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}

async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`${SHOTS}/${name}.png`, Buffer.from(r.data, 'base64'));
}

const mouse = async (type, x, y, extra = {}) =>
  send('Input.dispatchMouseEvent', { type, x, y, button: 'left', ...extra });

async function click(x, y, clickCount = 1) {
  const buttons = clickCount > 0 ? 1 : 0;
  await mouse('mousePressed', x, y, { clickCount, buttons });
  await mouse('mouseReleased', x, y, { clickCount, buttons: 0 });
}

async function doubleClick(x, y) {
  await click(x, y, 1);
  await click(x, y, 2);
}

async function drag(x0, y0, x1, y1, steps = 6) {
  await mouse('mousePressed', x0, y0, { clickCount: 1, buttons: 1 });
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    await mouse('mouseMoved', x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, { buttons: 1 });
    await sleep(16);
  }
  await mouse('mouseReleased', x1, y1, { clickCount: 1, buttons: 0 });
}

async function key(keyName, code, vk, modifiers = 0) {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: keyName, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: keyName, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers });
}

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 960, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: URL });

// 等 React 渲染出第一个时间块
for (let i = 0; i < 80; i++) {
  const n = await evaluate('document.querySelectorAll(".block").length');
  if (n > 0) break;
  await sleep(100);
}
await sleep(400);

const initial = await evaluate(`({
  blocks: document.querySelectorAll('.block').length,
  cols: document.querySelectorAll('.day-col').length,
  heads: document.querySelectorAll('.head-cell').length,
  today: document.querySelectorAll('.day-col.today').length,
  nowLine: document.querySelectorAll('.now-line').length,
  axis: document.querySelectorAll('.axis-label').length,
  hint: !!document.querySelector('.pool'),
  overflowY: (() => { const el = document.querySelector('.grid-scroll'); return el.scrollHeight > el.clientHeight; })(),
})`);

check('周视图渲染 7 天', initial.cols === 7 && initial.heads === 7, JSON.stringify(initial));
check('时间块渲染', initial.blocks >= 20, `${initial.blocks} 块`);
check('今天高亮 + 当前时间线', initial.today === 1 && initial.nowLine === 1);
check('时间轴 24 个刻度', initial.axis === 24);
check('待办池渲染', initial.hint === true);
check('24 小时可滚动', initial.overflowY === true);

// ---- 双击打开编辑面板 ----
const rectOf = (text) =>
  evaluate(`(() => {
    const el = [...document.querySelectorAll('.block')].find(b => b.textContent.includes(${JSON.stringify(text)}));
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  })()`);

const target1 = await rectOf('产品方案撰写');
check('找到目标块', !!target1, JSON.stringify(target1));

// 防误触：单击块不该有任何反应
await click(target1.x, target1.y);
await sleep(250);
const afterSingle = await evaluate(`({
  panel: !!document.querySelector('.panel'),
  selected: document.querySelectorAll('.block.selected').length,
  blocks: document.querySelectorAll('.block').length,
})`);
check(
  '单击块无反应（无面板/无选中）',
  afterSingle.panel === false && afterSingle.selected === 0,
  JSON.stringify(afterSingle),
);

await doubleClick(target1.x, target1.y);
await sleep(250);

const panel1 = await evaluate(`(() => {
  const p = document.querySelector('.panel');
  if (!p) return null;
  const title = document.querySelector('.panel-title');
  return {
    title: title ? title.value : null,
    focused: document.activeElement === title,
    range: document.querySelector('.panel-range')?.textContent,
    color: document.querySelector('.panel-dot')?.className,
    swatches: document.querySelectorAll('.swatch').length,
    inside: (() => { const r = p.getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; })(),
  };
})()`);

check('双击打开编辑面板', !!panel1, JSON.stringify(panel1));
check('标题自动聚焦', !!panel1?.focused);
check('面板标题正确', panel1?.title === '产品方案撰写', panel1?.title);
check('面板不超出视口', panel1?.inside === true);
await shot('panel');

// ---- 改分类 -> 撤销 ----
const beforeColor = await evaluate(`document.querySelector('.panel-dot').className`);
await evaluate(`document.querySelectorAll('.swatch')[2].click()`);
await sleep(150);
const afterColor = await evaluate(`document.querySelector('.panel-dot').className`);
check('点击色板切换分类', afterColor !== beforeColor, `${beforeColor} -> ${afterColor}`);

await key('Escape', 'Escape', 27);
await sleep(150);
check('Esc 关闭面板', (await evaluate('!!document.querySelector(".panel")')) === false);

await key('z', 'KeyZ', 90, 2);
await sleep(200);
const undoColor = await evaluate(`(() => {
  const el = [...document.querySelectorAll('.block')].find(b => b.textContent.includes('产品方案撰写'));
  return el ? el.className : null;
})()`);
check('Ctrl+Z 撤销分类修改', undoColor?.includes('work') === true, undoColor);

// ---- 拖拽移动 ----
const before = await evaluate(`(() => {
  const el = [...document.querySelectorAll('.block')].find(b => b.textContent.includes('团队周会'));
  return { top: el.style.top, col: el.parentElement.dataset.date, x: el.getBoundingClientRect().left };
})()`);

const dragFrom = await rectOf('团队周会');
await drag(dragFrom.x, dragFrom.y, dragFrom.x + 230, dragFrom.y + 60);
await sleep(250);

const after = await evaluate(`(() => {
  const el = [...document.querySelectorAll('.block')].find(b => b.textContent.includes('团队周会'));
  return { top: el.style.top, col: el.parentElement.dataset.date };
})()`);

check('拖拽跨列移动日期', before.col !== after.col, `${before.col} -> ${after.col}`);
check('拖拽改变开始时间', before.top !== after.top, `${before.top} -> ${after.top}`);
await shot('dragged');

// ---- 空白处新建 + 原地输入 + 撤销 ----
const empty = await evaluate(`(() => {
  const col = document.querySelectorAll('.day-col')[6];
  const r = col.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + 44 * 20 + 6, date: col.dataset.date, top: 44 * 20 };
})()`);

const countBefore = await evaluate('document.querySelectorAll(".block").length');
await click(empty.x, empty.y);
await sleep(200);
check('单击空白不新建', (await evaluate('document.querySelectorAll(".block").length')) === countBefore);
check('单击空白不出输入框', (await evaluate('!!document.querySelector(".block-input")')) === false);

await doubleClick(empty.x, empty.y);
await sleep(250);
const inline = await evaluate(`(() => {
  const i = document.querySelector('.block-input');
  return i ? { focused: document.activeElement === i } : null;
})()`);
check('双击空白新建并进入原地输入', !!inline && inline.focused === true, JSON.stringify(inline));

await send('Input.insertText', { text: '晚间复盘' });
await key('Enter', 'Enter', 13);
await sleep(250);

const created = await evaluate(`({
  count: document.querySelectorAll('.block').length,
  has: [...document.querySelectorAll('.block')].some(b => b.textContent.includes('晚间复盘')),
  input: !!document.querySelector('.block-input'),
})`);
check('回车提交新任务', created.count === countBefore + 1 && created.has === true, JSON.stringify(created));

await key('z', 'KeyZ', 90, 2);
await sleep(200);
const undone = await evaluate(`document.querySelectorAll('.block').length`);
check('撤销新建', undone === countBefore, `${created.count} -> ${undone}`);

// ---- 改时长（拖下边） ----
const resizeFrom = await rectOf('项目交付');
const resizeRect = await evaluate(`(() => {
  const el = [...document.querySelectorAll('.block')].find(b => b.textContent.includes('项目交付'));
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.bottom - 2, h: r.height };
})()`);
await drag(resizeRect.x, resizeRect.y, resizeRect.x, resizeRect.y + 40);
await sleep(200);
const resized = await evaluate(`(() => {
  const el = [...document.querySelectorAll('.block')].find(b => b.textContent.includes('项目交付'));
  return el.getBoundingClientRect().height;
})()`);
check('拖下边改时长', resized > resizeRect.h, `${resizeRect.h} -> ${resized}`);

// ---- 日视图 ----
await evaluate(`document.querySelectorAll('.seg button')[1].click()`);
await sleep(400);
const dayView = await evaluate(`({
  cols: document.querySelectorAll('.day-col').length,
  side: !!document.querySelector('.day-side'),
  stats: document.querySelectorAll('.stat').length,
  bars: document.querySelectorAll('.bar-row').length,
})`);
check('日视图单列 + 侧栏', dayView.cols === 1 && dayView.side && dayView.stats === 3, JSON.stringify(dayView));
await shot('day');

// ---- 持久化（不带 demo，验证空状态 + 落盘）----
await send('Page.navigate', { url: 'http://127.0.0.1:4173/' });
for (let i = 0; i < 60; i++) {
  const n = await evaluate('document.querySelectorAll(".day-col").length');
  if (n > 0) break;
  await sleep(100);
}
await sleep(300);

check('空状态显示待办池提示', (await evaluate('!!document.querySelector(".pool-empty")')) === true);
check('空状态无时间块', (await evaluate('document.querySelectorAll(".block").length')) === 0);

const spot = await evaluate(`(() => {
  const col = document.querySelectorAll('.day-col')[2];
  const r = col.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + 28 * 20 + 6 };
})()`);
await doubleClick(spot.x, spot.y);
await sleep(250);
await send('Input.insertText', { text: '持久化测试' });
await key('Enter', 'Enter', 13);
await sleep(500);

const persisted = await evaluate(`(() => {
  try {
    const raw = localStorage.getItem('week-planner.v1');
    if (!raw) return null;
    const d = JSON.parse(raw);
    return { blocks: d.blocks.length, hasName: d.blocks.some(b => b.title === '持久化测试'), start: d.blocks[0]?.start, span: d.blocks[0]?.span };
  } catch { return 'ERR'; }
})()`);

check('数据写入 localStorage', !!persisted && persisted.hasName === true, JSON.stringify(persisted));
check('默认新建 1 小时（2 槽）', persisted?.span === 2, `span=${persisted?.span}`);
await shot('empty-created');

// ---- PWA ----
const manifestOk = await evaluate(`fetch('./manifest.webmanifest').then(r => r.ok)`);
check('manifest 可访问', manifestOk === true);

const swCount = await evaluate(`navigator.serviceWorker.getRegistrations().then(rs => rs.length)`);
check('service worker 已注册', swCount >= 1, `registrations=${swCount}`);

// ---- 导出备份 ----
const dlDir = resolve(SHOTS, 'dl');
rmSync(dlDir, { recursive: true, force: true });
mkdirSync(dlDir, { recursive: true });
await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dlDir, eventsEnabled: true });

// 同时截获 blob 内容，双保险
await evaluate(`(() => {
  window.__exported = null;
  const orig = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (this.download && this.download.endsWith('.json')) {
      window.__exportedName = this.download;
      fetch(this.href).then(r => r.text()).then(t => { window.__exported = t; });
      return;
    }
    return orig.apply(this, arguments);
  };
})()`);

await evaluate(`document.querySelector('.menu .icon-btn').click()`);
await sleep(200);
check('数据菜单可展开', (await evaluate('!!document.querySelector(".menu-pop")')) === true);
await shot('menu');

await evaluate(`[...document.querySelectorAll('.menu-item')].find(b => b.textContent.includes('导出')).click()`);
for (let i = 0; i < 30; i++) {
  if (await evaluate('!!window.__exported')) break;
  await sleep(100);
}

const exportedRaw = await evaluate('window.__exported');
const exportedName = await evaluate('window.__exportedName');
let exported = null;
try {
  exported = JSON.parse(exportedRaw);
} catch {
  /* ignore */
}

check('导出文件名带日期', /^week-planner-\d{4}-\d{2}-\d{2}\.json$/.test(exportedName || ''), exportedName);
check('导出 JSON 结构正确', exported?.format === 'week-planner' && exported?.version === 1);
check(
  '导出包含现有任务',
  exported?.blocks?.length === 1 && exported.blocks[0].title === '持久化测试',
  JSON.stringify(exported?.blocks?.map((b) => b.title)),
);

// 上面的拦截补丁会阻止真下载，重载后再导出一次，验证文件真的落盘
await send('Page.reload');
for (let i = 0; i < 60; i++) {
  if ((await evaluate('document.querySelectorAll(".block").length')) > 0) break;
  await sleep(100);
}
await sleep(300);
await evaluate(`document.querySelector('.menu .icon-btn').click()`);
await sleep(150);
await evaluate(`[...document.querySelectorAll('.menu-item')].find(b => b.textContent.includes('导出')).click()`);

let landed = [];
for (let i = 0; i < 40; i++) {
  landed = readdirSync(dlDir).filter((f) => f.endsWith('.json'));
  if (landed.length) break;
  await sleep(100);
}
check('浏览器真的落盘了文件', landed.length > 0, landed.join(','));

let landedData = null;
try {
  landedData = JSON.parse(readFileSync(resolve(dlDir, landed[0]), 'utf8'));
} catch {
  /* ignore */
}
check('落盘文件内容与界面一致', landedData?.blocks?.[0]?.title === '持久化测试', JSON.stringify(landedData?.blocks?.map((b) => b.title)));

// ---- 导入备份 ----
const weekDates = await evaluate(`[...document.querySelectorAll('.day-col')].map(c => c.dataset.date)`);
const importPath = resolve(SHOTS, 'import-test.json');
writeFileSync(
  importPath,
  JSON.stringify(
    {
      format: 'week-planner',
      version: 1,
      blocks: [
        { id: 'a1', date: weekDates[2], start: 20, span: 2, title: '导入的任务A', color: 'study' },
        { id: 'a2', date: weekDates[2], start: 28, span: 4, title: '导入的任务B', color: 'health', done: true },
        { id: 'bad', date: '不是日期', start: 3, span: 1, title: '坏数据' },
        { id: 'a1', date: weekDates[4], start: 10, span: 1, title: '重复 id 的任务', color: 'rest' },
      ],
    },
    null,
    2,
  ),
);

await send('DOM.enable');
const doc = await send('DOM.getDocument', { depth: -1 });
const inputNode = await send('DOM.querySelector', {
  nodeId: doc.root.nodeId,
  selector: 'input[type=file]',
});
await send('DOM.setFileInputFiles', { files: [importPath], nodeId: inputNode.nodeId });
await sleep(700);

const imported = await evaluate(`({
  count: document.querySelectorAll('.block').length,
  toast: document.querySelector('.toast')?.textContent ?? null,
  stored: (() => { try { return JSON.parse(localStorage.getItem('week-planner.v1')).blocks.length; } catch { return -1; } })(),
})`);
check('导入替换成功并跳过坏数据', imported.count === 3, JSON.stringify(imported));
check('导入结果写入本地存储', imported.stored === 3, String(imported.stored));
check('导入有文字提示', (imported.toast || '').includes('已导入'), imported.toast);
await shot('toast');

await key('z', 'KeyZ', 90, 2);
await sleep(300);
check('导入可撤销', (await evaluate('document.querySelectorAll(".block").length')) === 1);

// ---- 复制上周 ----
await send('Page.navigate', { url: 'http://127.0.0.1:4173/?demo=1' });
await waitBlocks();
await sleep(400);

await evaluate(`document.querySelectorAll('.toolbar-nav .icon-btn')[1].click()`);
await sleep(400);
const nextWeekEmpty = await evaluate('document.querySelectorAll(".block").length');
check('切到下一周时为空', nextWeekEmpty === 0, String(nextWeekEmpty));

await evaluate(`document.querySelector('.copy-btn').click()`);
await sleep(500);
const copied = await evaluate(`({
  count: document.querySelectorAll('.block').length,
  toast: document.querySelector('.toast')?.textContent ?? null,
})`);
check('复制上周生成整周任务', copied.count === 23, JSON.stringify(copied));
check('复制有文字提示', (copied.toast || '').includes('已复制'), copied.toast);
await shot('copied');

// 再复制一次，全部应被跳过
await evaluate(`document.querySelector('.copy-btn').click()`);
await sleep(400);
const again = await evaluate(`({
  count: document.querySelectorAll('.block').length,
  toast: document.querySelector('.toast')?.textContent ?? null,
})`);
check('重复复制不会叠加', again.count === 23, JSON.stringify(again));
check('重复复制提示没有复制', (again.toast || '').includes('没有复制'), again.toast);

await key('z', 'KeyZ', 90, 2);
await sleep(300);
check('复制可撤销', (await evaluate('document.querySelectorAll(".block").length')) === 0);

// 停留在「下周」时刷新，应该回到本周而不是原地
check(
  '翻到下周后今天列不在视野',
  (await evaluate('document.querySelectorAll(".day-col.today").length')) === 0,
);
await send('Page.reload');
await sleep(1000);
check(
  '刷新后自动回到本周',
  (await evaluate('document.querySelectorAll(".day-col.today").length')) === 1,
);

// ---- 待办池 ----
const blockCountBefore = await evaluate('document.querySelectorAll(".block").length');

await evaluate(`document.querySelector('.pool-input').focus()`);
await send('Input.insertText', { text: '写周报' });
await key('Enter', 'Enter', 13);
await sleep(300);

const pool1 = await evaluate(`({
  chips: document.querySelectorAll('.pool-chip').length,
  title: document.querySelector('.pool-chip-title')?.textContent ?? null,
  blocks: document.querySelectorAll('.block').length,
})`);
check('待办池可录入任务', pool1.chips === 1 && pool1.title === '写周报', JSON.stringify(pool1));
check('入池后不占格子', pool1.blocks === blockCountBefore, `${blockCountBefore} -> ${pool1.blocks}`);

// 拖入格子
const from = await evaluate(`(() => {
  const r = document.querySelector('.pool-chip').getBoundingClientRect();
  return { x: r.left + 30, y: r.top + r.height / 2 };
})()`);
const to = await evaluate(`(() => {
  const col = document.querySelectorAll('.day-col')[5];
  const r = col.getBoundingClientRect();
  const y = Math.max(160, Math.min(r.top + 320, innerHeight - 120));
  return { x: r.left + r.width / 2, y, date: col.dataset.date };
})()`);

await drag(from.x, from.y, to.x, to.y, 8);
await sleep(400);

const afterDrag = await evaluate(`(() => {
  const el = [...document.querySelectorAll('.block')].find(b => b.textContent.includes('写周报'));
  return {
    chips: document.querySelectorAll('.pool-chip').length,
    blocks: document.querySelectorAll('.block').length,
    date: el ? el.parentElement.dataset.date : null,
    toast: document.querySelector('.toast')?.textContent ?? null,
  };
})()`);
check(
  '从池子拖进格子生成时间块',
  afterDrag.blocks === blockCountBefore + 1 && afterDrag.date === to.date,
  JSON.stringify(afterDrag),
);
check('拖出后池子清空', afterDrag.chips === 0, String(afterDrag.chips));
check('落位有提示', (afterDrag.toast || '').includes('已安排到'), afterDrag.toast);
await shot('pool');

// 再拖回池子
const backFrom = await evaluate(`(() => {
  const el = [...document.querySelectorAll('.block')].find(b => b.textContent.includes('写周报'));
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
})()`);
const backTo = await evaluate(`(() => {
  const r = document.querySelector('.pool').getBoundingClientRect();
  return { x: r.left + 120, y: r.top + 30 };
})()`);
await drag(backFrom.x, backFrom.y, backTo.x, backTo.y, 8);
await sleep(400);

const back = await evaluate(`({
  chips: document.querySelectorAll('.pool-chip').length,
  blocks: document.querySelectorAll('.block').length,
  title: document.querySelector('.pool-chip-title')?.textContent ?? null,
})`);
check(
  '从格子拖回池子',
  back.blocks === blockCountBefore && back.chips === 1 && back.title === '写周报',
  JSON.stringify(back),
);

// ⤓ 一键安排
await evaluate(`document.querySelector('.pool-chip .chip-btn').click()`);
await sleep(350);
const scheduled = await evaluate(`({
  chips: document.querySelectorAll('.pool-chip').length,
  blocks: document.querySelectorAll('.block').length,
  toast: document.querySelector('.toast')?.textContent ?? null,
})`);
check(
  '池子里的任务可一键安排',
  scheduled.chips === 0 && scheduled.blocks === blockCountBefore + 1,
  JSON.stringify(scheduled),
);

// 删除
await key('z', 'KeyZ', 90, 2);
await sleep(250);
await evaluate(`document.querySelector('.pool-chip .chip-btn:last-child').click()`);
await sleep(250);
check('池子里可删除任务', (await evaluate('document.querySelectorAll(".pool-chip").length')) === 0);
// ---- 回顾 ----
await evaluate(`[...document.querySelectorAll('.toolbar-right .seg button')][2].click()`);
await sleep(450);

const review = await evaluate(`({
  exists: !!document.querySelector('.review'),
  cards: document.querySelectorAll('.review-card').length,
  bars: document.querySelectorAll('.review-bar-wrap').length,
  calCells: document.querySelectorAll('.cal-cell').length,
  dayRows: document.querySelectorAll('.review-day').length,
  navHidden: document.querySelectorAll('.toolbar-nav').length === 0,
})`);
check('回顾视图渲染', review.exists && review.cards === 3, JSON.stringify(review));
check('回顾时隐藏翻页控件', review.navHidden === true);
check('趋势柱 8 根', review.bars === 8, String(review.bars));
check('月历 42 格', review.calCells === 42, String(review.calCells));
check('按天列表有内容', review.dayRows > 0, String(review.dayRows));

await evaluate(`[...document.querySelectorAll('.seg-sm button')][1].click()`);
await sleep(350);
check(
  '切到近 12 个月',
  (await evaluate('document.querySelectorAll(".review-bar-wrap").length')) === 12,
);

const monthTitle = await evaluate('document.querySelector(".review-month-title")?.textContent');
check('月历标题显示年月', /\d{4} 年 \d{1,2} 月/.test(monthTitle || ''), monthTitle);
await shot('review-view');

await evaluate(`document.querySelector('.review-day').click()`);
await sleep(450);
check('回顾里点日期跳到日视图', (await evaluate('!!document.querySelector(".day-wrap")')) === true);
await shot('review');

// 从日视图切回回顾，点月历里的一格
await evaluate(`[...document.querySelectorAll('.toolbar-right .seg button')][2].click()`);
await sleep(400);
await evaluate(`document.querySelector('.cal-cell:not(.outside)').click()`);
await sleep(400);
check('月历格子可跳转', (await evaluate('!!document.querySelector(".day-wrap")')) === true);

// ---- 深色 / 窄屏视觉回归 ----
async function waitBlocks() {
  for (let i = 0; i < 80; i++) {
    if ((await evaluate('document.querySelectorAll(".block").length')) > 0) return;
    await sleep(100);
  }
}

await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
await send('Page.navigate', { url: 'http://127.0.0.1:4173/?demo=1' });
await waitBlocks();
await sleep(500);
await shot('dark');
check('深色模式渲染', (await evaluate('document.querySelectorAll(".block").length')) > 0);

await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
await send('Emulation.setDeviceMetricsOverride', {
  width: 390,
  height: 844,
  deviceScaleFactor: 2,
  mobile: true,
});
await send('Page.navigate', { url: 'http://127.0.0.1:4173/?demo=1' });
await waitBlocks();
await sleep(500);
await shot('mobile');
const narrow = await evaluate(`(() => {
  const el = document.querySelector('.grid-scroll');
  const tb = document.querySelector('.toolbar');
  const pool = document.querySelector('.pool');
  const pr = pool ? pool.getBoundingClientRect() : null;
  return {
    hScroll: el.scrollWidth > el.clientWidth,
    chart: document.querySelectorAll('.head-cell').length,
    toolbarFits: tb.scrollWidth <= tb.clientWidth + 1,
    toolbarH: tb.getBoundingClientRect().height,
    poolVisible: !!pr && pr.width > 0 && pr.height > 40 && pr.bottom <= innerHeight + 1,
  };
})()`);
check('窄屏周视图横向滚动兜底', narrow.hScroll === true && narrow.chart === 7, JSON.stringify(narrow));
check('窄屏工具栏不溢出', narrow.toolbarFits === true && narrow.toolbarH < 70, JSON.stringify(narrow));
check('窄屏下待办池可见', narrow.poolVisible === true, JSON.stringify(narrow));

// 窄屏没有工具栏的行高按钮，必须能从 ⋯ 菜单切换
await evaluate(`document.querySelector('.menu .icon-btn').click()`);
await sleep(250);
check(
  '窄屏菜单里有行高选项',
  (await evaluate(
    `[...document.querySelectorAll('.menu-item')].some(b => b.textContent.includes('行高'))`,
  )) === true,
);
const slotBefore = await evaluate(
  `getComputedStyle(document.querySelector('.grid-inner')).getPropertyValue('--slot-h').trim()`,
);
await evaluate(
  `[...document.querySelectorAll('.menu-item')].find(b => b.textContent.includes('行高')).click()`,
);
await sleep(300);
const slotAfter = await evaluate(
  `getComputedStyle(document.querySelector('.grid-inner')).getPropertyValue('--slot-h').trim()`,
);
check('菜单切换行高生效', slotBefore !== slotAfter, `${slotBefore} -> ${slotAfter}`);
await shot('mobile-menu');
await key('Escape', 'Escape', 27);
await sleep(150);

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} 通过`);
if (failed.length) {
  console.log('失败项: ' + failed.map((f) => f.name).join(', '));
  process.exitCode = 1;
}

ws.close();
await sleep(100);
process.exit(failed.length ? 1 : 0);
