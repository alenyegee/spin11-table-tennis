/* 浏览器端冒烟测试：真实点击、键盘、拖拽、抽卡 UR 与图鉴流程。
 * 依赖 playwright-core（系统 Chrome / Edge 即可，无需下载浏览器）。
 * 运行：npm run test:ui
 */
import assert from 'node:assert/strict';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
let chromium = null;
for (const mod of ['playwright-core', join(root, '.tools/node_modules/playwright-core')]) {
  try { ({ chromium } = require(mod)); break; } catch (e) { /* try next */ }
}
if (!chromium) {
  try { ({ chromium } = await import(join(root, '.tools/node_modules/playwright-core/index.mjs'))); } catch (e) { /* ignore */ }
}
if (!chromium) throw new Error('请先安装 playwright-core：npm install --no-save playwright-core');

const browserCandidates = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'
].filter(Boolean);
const executablePath = browserCandidates.find(p => existsSync(p));
if (!executablePath) throw new Error('未找到 Chrome / Edge，请设置 CHROME_PATH');

const outDir = join(root, 'test-output');
mkdirSync(outDir, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

const browser = await chromium.launch({ executablePath, headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
const page = await context.newPage();
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
const checkNoErrors = (label) => assert.deepEqual(errors, [], `${label} 出现脚本错误: ${errors.join(' | ')}`);

const url = pathToFileURL(join(root, 'index.html')).href;
await page.goto(url, { waitUntil: 'load' });
await sleep(500);

// 1. 首页
assert.equal(await page.title(), '旋球十一 SPIN 11｜抽卡挑战 WTT 世界前十');
assert.equal(await page.locator('#app').getAttribute('data-screen'), 'home');
assert.equal(await page.locator('.js-sound').first().getAttribute('aria-label'), '关闭声音');
await page.click('#btnSound'); await sleep(80);
assert.equal(await page.locator('#btnSound').getAttribute('aria-label'), '开启声音');
await page.click('#btnSound'); await sleep(80);
await page.screenshot({ path: join(outDir, '01-home.png') });

// 2. 玩法说明
await page.click('#btnHow'); await sleep(280);
assert.equal(await page.locator('#howModal').getAttribute('hidden'), null);
for (const tab of ['spin', 'rules', 'control']) {
  await page.click(`#howTabs button[data-how="${tab}"]`); await sleep(70);
  assert.ok((await page.locator('#howPanel').innerText()).length > 80);
}
await page.click('#btnHowClose'); await sleep(150);
assert.equal(await page.locator('#howModal').getAttribute('hidden'), '');

// 3. 抽卡：初始三张、翻牌、换一批
await page.click('#btnDraw'); await sleep(350);
assert.equal(await page.locator('#app').getAttribute('data-screen'), 'draw');
assert.equal(await page.locator('.draw-card').count(), 3);
assert.equal(await page.locator('#btnFight').isDisabled(), true);
await page.locator('.draw-card').nth(1).click(); await sleep(1200);
assert.equal(await page.locator('#drawResultBody').isVisible(), true);
assert.equal(await page.locator('#btnFight').isEnabled(), true);
assert.equal(await page.locator('#deck').evaluate(el => el.classList.contains('has-flip')), true);
await page.screenshot({ path: join(outDir, '02-draw-reveal.png') });
await page.click('#btnRedraw'); await sleep(450);
assert.equal(await page.locator('#btnFight').isDisabled(), true);
assert.equal(await page.locator('#drawPlaceholder').isVisible(), true);

// 4. 强制在抽卡中抽到 UR：翻牌 → UR 登场秀 → 点击继续 → 迎战
await page.evaluate(() => {
  const s = window.__spin11.state;
  s.drawCards[1] = window.__spin11.DATA.BY_ID.wangcq;
  const front = document.querySelectorAll('.draw-card')[1].querySelector('.card-front');
  front.className = 'card-front rarity-UR';
  front.innerHTML = '<span class="cf-shine"></span><span class="cf-top"><b>#02</b><em>UR</em></span><span class="cf-mark" style="--kit:#d92836">钦</span><span class="cf-bottom"><strong>王楚钦</strong><small>CHN · 6738 PTS</small></span>';
});
await page.locator('.draw-card').nth(1).click(); await sleep(1450);
assert.equal(await page.evaluate(() => window.__spin11.UR.open), true, '抽到 UR 应自动播放 UR 登场秀');
assert.equal(await page.locator('#urBigName').innerText(), '王楚钦');
await page.screenshot({ path: join(outDir, '03-ur-showcase.png') });
await page.locator('#urShowcase').click({ position: { x: 24, y: 430 } }); await sleep(520);
assert.equal(await page.evaluate(() => window.__spin11.UR.open), false);
assert.match(await page.locator('#drawResultBody').innerText(), /王楚钦/);
assert.match(await page.locator('#btnFight').innerText(), /迎战 王楚钦/);
await page.click('#btnFight'); await sleep(550);
assert.equal(await page.locator('#app').getAttribute('data-screen'), 'game');
assert.equal(await page.locator('#gameAiName').innerText(), '王楚钦');
checkNoErrors('抽卡/UR/进入比赛');
await page.screenshot({ path: join(outDir, '04-game.png') });

// 5. 暂停 / 继续 / 键盘 / 拖动 / 发球
await page.click('#btnGamePause'); await sleep(200);
assert.equal(await page.evaluate(() => window.__spin11.state.paused), true);
await page.click('#btnResume'); await sleep(170);
assert.equal(await page.evaluate(() => window.__spin11.state.paused), false);
const beforeX = await page.evaluate(() => window.__spin11.state.match.player.x);
await page.mouse.move(195, 450); await page.mouse.down(); await page.mouse.move(255, 450, { steps: 6 }); await page.mouse.up(); await sleep(60);
const afterX = await page.evaluate(() => window.__spin11.state.match.player.x);
assert.ok(Math.abs(afterX - beforeX) > 0.05, `拖动应微调站位：${beforeX} -> ${afterX}`);
await page.evaluate(() => { window.__spin11.state.match.setupServe('player', false); });
await sleep(80);
await page.keyboard.press('2'); await sleep(160);
assert.equal(await page.evaluate(() => window.__spin11.state.match.phase), 'rally', '按 2 应发出上旋球');
await page.screenshot({ path: join(outDir, '05-rally.png') });
await page.keyboard.press('p'); await sleep(180);
assert.equal(await page.evaluate(() => window.__spin11.state.pauseOpen), true);
await page.click('#btnQuitMatch'); await sleep(300);
assert.equal(await page.locator('#app').getAttribute('data-screen'), 'home');
checkNoErrors('比赛控制');

// 6. 图鉴：女单 → 孙颖莎 → UR 王楚钦登场 → 挑战
await page.click('#btnRoster'); await sleep(300);
if (!(await page.locator('#rosterTabs button[data-gender="F"]').evaluate(e => e.classList.contains('active')))) {
  await page.click('#rosterTabs button[data-gender="F"]'); await sleep(180);
}
assert.equal(await page.locator('.roster-card').count(), 10);
assert.match((await page.locator('#rosterGrid').innerText()), /孙颖莎/);
await page.locator('.roster-card[data-id="sys"]').click(); await sleep(160);
assert.equal(await page.locator('#rdName').innerText(), '孙颖莎');
await page.screenshot({ path: join(outDir, '06-roster.png') });
await page.click('#rosterTabs button[data-gender="M"]'); await sleep(220);
await page.locator('.roster-card[data-id="wangcq"]').click(); await sleep(800);
assert.equal(await page.evaluate(() => window.__spin11.UR.open), true, '图鉴选择王楚钦应出现 UR 特效');
assert.equal(await page.locator('#urBigName').innerText(), '王楚钦');
await sleep(3000);
assert.equal(await page.evaluate(() => window.__spin11.UR.open), false, 'UR 秀应自动结束');
assert.equal(await page.locator('#rdName').innerText(), '王楚钦');
await page.locator('#btnChallenge').click(); await sleep(450);
assert.equal(await page.locator('#app').getAttribute('data-screen'), 'game');
assert.equal(await page.locator('#gameAiName').innerText(), '王楚钦');
checkNoErrors('图鉴/UR');

// 7. 重新抽卡入口与返回首页
await page.click('#btnGamePause'); await sleep(150);
await page.click('#btnQuitMatch'); await sleep(220);
await page.click('#btnRoster'); await sleep(220);
await page.click('#btnRosterBack'); await sleep(220);
assert.equal(await page.locator('#app').getAttribute('data-screen'), 'home');
checkNoErrors('收尾');

console.log('UI smoke passed: 首页 / 说明 / 抽卡 / UR 登场秀 / 对战 / 暂停 / 键盘 / 拖动 / 图鉴');
await browser.close();
