/* 手机触屏回归测试（Chromium 移动仿真 + 微信 UA）：
 *  1) 触摸技能按钮后，视频动画不能被同一手势后续合成的 click 立刻“穿透”关闭；
 *  2) 带声自动起播被拦截时，必须显示「轻触播放」并在轻触后继续播放，不能静默跳过。
 * 运行：npm install --no-save playwright-core && node test/ui-mobile-touch.mjs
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
const context = await browser.newContext({
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36 MicroMessenger/8.0.50 NetType/WIFI Language/zh_CN'
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
const checkNoErrors = (label) => assert.deepEqual(errors, [], `${label} 出现脚本错误: ${errors.join(' | ')}`);

await page.goto(pathToFileURL(join(root, 'index.html')).href, { waitUntil: 'load' });
await sleep(450);
await page.evaluate(() => window.__spin11.startMatch(window.__spin11.DATA.BY_ID.sora));
await sleep(300);
await page.evaluate(() => { const m = window.__spin11.state.match; m.rng = () => 0.1; m.setupServe('player', false); });
await sleep(130);

async function setIncomingBall() {
  await page.evaluate(() => {
    const m = window.__spin11.state.match;
    m.setupServe('player', false); m.phase = 'rally'; m.player.hitY = -5; m.ai.hitY = 5;
    m.ball = { x: 0.1, y: -0.65, z: 3, vx: 0, vy: 0, vz: 0, top: 0, side: 0, lastHit: 'ai', validBounce: true, isServe: false, dead: false, targetX: 0.1, age: 0, sinceHit: 0.2, bounces: 1, netTouch: false, error: null };
  });
  await sleep(150);
}

// 1) 触屏 tap：同一手势的后续 click 不得把刚打开的动画层立刻关闭
await setIncomingBall();
await page.locator('.skill-btn[data-skill="wang"]').tap();
await sleep(950);
const played = await page.evaluate(() => {
  const c = window.__spin11.SkillCinema, v = c.video, m = window.__spin11.state.match;
  return { open: c.open, needsTap: c.needsTap, src: v.currentSrc, paused: v.paused, time: v.currentTime, ready: v.readyState, p: m.scores.player, phase: m.phase };
});
assert.equal(played.open, true, '触屏 tap 后动画不应被同一手势的 click 立刻关闭');
assert.equal(played.needsTap, false);
assert.equal(played.paused, false, '触屏 tap 后视频应在播放');
assert.ok(played.time > 0.05, `视频应已开始播放，currentTime=${played.time}`);
assert.ok(played.ready >= 2);
assert.match(played.src, /\/assets\/skills\/wang-blast\.mp4$/);
assert.equal(played.p, 1);
await page.screenshot({ path: join(outDir, 'mobile-01-wang-tap.png') });
await page.locator('#skillCinema').tap({ position: { x: 12, y: 300 } });
await sleep(450);
assert.equal(await page.evaluate(() => window.__spin11.SkillCinema.open), false, '轻触遮罩应可跳过动画');
checkNoErrors('手机触屏动画播放');

// 2) 模拟微信拦截带声 / 静音自动起播：必须显示轻触播放；轻触后恢复播放
await setIncomingBall();
await page.evaluate(() => {
  window.__realPlay = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () { return Promise.reject(new DOMException('play blocked', 'NotAllowedError')); };
});
await page.locator('.skill-btn[data-skill="jiang"]').tap();
await sleep(750);
const blocked = await page.evaluate(() => {
  const c = window.__spin11.SkillCinema;
  return { open: c.open, needsTap: c.needsTap, paused: c.video.paused, tapDisplay: getComputedStyle(document.querySelector('#scTap')).display, tapTitle: document.querySelector('#scTapTitle').textContent };
});
assert.equal(blocked.open, true, '自动起播被拒时动画层必须保留，不能静默关闭');
assert.equal(blocked.needsTap, true);
assert.equal(blocked.paused, true);
assert.equal(blocked.tapDisplay, 'flex');
assert.match(blocked.tapTitle, /轻触播放/);
await page.screenshot({ path: join(outDir, 'mobile-02-needs-tap.png') });
await page.evaluate(() => { HTMLMediaElement.prototype.play = window.__realPlay; });
await page.locator('#scTap').tap();
await sleep(900);
const resumed = await page.evaluate(() => {
  const c = window.__spin11.SkillCinema, v = c.video, m = window.__spin11.state.match;
  return { open: c.open, needsTap: c.needsTap, paused: v.paused, time: v.currentTime, src: v.currentSrc, p: m.scores.player };
});
assert.equal(resumed.open, true);
assert.equal(resumed.needsTap, false);
assert.equal(resumed.paused, false, '轻触后视频应恢复播放');
assert.ok(resumed.time > 0.05, `轻触后视频应已推进，currentTime=${resumed.time}`);
assert.match(resumed.src, /\/assets\/skills\/general-sword\.mp4$/);
assert.equal(resumed.p, 2);
await page.screenshot({ path: join(outDir, 'mobile-03-tap-resumed.png') });
await page.locator('#scClose').tap();
await sleep(400);
assert.equal(await page.evaluate(() => window.__spin11.SkillCinema.open), false, '右上角 × 应可跳过动画');
checkNoErrors('微信自动起播兜底');

console.log('Mobile touch smoke passed: tap 播放 / 轻触起播兜底 / 跳过 / 自动续赛');
await browser.close();
